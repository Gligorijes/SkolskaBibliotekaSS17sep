import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOAN_RULES,
  borrowBlockReason,
  canRenew,
  computeDueDate,
  isOverdue,
  maxBooksForRole,
  renewedDueDate,
  sortReservationQueue,
} from "@/services/loan-rules";

describe("pravila pozajmica", () => {
  it("nastavnik ima duži rok i veći maksimalan broj knjiga", () => {
    expect(maxBooksForRole("teacher", DEFAULT_LOAN_RULES)).toBe(10);
    expect(maxBooksForRole("student", DEFAULT_LOAN_RULES)).toBe(3);
    const now = new Date("2026-01-01T10:00:00Z");
    expect(computeDueDate(now, "student", DEFAULT_LOAN_RULES).toISOString()).toBe("2026-01-15T10:00:00.000Z");
    expect(computeDueDate(now, "teacher", DEFAULT_LOAN_RULES).toISOString()).toBe("2026-01-31T10:00:00.000Z");
  });

  it("detektuje kašnjenje i blokira novu pozajmicu", () => {
    const now = new Date("2026-01-20T10:00:00Z");
    const overdue = { dueAt: new Date("2026-01-10T10:00:00Z"), returnedAt: null };
    expect(isOverdue(overdue, now)).toBe(true);
    expect(borrowBlockReason("student", [overdue], DEFAULT_LOAN_RULES, now)).toContain("kašnjenju");
    expect(borrowBlockReason("student", [{ dueAt: new Date("2026-02-01"), returnedAt: new Date("2026-01-19") }], DEFAULT_LOAN_RULES, now)).toBeNull();
  });

  it("blokira pozajmicu po dostizanju maksimuma", () => {
    const now = new Date("2026-01-01T10:00:00Z");
    const active = Array.from({ length: 3 }, () => ({ dueAt: new Date("2026-02-01"), returnedAt: null }));
    expect(borrowBlockReason("student", active, DEFAULT_LOAN_RULES, now)).toContain("maksimalan");
  });

  it("dozvoljava jedno produženje i produžava rok", () => {
    const loan = { renewalCount: 0, returnedAt: null, dueAt: new Date("2026-01-15T10:00:00Z") };
    expect(canRenew(loan, DEFAULT_LOAN_RULES, new Date("2026-01-10"))).toEqual({ ok: true, reason: null });
    expect(canRenew({ ...loan, renewalCount: 1 }, DEFAULT_LOAN_RULES).ok).toBe(false);
    expect(canRenew({ ...loan, dueAt: new Date("2026-01-01") }, DEFAULT_LOAN_RULES, new Date("2026-01-10")).ok).toBe(false);
    expect(renewedDueDate(loan, DEFAULT_LOAN_RULES).toISOString()).toBe("2026-01-29T10:00:00.000Z");
  });

  it("redosled rezervacija je po vremenu prijave", () => {
    const queue = [
      { id: "b", reservedAt: new Date("2026-01-02"), status: "waiting" },
      { id: "a", reservedAt: new Date("2026-01-01"), status: "waiting" },
      { id: "c", reservedAt: new Date("2025-12-31"), status: "fulfilled" },
    ];
    expect(sortReservationQueue(queue).map((r) => r.id)).toEqual(["a", "b"]);
  });
});
