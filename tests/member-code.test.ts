import { describe, expect, it } from "vitest";
import { normalizeMemberCode } from "@/lib/member-code";

describe("članski broj sa QR karte", () => {
  it("uklanja prefiks QR koda", () => {
    expect(normalizeMemberCode("SB17SEP:UC-0001")).toBe("UC-0001");
    expect(normalizeMemberCode("sb17sep:uc-0001")).toBe("UC-0001");
  });

  it("prihvata ručni unos i dodatne razmake", () => {
    expect(normalizeMemberCode("  uc-0001  ")).toBe("UC-0001");
    expect(normalizeMemberCode("UC-0001")).toBe("UC-0001");
  });

  it("ne menja druge kodove", () => {
    expect(normalizeMemberCode("ANON-1234")).toBe("ANON-1234");
  });
});
