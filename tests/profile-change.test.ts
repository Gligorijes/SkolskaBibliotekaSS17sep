import { describe, expect, it } from "vitest";
import { diffProfile, fieldLabel, formatValue, parseChanges } from "@/lib/profile-change";
import {
  profileChangeRequestSchema,
  profileRequestDecisionSchema,
} from "@/lib/validation";

const current = {
  firstName: "Ana",
  lastName: "Anić",
  grade: 2,
  department: "II-1",
};

describe("diffProfile", () => {
  it("vraća samo polja koja se zaista menjaju", () => {
    expect(diffProfile(current, { ...current, lastName: "Nović" })).toEqual({
      lastName: "Nović",
    });
  });

  it("prazan objekat kada nema izmena", () => {
    expect(diffProfile(current, current)).toEqual({});
  });

  it("ispravno barata null vrednostima (razred i odeljenje)", () => {
    expect(diffProfile(current, { ...current, grade: null, department: null })).toEqual({
      grade: null,
      department: null,
    });
  });
});

describe("parseChanges", () => {
  it("prihvata dozvoljena polja", () => {
    expect(parseChanges({ firstName: "Ana", grade: 3, department: null })).toEqual({
      firstName: "Ana",
      grade: 3,
      department: null,
    });
  });

  it("odbija nepoznata polja (email, uloga, članski broj nikad ne prolaze)", () => {
    expect(parseChanges({ firstName: "Ana", email: "novi@skola.rs" })).toBeNull();
    expect(parseChanges({ role: "admin" })).toBeNull();
    expect(parseChanges({ memberNumber: "12345" })).toBeNull();
  });

  it("odbija nevažeće vrednosti i prazan objekat", () => {
    expect(parseChanges({ grade: 9 })).toBeNull();
    expect(parseChanges({ grade: "3" })).toBeNull();
    expect(parseChanges({})).toBeNull();
  });
});

describe("validacione šeme za zahtev promene podataka", () => {
  it("profileChangeRequestSchema proverava sva polja", () => {
    expect(profileChangeRequestSchema.safeParse({
      firstName: "Ana",
      lastName: "Anić",
      grade: 2,
      department: "II-1",
      note: "",
    }).success).toBe(true);

    expect(profileChangeRequestSchema.safeParse({
      firstName: "A",
      lastName: "Anić",
      grade: 2,
      department: null,
    }).success).toBe(false);
  });

  it("profileRequestDecisionSchema prihvata samo poznate odluke", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(profileRequestDecisionSchema.safeParse({ id, decision: "approved" }).success).toBe(true);
    expect(profileRequestDecisionSchema.safeParse({ id, decision: "unknown" }).success).toBe(false);
    expect(profileRequestDecisionSchema.safeParse({ id: "nije-uuid", decision: "approved" }).success).toBe(false);
  });
});

describe("prikaz vrednosti u istoriji zahteva", () => {
  it("formatira razred i prazne vrednosti", () => {
    expect(formatValue("grade", 3, "latin")).toBe("3.");
    expect(formatValue("department", null, "latin")).toBe("—");
    expect(formatValue("firstName", "Ana", "latin")).toBe("Ana");
  });

  it("etikete polja su na srpskom", () => {
    expect(fieldLabel("firstName", "latin")).toBe("Ime");
    expect(fieldLabel("department", "latin")).toBe("Odeljenje");
  });
});
