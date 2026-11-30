import { describe, expect, it } from "vitest";
import { canIssueLoansForOthers } from "@/lib/rbac";
import { copyStatusAfterReturn, isReadyHoldExpired } from "@/services/loan-rules";

describe("zaštita poslovnih pravila pozajmica", () => {
  it("samo osoblje sme da izdaje tuđoj članskoj kartici", () => {
    expect(canIssueLoansForOthers(undefined)).toBe(false);
    expect(canIssueLoansForOthers("student")).toBe(false);
    expect(canIssueLoansForOthers("teacher")).toBe(false);
    expect(canIssueLoansForOthers("librarian")).toBe(true);
    expect(canIssueLoansForOthers("admin")).toBe(true);
  });

  it("vraćanje ne prepiše status popravke, gubitka ni otpisa", () => {
    expect(copyStatusAfterReturn("loaned")).toBe("available");
    expect(copyStatusAfterReturn("repair")).toBe("repair");
    expect(copyStatusAfterReturn("lost")).toBe("lost");
    expect(copyStatusAfterReturn("discarded")).toBe("discarded");
    expect(copyStatusAfterReturn("reserved")).toBe("reserved");
  });

  it("istekla ili nepostojeća ready rezervacija više ne drži primerak", () => {
    const now = new Date("2026-01-10T12:00:00Z");
    expect(isReadyHoldExpired({ expiresAt: null }, now)).toBe(true);
    expect(isReadyHoldExpired({ expiresAt: new Date("2026-01-09T12:00:00Z") }, now)).toBe(true);
    expect(isReadyHoldExpired({ expiresAt: new Date("2026-01-10T12:00:00Z") }, now)).toBe(true);
    expect(isReadyHoldExpired({ expiresAt: new Date("2026-01-11T12:00:00Z") }, now)).toBe(false);
  });
});
