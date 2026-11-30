/**
 * Servis za izdavanje, vraćanje i produžavanje pozajmica.
 * Sve promene statusa primerka, pozajmice i rezervacije idu u jednoj
 * transakciji, uz zaključavanje redova, da se ne može izdati isti primerak
 * dvaput niti produžiti već vraćena pozajmica.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  users, bookCopies, books, loans, reservations, auditLogs,
  type User,
} from "@/db/schema";
import {
  borrowBlockReason,
  canRenew,
  computeDueDate,
  copyStatusAfterReturn,
  isOverdue,
  isReadyHoldExpired,
  renewedDueDate,
} from "./loan-rules";
import { getLoanRules } from "./settings";
import { sendReservationReady } from "./mail";
import { canonicalMemberNumber, normalizeMemberCode } from "@/lib/member-code";
import { addSchoolDays } from "@/lib/dates";
import { canIssueLoansForOthers } from "@/lib/rbac";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class LoanError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

interface ReadyNotice {
  email: string;
  name: string;
  title: string;
}

export interface IssueLoanOptions {
  /** Samopozajmica: član skenira samo svoju karticu, nema tuđeg izdavaoca. */
  selfCheckout?: boolean;
}

/** Rezervacija dobija konkretan slobodan primerak i rok preuzimanja. */
async function promoteReservation(
  tx: Tx,
  bookId: string,
  preferredCopyId?: string,
): Promise<ReadyNotice | null> {
  const rules = await getLoanRules();
  const waiting = await tx
    .select({ reservation: reservations, user: users, book: books })
    .from(reservations)
    .innerJoin(users, eq(reservations.userId, users.id))
    .innerJoin(books, eq(reservations.bookId, books.id))
    .where(and(eq(reservations.bookId, bookId), eq(reservations.status, "waiting")))
    .orderBy(reservations.reservedAt)
    .limit(10)
    .for("update");
  if (!waiting.length) return null;

  for (const { reservation, user, book } of waiting) {
    const preferred = preferredCopyId
      ? sql`case when ${bookCopies.id} = ${preferredCopyId} then 0 else 1 end`
      : sql`0`;
    // SKIP LOCKED: paralelni return-i ne čekaju jedni na druge i ne promovišu
    // isti primerak dvaput.
    const [copy] = await tx
      .select({ id: bookCopies.id })
      .from(bookCopies)
      .where(and(eq(bookCopies.bookId, bookId), eq(bookCopies.status, "available")))
      .orderBy(preferred, bookCopies.createdAt)
      .limit(1)
      .for("update", { skipLocked: true });
    if (!copy) break;

    const [held] = await tx
      .update(bookCopies)
      .set({ status: "reserved" })
      .where(and(eq(bookCopies.id, copy.id), eq(bookCopies.status, "available")))
      .returning({ id: bookCopies.id });
    if (!held) continue;

    const readyAt = new Date();
    const expiresAt = addSchoolDays(readyAt, rules.reservationPickupDays);
    const [promoted] = await tx
      .update(reservations)
      .set({ status: "ready", readyAt, expiresAt, copyId: copy.id })
      .where(and(eq(reservations.id, reservation.id), eq(reservations.status, "waiting")))
      .returning({ id: reservations.id });
    if (!promoted) {
      await tx
        .update(bookCopies)
        .set({ status: "available" })
        .where(and(eq(bookCopies.id, copy.id), eq(bookCopies.status, "reserved")));
      continue;
    }

    return {
      email: user.email,
      name: `${user.firstName} ${user.lastName}`,
      title: book.title,
    };
  }
  return null;
}

/**
 * Oslobađa primerak koji je držala rezervacija. Koristi se pri isteku,
 * otkazivanju i ručnoj promeni statusa – uvek uslovno (`reserved`) i pod
 * zaključavanjem reda.
 */
export async function releaseHeldCopy(
  tx: Tx,
  copyId: string,
  reservationId?: string,
): Promise<boolean> {
  const [copy] = await tx
    .select()
    .from(bookCopies)
    .where(eq(bookCopies.id, copyId))
    .limit(1)
    .for("update");
  if (!copy || copy.status !== "reserved") return false;

  if (reservationId) {
    const [reservation] = await tx
      .select()
      .from(reservations)
      .where(eq(reservations.id, reservationId))
      .limit(1)
      .for("update");
    if (!reservation || reservation.copyId !== copyId) return false;
  }

  const [released] = await tx
    .update(bookCopies)
    .set({ status: "available" })
    .where(and(eq(bookCopies.id, copyId), eq(bookCopies.status, "reserved")))
    .returning({ id: bookCopies.id });
  return Boolean(released);
}

