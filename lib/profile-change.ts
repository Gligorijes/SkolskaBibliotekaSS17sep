/**
 * Zajednička logika za zahteve promene ličnih podataka.
 * Email, članski broj i uloga namerno nisu u listi – njih menja škola.
 */
import type { User } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import { profileChangesSchema } from "./profile-change-schema";

export const profileFields = ["firstName", "lastName", "grade", "department"] as const;
export type ProfileField = (typeof profileFields)[number];
export type ProfileValue = string | number | null;
export type ProfileChanges = Partial<Record<ProfileField, ProfileValue>>;
export type ProfileSnapshot = Pick<User, ProfileField>;

/** Vraća samo polja koja se zaista razlikuju od trenutnog stanja. */
export function diffProfile(
  current: ProfileSnapshot,
  next: Record<ProfileField, ProfileValue>,
): ProfileChanges {
  const changes: ProfileChanges = {};
  for (const field of profileFields) {
    const before = current[field];
    const after = next[field];
    if (after !== before) changes[field] = after;
  }
  return changes;
}

/** Stroga provera jsonb sadržaja pre nego što se izmena primeni. */
export function parseChanges(raw: unknown): ProfileChanges | null {
  const parsed = profileChangesSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function fieldLabel(field: ProfileField, script: Script): string {
  const labels: Record<ProfileField, string> = {
    firstName: "Ime",
    lastName: "Prezime",
    grade: "Razred",
    department: "Odeljenje",
  };
  return display(labels[field], script);
}

export function formatValue(field: ProfileField, value: ProfileValue, script: Script): string {
  if (value === null || value === undefined) return "—";
  if (field === "grade") return `${value}.`;
  return display(String(value), script);
}
