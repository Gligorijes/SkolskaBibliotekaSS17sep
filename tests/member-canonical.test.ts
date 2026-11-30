import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "drizzle/0006_retention_member_closed.sql"),
  "utf8",
);
const journal = JSON.parse(
  readFileSync(resolve(process.cwd(), "drizzle/meta/_journal.json"), "utf8"),
) as { entries: { tag: string }[] };

/** Isti kanonski oblik koji SQL koristi: upper+btrim, pa ukloni QR prefiks. */
function canonical(value: string): string {
  return value.trim().toUpperCase().replace(/^SB17SEP:/, "");
}

function collisions(values: { id: string; memberNumber: string }[]): string[] {
  const groups = new Map<string, Set<string>>();
  for (const value of values) {
    const key = canonical(value.memberNumber);
    if (!key) continue;
    const ids = groups.get(key) ?? new Set<string>();
    ids.add(value.id);
    groups.set(key, ids);
  }
  return [...groups.entries()].filter(([, ids]) => ids.size > 1).map(([key]) => key);
}

describe("kanonizacija članskih brojeva (0006)", () => {
  it("uklanja prefiks tek posle uppercase-a i normalizuje razmake", () => {
    expect(canonical("  sb17sep:uc-0001  ")).toBe("UC-0001");
    expect(canonical("SB17SEP:UC-0002")).toBe("UC-0002");
    expect(canonical("uc-0003")).toBe("UC-0003");
    expect(canonical("ANON-1234")).toBe("ANON-1234");
  });

  it("pronalazi kolizije dva različita korisnika", () => {
    expect(collisions([
      { id: "a", memberNumber: "SB17SEP:UC-0001" },
      { id: "b", memberNumber: "uc-0001" },
      { id: "c", memberNumber: "UC-0002" },
    ])).toEqual(["UC-0001"]);
    expect(collisions([
      { id: "a", memberNumber: "SB17SEP:UC-0001" },
      { id: "b", memberNumber: "UC-0002" },
    ])).toEqual([]);
  });

  it("SQL zaista proverava kolizije, kanonizuje i ponovo gradi jedinstveni indeks", () => {
    expect(migration).toContain("regexp_replace(upper(btrim(member_number)), '^SB17SEP:', '')");
    expect(migration).toContain("HAVING count(DISTINCT id) > 1");
    expect(migration).toContain("RAISE EXCEPTION");
    expect(migration).toContain("DROP INDEX IF EXISTS public.users_member_number_upper_idx");
    expect(migration).toContain("CREATE UNIQUE INDEX users_member_number_upper_idx");
  });

  it("journal i snapshot-i pokrivaju sve ručne migracije", () => {
    expect(journal.entries.map((e) => e.tag)).toContain("0006_retention_member_closed");
    for (const name of ["0004_snapshot.json", "0005_snapshot.json", "0006_snapshot.json"]) {
      expect(() => readFileSync(resolve(process.cwd(), `drizzle/meta/${name}`), "utf8")).not.toThrow();
    }
  });
});