/** Izdavanje knjige: skenirana članska kartica + barkod primerka. */
export async function issueLoan(
  memberNumber: string,
  barcode: string,
  librarian: User,
  ipHash?: string | null,
  options: IssueLoanOptions = {},
) {
  const rules = await getLoanRules();
  const code = normalizeMemberCode(memberNumber);
  const selfCheckout = options.selfCheckout === true;

  // Odbrana i u servisu: ruta već proverava, ali servis sme da izda tuđoj
  // kartici samo ako je pozivalac osoblje (ili je izričito samopozajmica).
  if (selfCheckout && code !== canonicalMemberNumber(librarian.memberNumber)) {
    throw new LoanError("Samopozajmicom možeš da koristiš samo svoju člansku karticu.", 403);
  }
  if (!selfCheckout && !canIssueLoansForOthers(librarian.role)) {
    throw new LoanError("Nemaš ovlašćenje za izdavanje tuđoj članskoj kartici.", 403);
  }

  let expiredBookIdToPromote: string | null = null;
  const result = await db.transaction(async (tx) => {
    const [borrower] = await tx
      .select()
      .from(users)
      .where(eq(users.memberNumber, code))
      .limit(1)
      .for("update");
    if (!borrower) throw new LoanError("Članska kartica nije pronađena.", 404);
    // Maturanti mogu da vraćaju, ali ne i da uzimaju nove knjige.
    if (!borrower.isActive || borrower.accountStatus !== "active") {
      throw new LoanError("Član nije aktivan za nove pozajmice.", 403);
    }

    const now = new Date();
    const [copy] = await tx
      .select()
      .from(bookCopies)
      .where(eq(bookCopies.barcode, barcode))
      .limit(1)
      .for("update");
    if (!copy) throw new LoanError("Primerak sa tim barkodom ne postoji.", 404);

    // Rezervisani primerak sme da preuzme samo član čija je rezervacija
    // promovisana u `ready` za tačno taj primerak i koja nije istekla.
    const [ownReservation] = await tx
      .select()
      .from(reservations)
      .where(
        and(
          eq(reservations.userId, borrower.id),
          eq(reservations.bookId, copy.bookId),
          eq(reservations.status, "ready"),
        ),
      )
      .limit(1)
      .for("update");

    // Istekla `ready` rezervacija ne sme da blokira novu pozajmicu niti da
    // ostavi primerak zauvek u statusu `reserved`.
    let effectiveCopyStatus = copy.status;
    const reservationExpired = Boolean(ownReservation && isReadyHoldExpired(ownReservation, now));
    if (ownReservation && reservationExpired) {
      const [expired] = await tx
        .update(reservations)
        .set({ status: "expired", cancelledAt: now, closedAt: now })
        .where(and(eq(reservations.id, ownReservation.id), eq(reservations.status, "ready")))
        .returning({ id: reservations.id, copyId: reservations.copyId });
      if (expired) {
        if (expired.copyId) {
          const [released] = await tx
            .update(bookCopies)
            .set({ status: "available" })
            .where(and(eq(bookCopies.id, expired.copyId), eq(bookCopies.status, "reserved")))
            .returning({ id: bookCopies.id });
          if (released) {
            if (expired.copyId === copy.id) effectiveCopyStatus = "available";
            else expiredBookIdToPromote = copy.bookId;
          }
        }
        await tx.insert(auditLogs).values({
          actorId: librarian.id,
          action: "reservation.expired",
          entityType: "reservation",
          entityId: expired.id,
          newValue: { status: "expired" } as never,
          ipHash: ipHash ?? null,
        });
      }
    }

    const holdIsValid = Boolean(
      ownReservation && !reservationExpired && ownReservation.copyId === copy.id,
    );
    if (ownReservation && !reservationExpired && ownReservation.copyId !== copy.id) {
      throw new LoanError("Ovaj primerak nije rezervisan za vas.", 409);
    }
    if (effectiveCopyStatus === "reserved" && !holdIsValid) {
      throw new LoanError("Primerak nije rezervisan za vas.", 409);
    }
    if (effectiveCopyStatus !== "available" && effectiveCopyStatus !== "reserved") {
      throw new LoanError("Primerak nije dostupan za pozajmicu.", 409);
    }

    const active = await tx
      .select()
      .from(loans)
      .where(and(eq(loans.userId, borrower.id), isNull(loans.returnedAt)));
    const block = borrowBlockReason(borrower.role, active, rules);
    if (block) throw new LoanError(block, 409);
    const fulfillReservation = Boolean(ownReservation && holdIsValid);

    const dueAt = computeDueDate(now, borrower.role, rules);
    const [loan] = await tx
      .insert(loans)
      .values({
        copyId: copy.id,
        userId: borrower.id,
        loanedAt: now,
        dueAt,
        loanedBy: selfCheckout ? null : librarian.id,
      })
      .returning();

    const [updated] = await tx
      .update(bookCopies)
      .set({ status: "loaned" })
      .where(
        and(
          eq(bookCopies.id, copy.id),
          inArray(bookCopies.status, ["available", "reserved"]),
        ),
      )
      .returning({ id: bookCopies.id });
    if (!updated) throw new LoanError("Primerak je upravo izdat drugom članu. Skenirajte ponovo.", 409);

    if (fulfillReservation && ownReservation) {
      const [fulfilled] = await tx
        .update(reservations)
        .set({ status: "fulfilled", fulfilledAt: now, closedAt: now })
        .where(and(eq(reservations.id, ownReservation.id), eq(reservations.status, "ready")))
        .returning({ id: reservations.id });
      if (!fulfilled) throw new LoanError("Rezervacija se promenila. Skenirajte ponovo.", 409);
    }

    await tx.insert(auditLogs).values({
      actorId: librarian.id,
      action: selfCheckout ? "loan.self_checkout" : "loan.created",
      entityType: "loan",
      entityId: loan.id,
      newValue: {
        copyId: copy.id,
        userId: borrower.id,
        dueAt,
        selfCheckout,
      } as never,
      ipHash: ipHash ?? null,
    });

    const [book] = await tx.select().from(books).where(eq(books.id, copy.bookId)).limit(1);
    return {
      loan,
      book: book?.title ?? "",
      borrower: `${borrower.firstName} ${borrower.lastName}`,
      dueAt,
    };
  });

  if (expiredBookIdToPromote) await notifyNextReservation(expiredBookIdToPromote);
  return result;
}

