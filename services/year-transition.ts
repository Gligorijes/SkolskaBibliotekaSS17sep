/**
 * Prelazak u sledeću školsku godinu.
 * - dry run (pregled bez izmena) pa potvrda
 * - profil Bravar-zavarivač traje 3 godine, ostali 4
 * - maturenti dobijaju status `graduate`; arhiviraju se tek kad vrate sve knjige
 * - undo u roku od 24h + obavezan audit log
 * - sve izmene idu u jednoj transakciji
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  users, schoolYears, educationalProfiles, loans, operationSnapshots, auditLogs,
  type User,
} from "@/db/schema";

const ROMAN = ["I", "II", "III", "IV"];
const DAY = 86_400_000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface TransitionPreview {
  fromYear: string;
  toYear: string;
  promoted: Array<{ id: string; name: string; from: string; to: string }>;
  graduating: Array<{ id: string; name: string; hasOverdue: boolean }>;
  warnings: Array<{ id: string; name: string; reason: string }>;
}

export class TransitionError extends Error {}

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

async function buildPreview(executor: Tx): Promise<TransitionPreview> {
  const [active] = await executor
    .select()
    .from(schoolYears)
    .where(eq(schoolYears.isActive, true))
    .limit(1);
  if (!active) throw new TransitionError("Nema aktivne školske godine.");

  const rows = await executor
    .select({ user: users, duration: educationalProfiles.durationYears })
    .from(users)
    .leftJoin(educationalProfiles, eq(users.profileId, educationalProfiles.id))
    .where(
      and(
        eq(users.role, "student"),
        eq(users.isActive, true),
        eq(users.transitionExcluded, false),
      ),
    );

  const activeLoans = await executor
    .select({ userId: loans.userId, dueAt: loans.dueAt })
    .from(loans)
    .where(isNull(loans.returnedAt));
  const byUser = new Map<string, typeof activeLoans>();
  for (const loan of activeLoans) {
    const arr = byUser.get(loan.userId) ?? [];
    arr.push(loan);
    byUser.set(loan.userId, arr);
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
    const name = `${user.firstName} ${user.lastName}`;
    const open = byUser.get(user.id) ?? [];
    const hasOverdue = open.some((loan) => loan.dueAt < new Date());
    if (hasOverdue) {
      result.warnings.push({ id: user.id, name, reason: "Ima knjigu u kašnjenju." });
    }
    const transition = studentTransition(user.grade, duration ?? 4, open.length > 0);
    if (transition.action === "promote") {
      result.promoted.push({ id: user.id, name, from: transition.from, to: transition.to });
    } else {
      result.graduating.push({ id: user.id, name, hasOverdue: open.length > 0 });
    }
  }
  return result;
}

export async function previewTransition(): Promise<TransitionPreview> {
  return db.transaction((tx) => buildPreview(tx));
}

export async function executeTransition(actor: User) {
  return db.transaction(async (tx) => {
    const preview = await buildPreview(tx);
    const operation = `year_transition:${preview.fromYear}->${preview.toYear}`;

    // Idempotentnost: već izvršen (i neponišten) prelazak ne sme dvaput da
    // pomeri razrede niti da kreira novi snapshot.
    const [done] = await tx
      .select({ id: operationSnapshots.id })
      .from(operationSnapshots)
      .where(and(eq(operationSnapshots.operation, operation), isNull(operationSnapshots.undoneAt)))
      .limit(1);
    if (done) throw new TransitionError("Prelazak u ovu školsku godinu je već izvršen.");

    const [oldYear] = await tx
      .select()
      .from(schoolYears)
      .where(eq(schoolYears.isActive, true))
      .limit(1);
    if (!oldYear) throw new TransitionError("Nema aktivne školske godine.");

    let [newYear] = await tx
      .select()
      .from(schoolYears)
      .where(eq(schoolYears.label, preview.toYear))
      .limit(1);
    const newYearCreated = !newYear;
    if (!newYear) {
      const start = new Date(`${Number(preview.toYear.split("/")[0])}-09-01T00:00:00Z`);
      const end = new Date(`${Number(preview.toYear.split("/")[1])}-06-20T00:00:00Z`);
      [newYear] = await tx
        .insert(schoolYears)
        .values({
          label: preview.toYear,
          startDate: start.toISOString().slice(0, 10),
          endDate: end.toISOString().slice(0, 10),
          isActive: false,
        })
        .returning();
    }

    // Snapshot za undo (24h) – obuhvata i status naloga da bi undo bio potpun.
    const snapshotRows = await tx
      .select({
        id: users.id,
        grade: users.grade,
        department: users.department,
        schoolYearId: users.schoolYearId,
        isActive: users.isActive,
        accountStatus: users.accountStatus,
        graduatedAt: users.graduatedAt,
        archivedAt: users.archivedAt,
        transitionExcluded: users.transitionExcluded,
      })
      .from(users)
      .where(eq(users.role, "student"));
    await tx.insert(operationSnapshots).values({
      operation,
      payload: {
        rows: snapshotRows,
        fromYear: preview.fromYear,
        toYear: preview.toYear,
        activeYearId: oldYear.id,
        newYearId: newYear.id,
        newYearCreated,
      } as never,
      createdBy: actor.id,
      expiresAt: new Date(Date.now() + DAY),
    });

    const now = new Date();
    for (const p of preview.promoted) {
      const [u] = await tx.select().from(users).where(eq(users.id, p.id)).limit(1);
      if (!u) continue;
      const nextGrade = (u.grade ?? 1) + 1;
      const dept = u.department?.replace(/^(I{1,3}V?|IV)\s*-/, `${ROMAN[nextGrade - 1]} - `) ?? null;
      await tx
        .update(users)
        .set({ grade: nextGrade, department: dept, schoolYearId: newYear.id, updatedAt: now })
        .where(eq(users.id, u.id));
    }

    // Maturenti ostaju prijavljeni da bi mogli da vide dug i predaju knjige;
    // arhivira ih poseban job kada izmiruju obaveze.
    for (const g of preview.graduating) {
      await tx
        .update(users)
        .set({
          accountStatus: "graduate",
          graduatedAt: now,
          schoolYearId: newYear.id,
          updatedAt: now,
        })
        .where(eq(users.id, g.id));
    }

    await tx.update(schoolYears).set({ isActive: false }).where(eq(schoolYears.id, oldYear.id));
    // Uvek aktiviraj novu (ili već postojeću) godinu – ranije je ostajala
    // neaktivna ako je labela već postojala.
    await tx.update(schoolYears).set({ isActive: true }).where(eq(schoolYears.id, newYear.id));

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      action: "school_year.transition",
      entityType: "school_year",
      entityId: newYear.id,
      newValue: {
        from: preview.fromYear,
        to: preview.toYear,
        promoted: preview.promoted.length,
        graduating: preview.graduating.length,
      } as never,
    });

    return preview;
  });
}

export async function undoTransition(actor: User, snapshotId: string) {
  return db.transaction(async (tx) => {
    const [snap] = await tx
      .select()
      .from(operationSnapshots)
      .where(eq(operationSnapshots.id, snapshotId))
      .limit(1);
    if (!snap) throw new TransitionError("Snapshot nije pronađen.");
    // Sprečava zloupotrebu: undo sme da radi samo sa snapshotom prelaska godine.
    if (!snap.operation.startsWith("year_transition:")) {
      throw new TransitionError("Snapshot nije iz operacije prelaska školske godine.");
    }
    if (snap.undoneAt) throw new TransitionError("Prelazak je već poništen.");
    if (snap.expiresAt < new Date()) throw new TransitionError("Rok od 24h za poništavanje je istekao.");

    const payload = snap.payload as {
      rows: Array<{
        id: string;
        grade: number | null;
        department: string | null;
        schoolYearId: string | null;
        isActive: boolean;
        accountStatus: string;
        graduatedAt: string | null;
        archivedAt: string | null;
        transitionExcluded: boolean;
      }>;
      activeYearId: string;
      newYearId: string;
    };

    for (const row of payload.rows) {
      await tx
        .update(users)
        .set({
          grade: row.grade,
          department: row.department,
          schoolYearId: row.schoolYearId,
          isActive: row.isActive,
          // Drizzle enum tip – vrednosti dolaze iz našeg snapshot-a.
          accountStatus: row.accountStatus as "active",
          graduatedAt: row.graduatedAt ? new Date(row.graduatedAt) : null,
          archivedAt: row.archivedAt ? new Date(row.archivedAt) : null,
          transitionExcluded: row.transitionExcluded,
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id));
    }
    await tx
      .update(schoolYears)
      .set({ isActive: true })
      .where(eq(schoolYears.id, payload.activeYearId));
    await tx
      .update(schoolYears)
      .set({ isActive: false })
      .where(eq(schoolYears.id, payload.newYearId));
    await tx
      .update(operationSnapshots)
      .set({ undoneAt: new Date() })
      .where(eq(operationSnapshots.id, snap.id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      action: "school_year.transition_undo",
      entityType: "school_year",
      entityId: payload.activeYearId,
      oldValue: { snapshotId } as never,
    });
    return { ok: true };
  });
}

/** Arhivira maturente koji nemaju nerazduženih knjiga (podrazumevano posle 90 dana). */
export async function archiveGraduates(days = 90, now = new Date()) {
  return db.transaction(async (tx) => {
    const cutoff = new Date(now.getTime() - days * DAY);
    const graduates = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.accountStatus, "graduate"),
          sql`${users.graduatedAt} < ${cutoff}`,
          eq(users.isActive, true),
        ),
      );
    let archived = 0;
    for (const graduate of graduates) {
      const [open] = await tx
        .select({ id: loans.id })
        .from(loans)
        .where(and(eq(loans.userId, graduate.id), isNull(loans.returnedAt)))
        .limit(1);
      if (open) continue;
      await tx
        .update(users)
        .set({ accountStatus: "archived", archivedAt: now, isActive: false, updatedAt: now })
        .where(eq(users.id, graduate.id));
      archived += 1;
    }
    return { job: "archive_graduates", processed: archived };
  });
}
