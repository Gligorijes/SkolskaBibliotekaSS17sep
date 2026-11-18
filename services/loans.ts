/**
 * Servis za izdavanje i razduženje knjiga.
 * Koristi se iz API ruta; sadrži kompletnu poslovnu logiku i audit.
 */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  users, bookCopies, books, loans, reservations, auditLogs,
  type User,
} from "@/db/schema";
import { borrowBlockReason, computeDueDate, isOverdue, renewedDueDate, canRenew } from "./loan-rules";
import { getLoanRules } from "./settings";
import { sendReservationReady } from "./mail";

export class LoanError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Izdavanje knjige: skenirana članska kartica + barkod primerka. */
export async function issueLoan(memberNumber: string, barcode: string, librarian: User, ipHash?: string | null) {
  const [borrower] = await db.select().from(users).where(eq(users.memberNumber, memberNumber)).limit(1);
  if (!borrower) throw new LoanError("Članska kartica nije pronađena.", 404);
  if (!borrower.isActive) throw new LoanError("Član nije aktivan.", 403);

  const [copy] = await db.select().from(bookCopies).where(eq(bookCopies.barcode, barcode)).limit(1);
  if (!copy) throw new LoanError("Primerak sa tim barkodom ne postoji.", 404);
  if (copy.status !== "available") throw new LoanError("Primerak nije dostupan za pozajmicu.", 409);

  const rules = await getLoanRules();
  const active = await db
    .select()
    .from(loans)
    .where(and(eq(loans.userId, borrower.id), isNull(loans.returnedAt)));
  const block = borrowBlockReason(borrower.role, active, rules);
  if (block) throw new LoanError(block, 409);

  // Rezervacija: ako korisnik ima rezervaciju za ovu knjigu, koristi je.
  const [ownReservation] = await db
    .select()
    .from(reservations)
    .where(
      and(
        eq(reservations.userId, borrower.id),
        eq(reservations.bookId, copy.bookId),
        eq(reservations.status, "ready"),
      ),
    )
    .limit(1);

  const now = new Date();
  const dueAt = computeDueDate(now, borrower.role, rules);
  const [loan] = await db
    .insert(loans)
    .values({
      copyId: copy.id,
      userId: borrower.id,
      loanedAt: now,
      dueAt,
      loanedBy: librarian.id,
    })
    .returning();

  await db.update(bookCopies).set({ status: "loaned" }).where(eq(bookCopies.id, copy.id));

  if (ownReservation) {
    await db
      .update(reservations)
      .set({ status: "fulfilled", fulfilledAt: now })
      .where(eq(reservations.id, ownReservation.id));
  }

  await db.insert(auditLogs).values({
    actorId: librarian.id,
    action: "loan.created",
    entityType: "loan",
    entityId: loan.id,
    newValue: { copyId: copy.id, userId: borrower.id, dueAt } as never,
    ipHash: ipHash ?? null,
  });

  const [book] = await db.select().from(books).where(eq(books.id, copy.bookId)).limit(1);
  return { loan, book: book?.title ?? "", borrower: `${borrower.firstName} ${borrower.lastName}`, dueAt };
}

/** Vraćanje primerka po barkodu (ili po ID pozajmice). */
export async function returnLoan(barcode: string, librarian: User, ipHash?: string | null) {
  const [copy] = await db.select().from(bookCopies).where(eq(bookCopies.barcode, barcode)).limit(1);
  if (!copy) throw new LoanError("Primerak sa tim barkodom ne postoji.", 404);

  const [loan] = await db
    .select()
    .from(loans)
    .where(and(eq(loans.copyId, copy.id), isNull(loans.returnedAt)))
    .limit(1);
  if (!loan) throw new LoanError("Ovaj primerak nije pozajmljen.", 409);

  const now = new Date();
  await db
    .update(loans)
    .set({ returnedAt: now, returnedBy: librarian.id })
    .where(eq(loans.id, loan.id));
  await db.update(bookCopies).set({ status: "available" }).where(eq(bookCopies.id, copy.id));

  await db.insert(auditLogs).values({
    actorId: librarian.id,
    action: "loan.returned",
    entityType: "loan",
    entityId: loan.id,
    oldValue: { dueAt: loan.dueAt } as never,
    newValue: { returnedAt: now } as never,
    ipHash: ipHash ?? null,
  });

  await notifyNextReservation(copy.bookId);

  return { loan, overdue: isOverdue(loan, now), returnedAt: now };
}

/** Produžuje rok (jednom, ako nije u kašnjenju). */
export async function renewLoan(loanId: string, user: User) {
  const [loan] = await db.select().from(loans).where(eq(loans.id, loanId)).limit(1);
  if (!loan) throw new LoanError("Pozajmica nije pronađena.", 404);
  if (loan.userId !== user.id && user.role !== "librarian" && user.role !== "admin") {
    throw new LoanError("Nemaš pristup ovoj pozajmici.", 403);
  }
  const rules = await getLoanRules();
  const check = canRenew(loan, rules);
  if (!check.ok) throw new LoanError(check.reason ?? "Produženje nije moguće.", 409);

  const newDue = renewedDueDate(loan, rules);
  await db
    .update(loans)
    .set({ dueAt: newDue, renewalCount: loan.renewalCount + 1, renewedAt: new Date() })
    .where(eq(loans.id, loan.id));
  await db.insert(auditLogs).values({
    actorId: user.id,
    action: "loan.renewed",
    entityType: "loan",
    entityId: loan.id,
    oldValue: { dueAt: loan.dueAt, renewalCount: loan.renewalCount } as never,
    newValue: { dueAt: newDue, renewalCount: loan.renewalCount + 1 } as never,
  });
  return { dueAt: newDue };
}

/** Obaveštava sledećeg u redu čekanja kada se knjiga vrati. */
export async function notifyNextReservation(bookId: string) {
  const rules = await getLoanRules();
  const waiting = await db
    .select({ reservation: reservations, user: users, book: books })
    .from(reservations)
    .innerJoin(users, eq(reservations.userId, users.id))
    .innerJoin(books, eq(reservations.bookId, books.id))
    .where(and(eq(reservations.bookId, bookId), eq(reservations.status, "waiting")))
    .orderBy(reservations.reservedAt)
    .limit(1);
  if (!waiting.length) return;

  const { reservation, user, book } = waiting[0];
  const readyAt = new Date();
  const expiresAt = new Date(readyAt.getTime() + rules.reservationPickupDays * 86400000);
  await db
    .update(reservations)
    .set({ status: "ready", readyAt, expiresAt })
    .where(eq(reservations.id, reservation.id));
  await sendReservationReady(user.email, `${user.firstName} ${user.lastName}`, book.title);
}
