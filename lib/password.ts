/**
 * Hešovanje lozinki argon2id + provera protiv liste najčešćih lozinki.
 * Bez prisilne rotacije, bez sigurnosnih pitanja.
 */
import argon2 from "argon2";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomToken } from "./crypto";
import { withArgon2Semaphore } from "./rate-limit";

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB (OWASP preporuka)
  timeCost: 2,
  parallelism: 1,
};

/** Zod šema: minimalno 10 znakova, bez veoma čestih lozinki. */
export const passwordSchema = z
  .string()
  .min(10, "Lozinka mora imati najmanje 10 znakova.")
  .max(128, "Lozinka je preduga.")
  .refine((pw) => !isCommonPassword(pw), {
    message: "Lozinka je previše česta. Izaberi drugačiju.",
  })
  .refine((pw) => /[a-zA-ZŠĐČĆŽšđčćž]/.test(pw) && /\d/.test(pw), {
    message: "Lozinka mora sadržati bar jedno slovo i jedan broj.",
  });

let commonPasswords: Set<string> | null = null;

/** Učitava lokalnu listu najčešćih lozinki (bez spoljnih servisa). */
function getCommonPasswords(): Set<string> {
  if (commonPasswords) return commonPasswords;
  try {
    const raw = readFileSync(join(process.cwd(), "data", "common-passwords.txt"), "utf8");
    commonPasswords = new Set(
      raw
        .split(/\r?\n/)
        .map((l) => l.trim().toLowerCase())
        .filter(Boolean),
    );
  } catch {
    // Bez liste ne sme da se kreira nijedna lozinka; greška je konfiguracioni problem.
    throw new Error("Nedostaje data/common-passwords.txt. Proveri da je fajl kopiran u produkcijski image.");
  }
  return commonPasswords;
}

export function isCommonPassword(pw: string): boolean {
  return getCommonPasswords().has(pw.toLowerCase());
}

/** Unapred izračunat heš za izjednačavanje vremena (nepostojeći nalog).
 * Eager inicijalizacija – pokreće se pri učitavanju modula, ne pri prvoj proveri. */
let dummyHashPromise: Promise<string> | null = null;
function initDummyHash(): Promise<string> {
  return hashPassword(randomToken(16));
}
// Pokreni odmah pri učitavanju modula (eager)
dummyHashPromise = initDummyHash();

export const dummyHash = () => dummyHashPromise!;

export async function hashPassword(password: string): Promise<string> {
  return withArgon2Semaphore(() => argon2.hash(password, ARGON2_OPTIONS));
}

/** Verifikacija; vraća objekat sa verified i needsRehash. Opciono callback za rehash. */
export async function verifyPassword(
  hash: string,
  password: string,
  onRehash?: (newHash: string) => Promise<void>,
): Promise<{ verified: boolean; needsRehash: boolean }> {
  return withArgon2Semaphore(async () => {
    try {
      const verified = await argon2.verify(hash, password);
      const needsRehash = argon2.needsRehash(hash, ARGON2_OPTIONS);
      if (verified && needsRehash && onRehash) {
        const newHash = await argon2.hash(password, ARGON2_OPTIONS);
        await onRehash(newHash);
      }
      return { verified, needsRehash };
    } catch {
      return { verified: false, needsRehash: false };
    }
  });
}
