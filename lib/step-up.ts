/**
 * Step-up autentikacija: ponovna potvrda identiteta lozinkom ili TOTP kodom
 * pre osetljivih operacija (prelazak godine, izmena podešavanja, brisanje,
 * anonimizacija, izvoz svih podataka).
 *
 * Potvrda se pamti u kratkotrajnom httpOnly kolačiću koji je HMAC-potpisan
 * (5 minuta). Kolačić ne sadrži lozinku ni TOTP tajnu.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { User } from "@/db/schema";
import { getEnv } from "./env";
import { verifyPassword } from "./password";
import { verifyTwoFactor } from "./totp";

export const STEPUP_COOKIE = "sb_stepup";
export const STEPUP_TTL_SECONDS = 5 * 60;

function sign(payload: string): string {
  return createHmac("sha256", getEnv().IP_HASH_SECRET).update(payload).digest("base64url");
}

/** Proverava lozinku i/ili TOTP kod korisnika. */
export async function verifyStepUpCredential(
  user: User,
  password?: string,
  totp?: string,
): Promise<boolean> {
  let ok = false;
  if (user.twoFactorEnabled && totp) {
    ok = (await verifyTwoFactor(user, totp)) || ok;
  }
  if (password && user.passwordHash) {
    ok = (await verifyPassword(user.passwordHash, password)) || ok;
  }
  return ok;
}

function createToken(userId: string): string {
  const expiresAt = Date.now() + STEPUP_TTL_SECONDS * 1000;
  const payload = `${userId}.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string, userId: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [uid, expRaw, signature] = parts;
  if (uid !== userId) return false;
  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expected = sign(`${uid}.${expRaw}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function grantStepUp(userId: string): Promise<void> {
  const store = await cookies();
  store.set(STEPUP_COOKIE, createToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.LAN_DEMO !== "1",
    sameSite: "strict",
    path: "/",
    maxAge: STEPUP_TTL_SECONDS,
  });
}

export async function hasRecentStepUp(user: User): Promise<boolean> {
  const store = await cookies();
  const token = store.get(STEPUP_COOKIE)?.value;
  return token ? verifyToken(token, user.id) : false;
}

/** Koristi se u API rutama; baca grešku sa statusom 403 ako potvrda nedostaje. */
export async function requireRecentStepUp(user: User): Promise<void> {
  if (!(await hasRecentStepUp(user))) {
    const err = new Error(
      "Potrebna je ponovna potvrda identiteta (lozinka ili TOTP kod).",
    ) as Error & { status: number };
    err.status = 403;
    throw err;
  }
}

/** Briše potvrdu (npr. posle izvršene osetljive operacije). */
export async function revokeStepUp(): Promise<void> {
  const store = await cookies();
  store.delete(STEPUP_COOKIE);
}
