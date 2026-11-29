/** Poništavanje uvoza knjiga u roku od 24h (isti obrazac kao prelazak godine). */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  books, bookCopies, loans, reservations, importBatches, operationSnapshots, auditLogs,
  type User,
} from "@/db/schema";

type SnapshotItem =
  | { kind: "inserted"; bookId: string }
  | { kind: "updated"; bookId: string; before: Record<string, unknown> };

function fail(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}

export async function undoImportBatch(actor: User, batchId: string) {
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId)).limit(1);
    if (!batch) fail("Uvoz nije pronađen.", 404);
    // Samo tvorac uvoza ili administrator sme da poništi tuđi uvoz.
    if (batch.createdBy !== actor.id && actor.role !== "admin") {
      fail("Nemaš ovlašćenje da poništiš tuđi uvoz.", 403);
    }
    if (batch.undoneAt) fail("Uvoz je već poništen.", 409);
    if (batch.expiresAt < new Date()) fail("Rok od 24h za poništavanje je istekao.", 410);
    if (!batch.snapshotId) fail("Nema podataka za poništavanje ovog uvoza.", 409);

    const [snap] = await tx.select().from(operationSnapshots).where(eq(operationSnapshots.id, batch.snapshotId)).limit(1);
    if (!snap || snap.undoneAt) fail("Snapshot nije dostupan.", 409);

    const payload = snap.payload as { items?: SnapshotItem[] };
    const items = payload.items ?? [];
    const insertedIds = items.filter((i) => i.kind === "inserted").map((i) => i.bookId);
    const updated = items.filter((i) => i.kind === "updated") as Extract<SnapshotItem, { kind: "updated" }>[];

    if (insertedIds.length) {
      // Zaštita: ne brišemo knjigu koja je dobila primerak i pozajmicu posle uvoza.
      const blocked = await tx
        .select({ id: loans.id })
        .from(loans)
        .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
        .where(inArray(bookCopies.bookId, insertedIds))
        .limit(1);
      if (blocked.length) {
        fail("Poništavanje nije moguće jer postoje povezane pozajmice za uvežene knjige.", 409);
      }
      // Rezervacija ne sme da nestane tiho kada se uvoz poništi.
      const [held] = await tx
        .select({ id: reservations.id })
        .from(reservations)
        .innerJoin(bookCopies, eq(reservations.copyId, bookCopies.id))
        .where(
          and(
            inArray(bookCopies.bookId, insertedIds),
            inArray(reservations.status, ["waiting", "ready"]),
          ),
        )
        .limit(1);
      if (held) {
        fail("Poništavanje nije moguće jer uvezene knjige imaju aktivne rezervacije.", 409);
      }
      await tx.delete(books).where(inArray(books.id, insertedIds));
    }

    for (const item of updated) {
      // Optimistička provera: ne vraćamo snapshot ako je knjiga posle uvoza izmenjena.
      const [current] = await tx.select().from(books).where(eq(books.id, item.bookId)).limit(1);
      if (current) {
        const before = item.before as Record<string, unknown>;
        const changed = Object.entries(before).some(([key, value]) => {
          const nowValue = (current as unknown as Record<string, unknown>)[key];
          return nowValue !== value && !(value == null && nowValue == null);
        });
        if (changed) {
          fail(
            "Poništavanje nije moguće jer su neke knjige izmenjene posle uvoza.",
            409,
          );
        }
      }
      await tx.update(books).set({ ...item.before, updatedAt: new Date() }).where(eq(books.id, item.bookId));
    }

    await tx.update(operationSnapshots).set({ undoneAt: new Date() }).where(eq(operationSnapshots.id, snap.id));
    await tx.update(importBatches).set({ undoneAt: new Date() }).where(eq(importBatches.id, batch.id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      action: "books.import_undo",
      entityType: "import_batch",
      entityId: batch.id,
      oldValue: { snapshotId: snap.id } as never,
    });

    return { ok: true, deleted: insertedIds.length, restored: updated.length };
  });
}
