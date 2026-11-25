/**
 * Zakazani poslovi (cron). Svi se izvršavaju idempotentno i mogu se pozvati
 * više puta bez dupliranje obaveštaja (flagovi na pozajmicama).
 *
 * Zaštita: cron rutu zove samo server sa ispravnim CRON_SECRET (Bearer token).
 */
import { and, eq, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  loans,
  reservations,
  bookCopies,
  users,
  educationalProfiles,
  loginAttempts,
  sessions,
  passwordResetTokens,
  operationSnapshots,
  auditLogs,
} from "@/db/schema";
import {
  processEmailQueue, pruneEmailQueue, sendLoanReminder, sendOverdueNotice,
  sendGraduateReminder, hasRecentEmail,
} from "./mail";
import { notifyNextReservation } from "./loans";
import { archiveGraduates } from "./year-transition";
import { getRetentionDays } from "./settings";

const DAY = 86_400_000;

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

/**
 * Majski/junski podsetnik za učenike završnih razreda koji imaju otvorene
 * pozajmice. Jednom mesečno po korisniku (idempotentno kroz email_queue).
 */
export async function runGraduateReminders(now = new Date()): Promise<JobResult> {
  const month = now.getUTCMonth() + 1;
  if (month !== 5 && month !== 6) {
    return { job: "graduate_reminders", processed: 0, detail: "Podsetnici se šalju samo u maju i junu." };
  }
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), month - 1, 1));
  const finalYearStudents = await db
    .select({
      id: users.id,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      duration: educationalProfiles.durationYears,
    })
    .from(users)
    .leftJoin(educationalProfiles, eq(users.profileId, educationalProfiles.id))
    .where(
      and(
        eq(users.role, "student"),
        eq(users.accountStatus, "active"),
        eq(users.isActive, true),
        sql`${users.grade} = coalesce(${educationalProfiles.durationYears}, 4)`,
      ),
    );

  let sent = 0;
  for (const student of finalYearStudents) {
    const open = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(loans)
      .where(and(eq(loans.userId, student.id), isNull(loans.returnedAt)));
    const count = open[0]?.count ?? 0;
    if (count === 0) continue;
    if (await hasRecentEmail(student.email, "graduate_reminder", monthStart)) continue;
    await sendGraduateReminder(student.email, `${student.firstName} ${student.lastName}`, count);
    sent++;
  }
  return { job: "graduate_reminders", processed: sent };
}

/** Istek rezervacija: oslobađa primerak i poziva sledećeg u redu čekanja. */
export async function expireReservations(now = new Date()): Promise<JobResult> {
  const stale = await db
    .select({ id: reservations.id, bookId: reservations.bookId, copyId: reservations.copyId })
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

  const expiredBookIds = new Set<string>();
  await db.transaction(async (tx) => {
    for (const reservation of stale) {
      const [updated] = await tx
        .update(reservations)
        .set({ status: "expired", cancelledAt: now })
        .where(and(eq(reservations.id, reservation.id), eq(reservations.status, "ready")))
        .returning({ id: reservations.id });
      if (!updated) continue;
      if (reservation.copyId) {
        await tx
          .update(bookCopies)
          .set({ status: "available" })
          .where(eq(bookCopies.id, reservation.copyId));
      }
      expiredBookIds.add(reservation.bookId);
    }
  });
  for (const bookId of expiredBookIds) {
    await notifyNextReservation(bookId);
  }
  return { job: "reservation_expiry", processed: stale.length };
}

/**
 * Anonimizacija arhivanih korisnika nakon roka čuvanja (podrazumevano godinu dana).
 * Direktni identifikator se briše, a istorija pozajmica ostaje za statistiku.
 * Zaposleni (admin i bibliotekar) se nikad ne anonimiziraju.
 */
export async function anonymizeExpiredUsers(
  retentionDays?: number,
  now = new Date(),
): Promise<JobResult> {
  const days = retentionDays ?? (await getRetentionDays());
  const cutoff = new Date(now.getTime() - days * DAY);
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.anonymizedAt),
        eq(users.accountStatus, "archived"),
        ne(users.role, "admin"),
        ne(users.role, "librarian"),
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
        accountStatus: "anonymized",
        anonymizedAt: now,
      })
      .where(eq(users.id, row.id));

    // Append-only audit: ne brišemo zapise, već iz njih uklanjamo lične podatke.
    await db
      .update(auditLogs)
      .set({
        oldValue: null,
        newValue: null,
      })
      .where(
        or(
          eq(auditLogs.actorId, row.id),
          and(eq(auditLogs.entityType, "user"), eq(auditLogs.entityId, row.id)),
        ),
      );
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
  results.push(await runGraduateReminders());
  results.push(await expireReservations());
  results.push(await archiveGraduates());
  await processEmailQueue();
  results.push({ job: "email_queue", processed: 0, detail: "Red mejlova je obrađen." });
  await pruneEmailQueue();
  results.push({ job: "email_prune", processed: 0, detail: "Stari mejlovi su obrisani." });
  results.push(await pruneExpiredRecords());
  results.push(await anonymizeExpiredUsers(options.retentionDays));
  return results;
}
