/**
 * Prelazak u sledeću školsku godinu.
 * - dry run (pregled bez izmena) pa potvrda
 * - profil Bravar-zavarivač traje 3 godine, ostali 4
 * - učenici koji završavaju arhiviraju se tek kad vrate sve knjige
 * - undo u roku od 24h + obavezan audit log
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  users, schoolYears, educationalProfiles, loans, operationSnapshots, auditLogs,
  type User,
} from "@/db/schema";

const ROMAN = ["I", "II", "III", "IV"];

export interface TransitionPreview {
  fromYear: string;
  toYear: string;
  promoted: Array<{ id: string; name: string; from: string; to: string }>;
  graduating: Array<{ id: string; name: string; hasOverdue: boolean }>;
  warnings: Array<{ id: string; name: string; reason: string }>;
}

function nextLabel(label: string): string {
  const [a, b] = label.split("/").map(Number);
  return `${a + 1}/${b + 1}`;
}

/**
 * Čista logika prelaska za jednog učenika (testira se bez baze).
 * Profil Bravar-zavarivač traje 3 godine, ostali 4.
 */
export function studentTransition(
  grade: number,
  durationYears: number | null | undefined,
  hasOpenLoans: boolean,
): { action: "promote" | "graduate"; from: string; to: string; canArchive: boolean } {
  const years = durationYears ?? 4;
  if (grade < years) {
    return {
      action: "promote",
      from: ROMAN[grade - 1] ?? String(grade),
      to: ROMAN[grade] ?? String(grade + 1),
      canArchive: false,
    };
  }
  return {
    action: "graduate",
    from: ROMAN[grade - 1] ?? String(grade),
    to: "—",
    canArchive: !hasOpenLoans,
  };
}

export async function previewTransition(): Promise<TransitionPreview> {
  const [active] = await db.select().from(schoolYears).where(eq(schoolYears.isActive, true)).limit(1);
  if (!active) throw new Error("Nema aktivne školske godine.");

  const rows = await db
    .select({ user: users, duration: educationalProfiles.durationYears })
    .from(users)
    .leftJoin(educationalProfiles, eq(users.profileId, educationalProfiles.id))
    .where(and(eq(users.role, "student"), eq(users.isActive, true)));

  const activeLoans = await db
    .select({ userId: loans.userId, dueAt: loans.dueAt })
    .from(loans)
    .where(isNull(loans.returnedAt));
  const byUser = new Map<string, typeof activeLoans>();
  for (const l of activeLoans) {
    const arr = byUser.get(l.userId) ?? [];
    arr.push(l);
    byUser.set(l.userId, arr);
  }

  const result: TransitionPreview = {
    fromYear: active.label,
    toYear: nextLabel(active.label),
    promoted: [],
    graduating: [],
    warnings: [],
  };

  for (const { user, duration } of rows) {
    if (!user.grade) continue;
    const years = duration ?? 4;
    const name = `${user.firstName} ${user.lastName}`;
    const open = byUser.get(user.id) ?? [];
    const hasOverdue = open.some((l) => l.dueAt < new Date());
    if (hasOverdue) {
      result.warnings.push({ id: user.id, name, reason: "Ima knjigu u kašnjenju." });
    }
    const transition = studentTransition(user.grade, years, open.length > 0);
    if (transition.action === "promote") {
      result.promoted.push({ id: user.id, name, from: transition.from, to: transition.to });
    } else {
      result.graduating.push({ id: user.id, name, hasOverdue: open.length > 0 });
    }
  }
  return result;
}

