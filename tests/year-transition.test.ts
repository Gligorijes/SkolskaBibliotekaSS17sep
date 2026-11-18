import { describe, expect, it } from "vitest";
import { studentTransition } from "@/services/year-transition";

describe("prelazak školske godine", () => {
  it("učenik opšteg profila prelazi I → II, III → IV", () => {
    expect(studentTransition(1, 4, false)).toMatchObject({ action: "promote", from: "I", to: "II" });
    expect(studentTransition(3, 4, false)).toMatchObject({ action: "promote", from: "III", to: "IV" });
  });

  it("Bravar-zavarivač (3 godine) završava posle III razreda", () => {
    expect(studentTransition(3, 3, false)).toMatchObject({ action: "graduate", canArchive: true });
    expect(studentTransition(2, 3, false)).toMatchObject({ action: "promote", to: "III" });
  });

  it("učenik se ne arhivira dok ima nerazdužene knjige", () => {
    expect(studentTransition(4, 4, false)).toMatchObject({ action: "graduate", canArchive: true });
    expect(studentTransition(4, 4, true)).toMatchObject({ action: "graduate", canArchive: false });
  });

  it("podrazumevano trajanje je 4 godine ako profil nema podatak", () => {
    expect(studentTransition(4, null, false).action).toBe("graduate");
    expect(studentTransition(2, undefined, false).action).toBe("promote");
  });
});