/** Vraćanje primerka po barkodu (ili po ID pozajmice). */
export async function returnLoan(barcode: string, librarian: User, ipHash?: string | null) {
  const now = new Date();

  const { returned, notice } = await db.transaction(async (tx) => {
    const [copy] = await tx
      .select()
      .from(bookCopies)
      .where(eq(bookCopies.barcode, barcode))
      .limit(1)
      .for("update");
    if (!copy) throw new LoanError("Primerak sa tim barkodom ne postoji.", 404);

    const [active] = await tx
      .select()
      .from(loans)
      .where(and(eq(loans.copyId, copy.id), isNull(loans.returnedAt)))
      .limit(1)
      .for("update");
    if (!active) throw new LoanError("Ovaj primerak nije pozajmljen.", 409);

    const [returnedLoan] = await tx
      .update(loans)
      .set({ returnedAt: now, returnedBy: librarian.id })
      .where(and(eq(loans.id, active.id), isNull(loans.returnedAt)))
      .returning();
    if (!returnedLoan) throw new LoanError("Pozajmica je već vraćena.", 409);

    // Primerak koji je u međuvremenu označen kao `repair`/`lost`/`discarded`
    // ne sme vraćanjem da „vaskrsne“ u dostupno stanje.
    const nextCopyStatus = copyStatusAfterReturn(copy.status);
    await tx
      .update(bookCopies)
      .set({ status: nextCopyStatus })
      .where(eq(bookCopies.id, copy.id));

    await tx.insert(auditLogs).values({
      actorId: librarian.id,
      action: "loan.returned",
      entityType: "loan",
      entityId: active.id,
      oldValue: { dueAt: active.dueAt, copyStatus: copy.status } as never,
      newValue: { returnedAt: now, copyStatus: nextCopyStatus } as never,
      ipHash: ipHash ?? null,
    });

    return {
      returned: { loan: returnedLoan, overdue: isOverdue(returnedLoan, now), returnedAt: now },
      notice:
        nextCopyStatus === "available"
          ? await promoteReservation(tx, copy.bookId, copy.id)
          : null,
    };
  });

  if (notice) {
    await sendReservationReady(notice.email, notice.name, notice.title);
  }
  return returned;
}

/** Produžuje rok (jednom, ako nije u kašnjenju). */
export async function renewLoan(loanId: string, user: User) {
  const rules = await getLoanRules();

  const result = await db.transaction(async (tx) => {
    const [loan] = await tx
      .select()
      .from(loans)
      .where(eq(loans.id, loanId))
      .limit(1)
      .for("update");
    if (!loan) throw new LoanError("Pozajmica nije pronađena.", 404);
    if (loan.userId !== user.id && user.role !== "librarian" && user.role !== "admin") {
      throw new LoanError("Nemaš pristup ovoj pozajmici.", 403);
    }
    const check = canRenew(loan, rules);
    if (!check.ok) throw new LoanError(check.reason ?? "Produženje nije moguće.", 409);

    const newDue = renewedDueDate(loan, rules);
    const [updated] = await tx
      .update(loans)
      .set({ dueAt: newDue, renewalCount: loan.renewalCount + 1, renewedAt: new Date() })
      .where(
        and(
          eq(loans.id, loan.id),
          isNull(loans.returnedAt),
          eq(loans.renewalCount, loan.renewalCount),
        ),
      )
      .returning({ dueAt: loans.dueAt });
    if (!updated) throw new LoanError("Pozajmica se promenila. Učitajte stranicu ponovo.", 409);

    await tx.insert(auditLogs).values({
      actorId: user.id,
      action: "loan.renewed",
      entityType: "loan",
      entityId: loan.id,
      oldValue: { dueAt: loan.dueAt, renewalCount: loan.renewalCount } as never,
      newValue: { dueAt: newDue, renewalCount: loan.renewalCount + 1 } as never,
    });
    return { dueAt: updated.dueAt };
  });

  return result;
}

/** Obaveštava sledećeg u redu čekanja kada se knjiga vrati ili rezervacija istekne. */
export async function notifyNextReservation(bookId: string): Promise<void> {
  const notice = await db.transaction((tx) => promoteReservation(tx, bookId));
  if (notice) {
    await sendReservationReady(notice.email, notice.name, notice.title);
  }
}
