/**
 * Čista poslovna logika pozajmica (bez baze) – lako testirati pravila.
 * Sve vrednosti dolaze iz admin podešavanja; podrazumevane su ispod.
 */
import type { Loan, Role } from "@/db/schema";

export interface LoanRules {
  studentDays: number;
  studentMaxBooks: number;
  teacherDays: number;
  teacherMaxBooks: number;
  maxRenewals: number;
  renewalDays: number;
  blockIfOverdue: boolean;
  reservationPickupDays: number;
}

export const DEFAULT_LOAN_RULES: LoanRules = {
  studentDays: 14,
  studentMaxBooks: 3,
  teacherDays: 30,
  teacherMaxBooks: 10,
  maxRenewals: 1,
  renewalDays: 14,
  blockIfOverdue: true,
  reservationPickupDays: 3,
};

export function parseLoanRules(value: unknown): LoanRules {
  if (!value || typeof value !== "object") return DEFAULT_LOAN_RULES;
  return { ...DEFAULT_LOAN_RULES, ...(value as Partial<LoanRules>) };
}

/** Koliko knjiga korisnik sme istovremeno da ima. */
export function maxBooksForRole(role: Role, rules: LoanRules): number {
  return role === "teacher" ? rules.teacherMaxBooks : rules.studentMaxBooks;
}

/** Rok pozajmice u danima za ulogu. */
export function loanDaysForRole(role: Role, rules: LoanRules): number {
  return role === "teacher" ? rules.teacherDays : rules.studentDays;
}

/** Računa datum isteka od datuma pozajmice. */
export function computeDueDate(loanedAt: Date, role: Role, rules: LoanRules): Date {
  return new Date(loanedAt.getTime() + loanDaysForRole(role, rules) * 86400000);
}

/** Da li je pozajmica u kašnjenju. */
export function isOverdue(loan: Pick<Loan, "dueAt" | "returnedAt">, now = new Date()): boolean {
  if (loan.returnedAt) return false;
  return loan.dueAt < now;
}

/** Razlog odbijanja nove pozajmice (null = dozvoljeno). */
export function borrowBlockReason(
  role: Role,
  activeLoans: Array<Pick<Loan, "dueAt" | "returnedAt">>,
  rules: LoanRules,
  now = new Date(),
): string | null {
  const active = activeLoans.filter((l) => !l.returnedAt);
  if (rules.blockIfOverdue && active.some((l) => isOverdue(l, now))) {
    return "Ne možete pozajmiti novu knjigu dok imate knjigu u kašnjenju.";
  }
  if (active.length >= maxBooksForRole(role, rules)) {
    return `Dostigli ste maksimalan broj istovremenih pozajmica (${maxBooksForRole(role, rules)}).`;
  }
  return null;
}

/** Da li pozajmicu još može produžiti. */
export function canRenew(loan: Pick<Loan, "renewalCount" | "returnedAt" | "dueAt">, rules: LoanRules, now = new Date()) {
  if (loan.returnedAt) return { ok: false, reason: "Pozajmica je već vraćena." };
  if (loan.renewalCount >= rules.maxRenewals) return { ok: false, reason: "Pozajmica se može produžiti samo jednom." };
  if (isOverdue(loan, now)) return { ok: false, reason: "Knjiga je u kašnjenju i ne može se produžiti." };
  return { ok: true, reason: null };
}

/** Novi datum isteka nakon produženja. */
export function renewedDueDate(loan: Pick<Loan, "dueAt">, rules: LoanRules): Date {
  return new Date(loan.dueAt.getTime() + rules.renewalDays * 86400000);
}

/** Redosled rezervacija: najstarija koja čeka je prva. */
export function sortReservationQueue<T extends { reservedAt: Date; status: string }>(items: T[]): T[] {
  return items
    .filter((r) => r.status === "waiting")
    .sort((a, b) => a.reservedAt.getTime() - b.reservedAt.getTime());
}