export async function executeTransition(actor: User) {
  const preview = await previewTransition();
  const [oldYear] = await db.select().from(schoolYears).where(eq(schoolYears.isActive, true)).limit(1);
  if (!oldYear) throw new Error("Nema aktivne školske godine.");

  const existing = await db.select().from(schoolYears).where(eq(schoolYears.label, preview.toYear)).limit(1);
  let newYear;
  if (existing.length) {
    newYear = existing[0];
  } else {
    const start = new Date(`${Number(preview.toYear.split("/")[0])}-09-01`);
    const end = new Date(`${Number(preview.toYear.split("/")[1])}-06-20`);
    [newYear] = await db
      .insert(schoolYears)
      .values({
        label: preview.toYear,
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        isActive: true,
      })
      .returning();
  }

  // Snapshot za undo (24h)
  const snapshotRows = await db
    .select({ id: users.id, grade: users.grade, department: users.department, schoolYearId: users.schoolYearId, isActive: users.isActive, archivedAt: users.archivedAt })
    .from(users)
    .where(eq(users.role, "student"));
  await db.insert(operationSnapshots).values({
    operation: `year_transition:${preview.fromYear}->${preview.toYear}`,
    payload: {
      rows: snapshotRows,
      activeYearId: oldYear.id,
      newYearId: newYear.id,
      newYearCreated: existing.length === 0,
    } as never,
    createdBy: actor.id,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  // Prelazak razreda
  for (const p of preview.promoted) {
    const [u] = await db.select().from(users).where(eq(users.id, p.id)).limit(1);
    if (!u) continue;
    const nextGrade = (u.grade ?? 1) + 1;
    const dept = u.department?.replace(/^(I{1,3}V?|IV)\s*-/, `${ROMAN[nextGrade - 1]} - `) ?? null;
    await db
      .update(users)
      .set({ grade: nextGrade, department: dept, schoolYearId: newYear.id, updatedAt: new Date() })
      .where(eq(users.id, u.id));
  }

  // Maturanti: arhiviraju se samo ako nemaju nerazduženih knjiga
  for (const g of preview.graduating) {
    if (g.hasOverdue) continue;
    await db
      .update(users)
      .set({ isActive: false, archivedAt: new Date(), schoolYearId: newYear.id, updatedAt: new Date() })
      .where(eq(users.id, g.id));
  }

  await db.update(schoolYears).set({ isActive: false }).where(eq(schoolYears.id, oldYear.id));
  if (!existing.length) {
    await db.update(schoolYears).set({ isActive: true }).where(eq(schoolYears.id, newYear.id));
  }

  await db.insert(auditLogs).values({
    actorId: actor.id,
    action: "school_year.transition",
    entityType: "school_year",
    entityId: newYear.id,
    newValue: { from: preview.fromYear, to: preview.toYear, promoted: preview.promoted.length, graduating: preview.graduating.length } as never,
  });

  return preview;
}

export async function undoTransition(actor: User, snapshotId: string) {
  const [snap] = await db.select().from(operationSnapshots).where(eq(operationSnapshots.id, snapshotId)).limit(1);
  if (!snap) throw new Error("Snapshot nije pronađen.");
  if (snap.undoneAt) throw new Error("Prelazak je već poništen.");
  if (snap.expiresAt < new Date()) throw new Error("Rok od 24h za poništavanje je istekao.");

  const payload = snap.payload as {
    rows: Array<{ id: string; grade: number | null; department: string | null; schoolYearId: string | null; isActive: boolean; archivedAt: Date | null }>;
    activeYearId: string;
    newYearId: string;
    newYearCreated: boolean;
  };

  for (const row of payload.rows) {
    await db
      .update(users)
      .set({
        grade: row.grade,
        department: row.department,
        schoolYearId: row.schoolYearId,
        isActive: row.isActive,
        archivedAt: row.archivedAt,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id));
  }
  await db.update(schoolYears).set({ isActive: true }).where(eq(schoolYears.id, payload.activeYearId));
  await db.update(schoolYears).set({ isActive: false }).where(eq(schoolYears.id, payload.newYearId));
  if (payload.newYearCreated) {
    await db.execute(sql`delete from school_years where id = ${payload.newYearId}`);
  }
  await db.update(operationSnapshots).set({ undoneAt: new Date() }).where(eq(operationSnapshots.id, snap.id));
  await db.insert(auditLogs).values({
    actorId: actor.id,
    action: "school_year.transition_undo",
    entityType: "school_year",
    entityId: payload.activeYearId,
    oldValue: { snapshotId } as never,
  });
  return { ok: true };
}
