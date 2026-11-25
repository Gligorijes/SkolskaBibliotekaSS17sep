/**
 * Step-up autentikacija: ponovna potvrda identiteta lozinkom ili TOTP kodom
 * pre osetljivih operacija (prelazak godine, izmena podešavanja, brisanje,
 * anonimizacija, izvoz svih podataka).
 *
 * Potvrda je jednokratna: kolačić sadrži samo nasumični nonce, a trošenje se
 * događa atomarnim UPDATE-om u bazi. Dva istovremena zahteva ne mogu oba da
 * iskoriste istu potvrdu. Kolačić ne sadrži lozinku ni TOTP tajnu.
 */
import { and, eq, isNull, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { operationSnapshots, type User } from "@/db/schema";
import { cookiesSecure } from "./cookies";
import { randomToken } from "./crypto";
import { verifyPassword } from "./password";
import { verifyTwoFactor } from "./totp";

export const STEPUP_COOKIE = "sb_stepup";
export const STEPUP_TTL_SECONDS = 5 * 60;
const STEP_UP_OPERATION = "stepup";

/**
 * Proverava step-up kredencijal.
 * Kada je 2FA uključena, važi SAMO TOTP/rezervni kod – lozinka sama ne sme
 * da otključa osetljivu radnju niti da isključi 2FA.
 */
export async function verifyStepUpCredential(
  user: User,
  password?: string,
  totp?: string,
): Promise<boolean> {
  if (user.twoFactorEnabled) {
    return totp ? verifyTwoFactor(user, totp) : false;
  }
  return Boolean(password && user.passwordHash && (await verifyPassword(user.passwordHash, password)));
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: cookiesSecure,
    sameSite: "strict" as const,
    path: "/",
    maxAge: STEPUP_TTL_SECONDS,
  };
}

/** Kreira novu jednokratnu potvrdu u bazi i upisuje njen nonce u kolačić. */
export async function grantStepUp(userId: string): Promise<void> {
  const nonce = randomToken(24);
  await db.insert(operationSnapshots).values({
    operation: STEP_UP_OPERATION,
    payload: { nonce } as never,
    createdBy: userId,
    expiresAt: new Date(Date.now() + STEPUP_TTL_SECONDS * 1000),
  });
  const store = await cookies();
  store.set(STEPUP_COOKIE, nonce, cookieOptions());
}

async function activeStepUp(user: User) {
  const store = await cookies();
  const nonce = store.get(STEPUP_COOKIE)?.value;
  if (!nonce || nonce.length < 20) return null;
  const [row] = await db
    .select({ id: operationSnapshots.id })
    .from(operationSnapshots)
    .where(
      and(
        eq(operationSnapshots.operation, STEP_UP_OPERATION),
        eq(operationSnapshots.createdBy, user.id),
        isNull(operationSnapshots.undoneAt),
        sql`${operationSnapshots.payload} @> ${JSON.stringify({ nonce })}::jsonb`,
        sql`${operationSnapshots.expiresAt} > now()`,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function hasRecentStepUp(user: User): Promise<boolean> {
  return Boolean(await activeStepUp(user));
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

/**
 * Jednokratno troši potvrdu. Atomarni UPDATE garantuje da će samo jedan
 * zahtev uspeti čak i pri istovremenim pozivima.
 */
export async function consumeStepUp(user: User): Promise<boolean> {
  const active = await activeStepUp(user);
  if (!active) return false;
  const [claimed] = await db
    .update(operationSnapshots)
    .set({ undoneAt: new Date() })
    .where(
      and(
        eq(operationSnapshots.id, active.id),
        isNull(operationSnapshots.undoneAt),
      ),
    )
    .returning({ id: operationSnapshots.id });
  if (!claimed) return false;
  await revokeStepUp();
  return true;
}

/** Briše potvrdu (npr. posle izvršene osetljive operacije). */
export async function revokeStepUp(): Promise<void> {
  const store = await cookies();
  store.delete(STEPUP_COOKIE);
}
