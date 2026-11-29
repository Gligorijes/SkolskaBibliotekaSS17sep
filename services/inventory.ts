/**
 * Režim inventure: skeniranje barkodova primeraka bez izmene stanja fonda.
 * Svak sken se upisuje u audit log (read-only evidencija), a sesija čuva
 * spisak viđenih barkodova u operation_snapshots (24h).
 */
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookCopies, books, operationSnapshots, auditLogs, type User } from "@/db/schema";
import { hashIp } from "@/lib/crypto";
import { auditJson } from "@/lib/audit";

const DAY = 86_400_000;

interface InventoryPayload {
  scans: Array<{ barcode: string; copyId: string | null; bookTitle: string | null; at: string }>;
  startedAt: string;
}

export class InventoryError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

async function loadSession(sessionId: string) {
  const [snap] = await db
    .select()
    .from(operationSnapshots)
    .where(eq(operationSnapshots.id, sessionId))
    .limit(1);
  if (!snap) throw new InventoryError("Inventura nije pronađena.", 404);
  if (snap.operation !== "inventory") throw new InventoryError("Sesija nije inventura.", 400);
  if (snap.undoneAt) throw new InventoryError("Inventura je završena.", 409);
  if (snap.expiresAt < new Date()) throw new InventoryError("Sesija je istekla.", 400);
  return snap;
}

export async function startInventory(actor: User) {
  const [snap] = await db
    .insert(operationSnapshots)
    .values({
      operation: "inventory",
      payload: {
        scans: [],
        startedAt: new Date().toISOString(),
      } as never,
      createdBy: actor.id,
      expiresAt: new Date(Date.now() + DAY),
    })
    .returning({ id: operationSnapshots.id });
  await db.insert(auditLogs).values({
    actorId: actor.id,
    action: "inventory.started",
    entityType: "inventory",
    entityId: snap.id,
  });
  return { sessionId: snap.id };
}

export async function scanInventory(
  sessionId: string,
  barcodeRaw: string,
  actor: User,
  ip?: string | null,
) {
  const barcode = barcodeRaw.trim().slice(0, 64);
  if (!barcode) throw new InventoryError("Skenirajte barkod.", 400);
  const snap = await loadSession(sessionId);
  const payload = snap.payload as unknown as InventoryPayload;
  const at = new Date();

  const [row] = await db
    .select({ copyId: bookCopies.id, title: books.title, status: bookCopies.status })
    .from(bookCopies)
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .where(eq(bookCopies.barcode, barcode))
    .limit(1);

  const duplicate = payload.scans.some((s) => s.barcode === barcode);
  if (!duplicate) {
    payload.scans.push({
      barcode,
      copyId: row?.copyId ?? null,
      bookTitle: row?.title ?? null,
      at: at.toISOString(),
    });
    await db
      .update(operationSnapshots)
      .set({ payload: payload as never })
      .where(eq(operationSnapshots.id, sessionId));
  }

  // Read-only: nema izmene book_copies.status ni bilo koje druge tabele fonda.
  await db.insert(auditLogs).values({
    actorId: actor.id,
    action: duplicate ? "inventory.scan_duplicate" : "inventory.scan",
    entityType: "inventory",
    entityId: sessionId,
    newValue: auditJson({ barcode, known: Boolean(row), status: row?.status ?? null }),
    ipHash: hashIp(ip) ?? null,
  });

  return {
    known: Boolean(row),
    duplicate,
    title: row?.title ?? null,
    status: row?.status ?? null,
    scanned: payload.scans.length,
  };
}

export async function inventorySummary(sessionId: string, actor: User) {
  const snap = await loadSession(sessionId);
  if (snap.createdBy !== actor.id && actor.role !== "admin") {
    throw new InventoryError("Ova inventura pripada drugom korisniku.", 403);
  }
  const payload = snap.payload as unknown as InventoryPayload;
  const scannedBarcodes = payload.scans.map((s) => s.barcode);
  const [{ value: expected }] = await db
    .select({ value: count() })
    .from(bookCopies);
  const unknown = payload.scans.filter((s) => !s.copyId);
  let found = 0;
  if (scannedBarcodes.length) {
    const rows = await db
      .select({ id: bookCopies.id })
      .from(bookCopies)
      .where(inArray(bookCopies.barcode, scannedBarcodes));
    found = rows.length;
  }
  return {
    sessionId,
    startedAt: payload.startedAt,
    expected,
    scanned: payload.scans.length,
    found,
    missing: Math.max(0, Number(expected) - found),
    unknown,
    recent: payload.scans.slice(-20).reverse(),
  };
}

export async function finishInventory(sessionId: string, actor: User) {
  const snap = await loadSession(sessionId);
  if (snap.createdBy !== actor.id && actor.role !== "admin") {
    throw new InventoryError("Ova inventura pripada drugom korisniku.", 403);
  }
  await db
    .update(operationSnapshots)
    .set({ undoneAt: new Date() })
    .where(eq(operationSnapshots.id, sessionId));
  await db.insert(auditLogs).values({
    actorId: actor.id,
    action: "inventory.finished",
    entityType: "inventory",
    entityId: sessionId,
    oldValue: { scans: (snap.payload as unknown as InventoryPayload).scans.length } as never,
  });
  return { ok: true };
}

/** Poslednja aktivna inventura korisnika (za brzi nastavak). */
export async function activeInventoryFor(actor: User): Promise<string | null> {
  const rows = await db
    .select({ id: operationSnapshots.id, payload: operationSnapshots.payload })
    .from(operationSnapshots)
    .where(
      and(
        eq(operationSnapshots.operation, "inventory"),
        eq(operationSnapshots.createdBy, actor.id),
        isNull(operationSnapshots.undoneAt),
        sql`${operationSnapshots.expiresAt} > now()`,
      ),
    )
    .orderBy(operationSnapshots.createdAt)
    .limit(1);
  return rows[0]?.id ?? null;
}
