/**
 * Zakazani poslovi (cron). Svi se izvršavaju idempotentno i mogu se pozvati
 * više puta bez dupliranje obaveštaja (flagovi na pozajmicama).
 *
 * Zaštita: cron rutu zove samo server sa ispravnim CRON_SECRET (Bearer token).
 */
import { and, eq, isNull, lt, lte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  loans,
  reservations,
  users,
  loginAttempts,
  sessions,
  passwordResetTokens,
  operationSnapshots,
} from "@/db/schema";
import { processEmailQueue, pruneEmailQueue, sendLoanReminder, sendOverdueNotice } from "./mail";

const DAY = 86400000;

export interface JobResult {
  job: string;
  processed: number;
  detail?: string;
}

/** Podsetnici: 2 dana pre isteka, dan isteka i kašnjenje. */
export async function runLoanReminders(now = new Date()): Promise<JobResult> {
  const active = await db
    .select({
      loan: loans,
      user: { id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName },
      title: sql<string>`(select title from books where books.id = (select book_id from book_copies where book_copies.id = ${loans.copyId}))`,
    })
    .from(loans)
    .innerJoin(users, eq(loans.userId, users.id))
    .where(isNull(loans.returnedAt));

  let count = 0;
  const twoDaysFrom = new Date(now.getTime() + 2 * DAY);
  const tomorrow = new Date(now.getTime() + DAY);

  for (const row of active) {
    const due = new Date(row.loan.dueAt);
    const name = `${row.user.firstName} ${row.user.lastName}`;

    // 2 dana pre isteka: dueAt je između sutra i 2 dana od sad (zaokruženo na dan)
    if (!row.loan.reminder2DaysSent && due >= tomorrow && due < new Date(twoDaysFrom.getTime() + DAY)) {
      await sendLoanReminder(row.user.email, name, row.title, due.toLocaleDateString("sr-RS"));
      await db.update(loans).set({ reminder2DaysSent: true }).where(eq(loans.id, row.loan.id));
      count++;
    }
    // Dan isteka: dueAt je danas
    if (!row.loan.reminderDueSent && due >= new Date(now.getFullYear(), now.getMonth(), now.getDate()) && due < tomorrow) {
      await sendLoanReminder(row.user.email, name, row.title, "danas");
      await db.update(loans).set({ reminderDueSent: true }).where(eq(loans.id, row.loan.id));
      count++;
    }
    // Kašnjenje: dueAt je prošao
    if (!row.loan.reminderOverdueSent && due < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
      const days = Math.max(1, Math.floor((now.getTime() - due.getTime()) / DAY));
      await sendOverdueNotice(row.user.email, name, row.title, String(days));
      await db.update(loans).set({ reminderOverdueSent: true }).where(eq(loans.id, row.loan.id));
      count++;
    }
  }
  return { job: "loan_reminders", processed: count };
}

/** Istek rezervacija: one koje su bile spremne, ali nisu preuzete u roku. */
export async function expireReservations(now = new Date()): Promise<JobResult> {
  const stale = await db
    .select({ id: reservations.id, copyId: reservations.bookId })
    .from(reservations)
    .where(
      and(
        eq(reservations.status, "ready"),
        isNull(reservations.fulfilledAt),
        isNull(reservations.cancelledAt),
        lte(reservations.expiresAt, now),
      ),
    );
  if (stale.length === 0) return { job: "reservation_expiry", processed: 0 };
  await db
    .update(reservations)
    .set({ status: "expired", cancelledAt: now })
    .where(inArray(reservations.id, stale.map((r) => r.id)));
  return { job: "reservation_expiry", processed: stale.length };
}

/**
 * Anonimizacija arhivanih korisnika nakon roka čuvanja (podrazumevano 5 godina).
 * Briše se direktni identifikator, a istorija pozajmica ostaje za statistiku.
 */
export async function anonymizeExpiredUsers(retentionDays = 5 * 365, now = new Date()): Promise<JobResult> {
  const cutoff = new Date(now.getTime() - retentionDays * DAY);
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.anonymizedAt),
        eq(users.isActive, false),
        lt(users.archivedAt, cutoff),
      ),
    );
  for (const row of rows) {
    const anon = `anon-${row.id.slice(0, 8)}`;
    await db
      .update(users)
      .set({
        email: `${anon}@anon.local`,
        firstName: "Anonimizovan",
        lastName: "korisnik",
        memberNumber: `ANON-${row.id.slice(0, 8)}`,
        passwordHash: null,
        googleSubject: null,
        twoFactorSecret: null,
        newBookEmailConsent: false,
        anonymizedAt: now,
      })
      .where(eq(users.id, row.id));
  }
  return { job: "anonymize_users", processed: rows.length };
}

/** Čišćenje isteklih tokena, sesija, pokušaja prijave i snapshot-a. */
export async function pruneExpiredRecords(now = new Date()): Promise<JobResult> {
  await db.delete(passwordResetTokens).where(lt(passwordResetTokens.expiresAt, now));
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, new Date(now.getTime() - 30 * DAY)));
  await db.delete(operationSnapshots).where(lt(operationSnapshots.expiresAt, now));
  return { job: "prune_expired", processed: 0, detail: "Istekli tokeni, sesije i snapshot-i su obrisani." };
}

/** Svi jobovi u jednom pozivu (cron svakih 15 minuta / dnevno za retenciju). */
export async function runAllJobs(options: { retentionDays?: number } = {}): Promise<JobResult[]> {
  const results: JobResult[] = [];
  results.push(await runLoanReminders());
  results.push(await expireReservations());
  await processEmailQueue();
  results.push({ job: "email_queue", processed: 0, detail: "Red mejlova je obrađen." });
  await pruneEmailQueue();
  results.push({ job: "email_prune", processed: 0, detail: "Stari mejlovi su obrisani." });
  results.push(await pruneExpiredRecords());
  if (options.retentionDays) results.push(await anonymizeExpiredUsers(options.retentionDays));
  return results;
}
