/**
 * Zakazani poslovi (cron). Svi se izvrÅ¡avaju idempotentno i mogu se pozvati
 * viÅ¡e puta bez dupliranje obaveÅ¡taja (flagovi na pozajmicama).
 *
 * ZaÅ¡tita: cron rutu zove samo server sa ispravnim CRON_SECRET (Bearer token).
 */
import { and, eq, inArray, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { db, type Database } from "@/db";
import { getPrivilegedDb } from "@/db/privileged";
import {
  loans,
  reservations,
  users,
  educationalProfiles,
  loginAttempts,
  sessions,
  passwordResetTokens,
  operationSnapshots,
  importBatches,
  dataRequests,
  profileChangeRequests,
  emailQueue,
  auditLogs,
} from "@/db/schema";
import {
  processEmailQueue,
  pruneEmailQueue,
  sendLoanReminder,
  sendOverdueNotice,
  sendGraduateReminder,
  hasRecentEmail,
} from "./mail";
import { notifyNextReservation, releaseHeldCopy } from "./loans";
import { archiveGraduates } from "./year-transition";
import { getRetentionDays } from "./settings";
import {
  addSchoolCalendarDays as addDays,
  schoolCalendarMonth,
  schoolDaysBetween,
  startOfSchoolDay,
  startOfSchoolMonth,
} from "@/lib/dates";

/** Jedan autoritativni reÅ¾im Äuvanja (vidi politiku privatnosti). */
export const AUDIT_RETENTION_DAYS = 730; // 24 meseca
export const RESERVATION_RETENTION_DAYS = 365; // 12 meseci
export const EMAIL_QUEUE_RETENTION_DAYS = 90;

export interface JobResult {
  job: string;
  processed: number;
  detail?: string;
  /** Poruke koje su posle 5 pokuÅ¡aja prebaÄene u dead-letter stanje. */
  deadLetters?: number;
}

type ReminderFlag = "reminder2DaysSent" | "reminderDueSent" | "reminderOverdueSent";

/** Kalendarski rok u Å¡kolskoj zoni, otporan na DST i UTC pomeraje. */
export function retentionCutoff(days: number, now = new Date()): Date {
  return addDays(now, -days);
}

/** Svi korisnici koji ispunjavaju uslov za anonimizaciju (osim osoblja). */
export function anonymizableUsersWhere(cutoff: Date) {
  return and(
    isNull(users.anonymizedAt),
    notInArray(users.role, ["admin", "librarian", "teacher"]),
    or(
      and(eq(users.accountStatus, "archived"), lt(users.archivedAt, cutoff)),
      and(eq(users.accountStatus, "withdrawn"), lt(users.withdrawnAt, cutoff)),
    ),
  );
}

/** Zatvorene rezervacije se briÅ¡u po terminalnom datumu, ne po createdAt. */
export function expiredReservationPruneWhere(cutoff: Date) {
  return and(
    inArray(reservations.status, ["fulfilled", "expired", "cancelled"]),
    lt(reservations.closedAt, cutoff),
  );
}

/** Atomarno preuzimanje podsetnika: samo jedan worker sme da poÅ¡alje. */
export async function claimReminderFlag(
  loanId: string,
  flag: ReminderFlag,
  database: Database = db,
): Promise<boolean> {
  const values =
    flag === "reminder2DaysSent"
      ? { reminder2DaysSent: true }
      : flag === "reminderDueSent"
        ? { reminderDueSent: true }
        : { reminderOverdueSent: true };
  return database.transaction(async (tx) => {
    const [claimed] = await tx
      .update(loans)
      .set(values)
      .where(and(eq(loans.id, loanId), eq(loans[flag], false), isNull(loans.returnedAt)))
      .returning({ id: loans.id });
    return Boolean(claimed);
  });
}

/** Podsetnici: 2 dana pre isteka, dan isteka i kaÅ¡njenje. */
export async function runLoanReminders(now = new Date(), database: Database = db): Promise<JobResult> {
  const active = await database
    .select({
      loan: loans,
      user: { id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName },
      title: sql<string>`(select title from books where books.id = (select book_id from book_copies where book_copies.id = ${loans.copyId}))`,
    })
    .from(loans)
    .innerJoin(users, eq(loans.userId, users.id))
    .where(isNull(loans.returnedAt));

  let count = 0;
  const today = startOfSchoolDay(now);
  const tomorrow = addDays(today, 1);
  const threeDays = addDays(today, 3);

  for (const row of active) {
    const due = new Date(row.loan.dueAt);
    const name = `${row.user.firstName} ${row.user.lastName}`;

    // 2 dana pre isteka: sutra ili dan posle toga (kalendarski, po zoni Å¡kole).
    if (!row.loan.reminder2DaysSent && due >= tomorrow && due < threeDays) {
      if (await claimReminderFlag(row.loan.id, "reminder2DaysSent", database)) {
        await sendLoanReminder(row.user.email, name, row.title, due.toLocaleDateString("sr-RS"));
        count++;
      }
    }
    // Dan isteka: lokalni kalendarski dan je danas.
    if (!row.loan.reminderDueSent && due >= today && due < tomorrow) {
      if (await claimReminderFlag(row.loan.id, "reminderDueSent", database)) {
        await sendLoanReminder(row.user.email, name, row.title, "danas");
        count++;
      }
    }
    // KaÅ¡njenje: broj kalendarskih dana, ne razlika milisekundi.
    if (!row.loan.reminderOverdueSent && due < today) {
      if (await claimReminderFlag(row.loan.id, "reminderOverdueSent", database)) {
        const days = Math.max(1, schoolDaysBetween(due, now));
        await sendOverdueNotice(row.user.email, name, row.title, String(days));
        count++;
      }
    }
  }
  return { job: "loan_reminders", processed: count };
}

/**
 * Majski/junski podsetnik za uÄenike zavrÅ¡nih razreda koji imaju otvorene
 * pozajmice. Jednom meseÄno po korisniku (idempotentno kroz email_queue).
 */
export async function runGraduateReminders(now = new Date(), database: Database = db): Promise<JobResult> {
  const month = schoolCalendarMonth(now);
  if (month !== 5 && month !== 6) {
    return { job: "graduate_reminders", processed: 0, detail: "Podsetnici se Å¡alju samo u maju i junu." };
  }
  const monthStart = startOfSchoolMonth(now);
  const finalYearStudents = await database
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
    const open = await database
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

/** Istek rezervacija: oslobaÄ‘a primerak i poziva sledeÄ‡eg u redu Äekanja. */
export async function expireReservations(now = new Date(), database: Database = db): Promise<JobResult> {
  const expiredBookIds = new Set<string>();
  let processed = 0;
  await database.transaction(async (tx) => {
    // Lock se uzima UNUTAR transakcije, inaÄe dva workera vide isti stale red.
    const stale = await tx
      .select({ id: reservations.id, bookId: reservations.bookId, copyId: reservations.copyId })
      .from(reservations)
      .where(
        and(
          eq(reservations.status, "ready"),
          isNull(reservations.fulfilledAt),
          isNull(reservations.cancelledAt),
          lte(reservations.expiresAt, now),
        ),
      )
      .for("update");

    for (const reservation of stale) {
      const [updated] = await tx
        .update(reservations)
        .set({ status: "expired", cancelledAt: now, closedAt: now })
        .where(and(eq(reservations.id, reservation.id), eq(reservations.status, "ready")))
        .returning({ id: reservations.id, bookId: reservations.bookId });
      if (!updated) continue;
      if (reservation.copyId) {
        await releaseHeldCopy(tx, reservation.copyId, reservation.id);
      }
      expiredBookIds.add(updated.bookId);
      processed++;
    }
  });
  for (const bookId of expiredBookIds) {
    await notifyNextReservation(bookId);
  }
  return { job: "reservation_expiry", processed };
}

/**
 * Anonimizacija arhivanih i povuÄenih korisnika nakon roka Äuvanja.
 * Direktni identifikator se briÅ¡e, a istorija pozajmica ostaje za statistiku.
 * Osoblje (admin, bibliotekar, nastavnik) se nikad ne anonimizira.
 */
export async function anonymizeExpiredUsers(
  retentionDays?: number,
  now = new Date(),
  database: Database = db,
): Promise<JobResult> {
  const days = retentionDays ?? (await getRetentionDays());
  const cutoff = retentionCutoff(days, now);
  let processed = 0;

  await database.transaction(async (tx) => {
    // Kandidati se zakljuÄavaju pre Äitanja, pa niko ne moÅ¾e promeniti status
    // izmeÄ‘u selekcije i upisa. Update ponovo proverava status i datum.
    const rows = await tx
      .select({
        id: users.id,
        email: users.email,
        accountStatus: users.accountStatus,
        archivedAt: users.archivedAt,
        withdrawnAt: users.withdrawnAt,
      })
      .from(users)
      .where(anonymizableUsersWhere(cutoff))
      .for("update");

    for (const row of rows) {
      const anon = `anon-${row.id.slice(0, 8)}`;

      // Append-only audit log se ne dira; zavisni podaci sa PII se uklanjaju
      // pre nego Å¡to se identitet korisnika zameni.
      await tx
        .delete(emailQueue)
        .where(and(eq(emailQueue.toEmail, row.email), isNull(emailQueue.sentAt)));
      await tx
        .update(emailQueue)
        .set({
          toEmail: `${anon}@anon.local`,
          subject: "[anonimizovano]",
          bodyHtml: "<p>Poruka je anonimizovana.</p>",
          templateKey: null,
          error: null,
        })
        .where(eq(emailQueue.toEmail, row.email));
      await tx.delete(dataRequests).where(eq(dataRequests.userId, row.id));
      await tx.delete(profileChangeRequests).where(eq(profileChangeRequests.userId, row.id));

      const statusGuard = row.accountStatus === "withdrawn"
        ? and(eq(users.accountStatus, "withdrawn"), lt(users.withdrawnAt, cutoff))
        : and(eq(users.accountStatus, "archived"), lt(users.archivedAt, cutoff));
      const [updated] = await tx
        .update(users)
        .set({
          email: `${anon}@anon.local`,
          firstName: "Anonimizovan",
          lastName: "korisnik",
          memberNumber: `ANON-${row.id.slice(0, 8)}`,
          passwordHash: null,
          twoFactorSecret: null,
          newBookEmailConsent: false,
          accountStatus: "anonymized",
          isActive: false,
          anonymizedAt: now,
        })
        .where(and(eq(users.id, row.id), isNull(users.anonymizedAt), statusGuard))
        .returning({ id: users.id });
      if (updated) processed++;
    }
  });
  return { job: "anonymize_users", processed };
}

/** ÄŒiÅ¡Ä‡enje isteklih tokena, sesija, pokuÅ¡aja prijave, batch-eva i snapshot-a. */
export async function pruneExpiredRecords(now = new Date(), database: Database = db): Promise<JobResult> {
  const attemptsCutoff = retentionCutoff(30, now);
  const tokens = await database
    .delete(passwordResetTokens)
    .where(lt(passwordResetTokens.expiresAt, now))
    .returning({ id: passwordResetTokens.id });
  const oldSessions = await database
    .delete(sessions)
    .where(lt(sessions.expiresAt, now))
    .returning({ id: sessions.id });
  const attempts = await database
    .delete(loginAttempts)
    .where(lt(loginAttempts.createdAt, attemptsCutoff))
    .returning({ id: loginAttempts.id });
  const snapshots = await database
    .delete(operationSnapshots)
    .where(lt(operationSnapshots.expiresAt, now))
    .returning({ id: operationSnapshots.id });
  const batches = await database
    .delete(importBatches)
    .where(lt(importBatches.expiresAt, now))
    .returning({ id: importBatches.id });
  const processed = tokens.length + oldSessions.length + attempts.length + snapshots.length + batches.length;
  return {
    job: "prune_expired",
    processed,
    detail: `Istekli tokeni, sesije, pokuÅ¡aji, ${batches.length} batch-a i ${snapshots.length} snapshot-a su obrisani.`,
  };
}

/** Zatvorene rezervacije se briÅ¡u posle 12 meseci od terminalnog datuma. */
export async function pruneReservations(now = new Date(), database: Database = db): Promise<JobResult> {
  const cutoff = retentionCutoff(RESERVATION_RETENTION_DAYS, now);
  const deleted = await database
    .delete(reservations)
    .where(expiredReservationPruneWhere(cutoff))
    .returning({ id: reservations.id });
  return { job: "reservation_prune", processed: deleted.length };
}

/**
 * Audit log se briÅ¡e posle 24 meseca, ali iskljuÄivo privilegovanom rolom.
 * `sb_app` nema pravo brisanja â€“ to je deo zaÅ¡tite append-only evidencije.
 */
export async function pruneAuditLogs(now = new Date()): Promise<JobResult> {
  const maintenanceDb = getPrivilegedDb();
  if (!maintenanceDb) {
    return {
      job: "audit_prune",
      processed: 0,
      detail: "PreskoÄeno: DATABASE_URL_MIGRATIONS nije podeÅ¡en.",
    };
  }
  const cutoff = retentionCutoff(AUDIT_RETENTION_DAYS, now);
  const deleted = await maintenanceDb
    .delete(auditLogs)
    .where(lt(auditLogs.createdAt, cutoff))
    .returning({ id: auditLogs.id });
  return { job: "audit_prune", processed: deleted.length };
}

/** Česti poslovi (svakih 15 min): podsetnici, istek rezervacija, red mejlova. */
export async function runFrequentJobs(now = new Date(), database: Database = db): Promise<JobResult[]> {
  const results: JobResult[] = [];
  results.push(await runLoanReminders(now, database));
  results.push(await runGraduateReminders(now, database));
  results.push(await expireReservations(now, database));
  const email = await processEmailQueue(20, database);
  results.push({
    job: "email_queue",
    processed: email.sent,
    deadLetters: email.deadLetters,
    detail: email.deadLetters > 0
      ? `${email.deadLetters} poruka je u dead-letter stanju posle 5 pokušaja.`
      : "Red mejlova je obrađen.",
  });
  return results;
}

/** Dnevni poslovi (retencija/čišćenje): arhiviranje, anonimizacija, audit prune itd. */
export async function runDailyJobs(now = new Date(), database: Database = db): Promise<JobResult[]> {
  const results: JobResult[] = [];
  results.push(await archiveGraduates());
  const prunedEmails = await pruneEmailQueue(database);
  results.push({ job: "email_prune", processed: prunedEmails, detail: "Stari mejlovi su obrisani." });
  results.push(await pruneExpiredRecords(now, database));
  results.push(await pruneReservations(now, database));
  results.push(await pruneAuditLogs());
  results.push(await anonymizeExpiredUsers(undefined, now, database));
  return results;
}

/** Svi poslovi (ručno/kompatibilno). */
export async function runAllJobs(options: { retentionDays?: number } = {}, database: Database = db): Promise<JobResult[]> {
  void options; // zadržano radi kompatibilnosti; dnevni poslovi koriste podešavanje iz admin panela.
  const now = new Date();
  return [...(await runFrequentJobs(now, database)), ...(await runDailyJobs(now, database))];
}


