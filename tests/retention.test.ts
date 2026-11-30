import { describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import type { Database } from "@/db";
import { reservations, users } from "@/db/schema";
import { startOfSchoolDay } from "@/lib/dates";
import {
  anonymizableUsersWhere,
  expiredReservationPruneWhere,
  pruneExpiredRecords,
  pruneReservations,
  retentionCutoff,
} from "@/services/jobs";

const mockDb = drizzle.mock();

/** Minimalni fake za delete().where().returning() u fiksnom redosledu joba. */
function deletingDb(counts: number[]) {
  const calls: number[] = [];
  let index = 0;
  const db = {
    calls,
    delete() {
      const current = index++;
      return {
        where() {
          return {
            async returning() {
              calls.push(current);
              return Array.from({ length: counts[current] ?? 0 }, (_, i) => ({ id: `id-${current}-${i}` }));
            },
          };
        },
      };
    },
  };
  return { db: db as unknown as Database, calls };
}

describe("retencija rezervacija", () => {
  it("pruning koristi closed_at, a ne created_at", () => {
    const cutoff = new Date("2026-01-01T00:00:00.000Z");
    const built = mockDb
      .select({ id: reservations.id })
      .from(reservations)
      .where(expiredReservationPruneWhere(cutoff))
      .toSQL();
    expect(built.sql).toContain('"closed_at" <');
    expect(built.sql).not.toContain('"created_at"');
  });

  it("broji stvarno obrisane redove", async () => {
    const { db, calls } = deletingDb([3]);
    const result = await pruneReservations(new Date(), db);
    expect(result.processed).toBe(3);
    expect(calls).toEqual([0]);
  });
});

describe("kriterijum anonimizacije", () => {
  it("obuhvata arhivirane i povučene, ali ne osoblje", () => {
    const cutoff = new Date("2025-01-01T00:00:00.000Z");
    const built = mockDb
      .select({ id: users.id })
      .from(users)
      .where(anonymizableUsersWhere(cutoff))
      .toSQL();
    expect(built.sql).toContain('"withdrawn_at" <');
    expect(built.sql).toContain('"archived_at" <');
    expect(built.sql).toContain('"role" not in');
    expect(built.params).toEqual(expect.arrayContaining(["withdrawn", "archived", "admin", "librarian", "teacher"]));
  });

  it("rok čuvanja je kalendarski (DST ne menja broj dana)", () => {
    // 30. mart 00:00 po Beogradu = 29. mart 22:00 UTC (CEST).
    const now = startOfSchoolDay(new Date("2026-03-30T12:00:00.000Z"));
    const cutoff = retentionCutoff(1, now);
    // Kalendarski dan nazad je 29. mart 00:00 CET = 28. mart 23:00 UTC.
    expect(now.getTime() - cutoff.getTime()).toBe(23 * 60 * 60_000);
  });
});

describe("pruning isteklih evidencija", () => {
  it("briše i import_batches i operation_snapshots", async () => {
    // redosled: reset tokeni, sesije, pokušaji, snapshot-i, batch-evi
    const { db, calls } = deletingDb([2, 1, 4, 3, 5]);
    const result = await pruneExpiredRecords(new Date("2026-06-01T00:00:00.000Z"), db);
    expect(calls).toEqual([0, 1, 2, 3, 4]);
    expect(result.processed).toBe(15);
    expect(result.detail).toContain("5 batch-a");
    expect(result.detail).toContain("3 snapshot-a");
  });
});
