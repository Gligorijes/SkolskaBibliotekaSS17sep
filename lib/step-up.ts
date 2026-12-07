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
import { auditLogs, operationSnapshots, type User } from "@/db/schema";
import { cookiesSecure } from "./cookies";
import { randomToken } from "./crypto";
import { verifyPassword } from "./password";
import { verifyTwoFactor } from "./totp";
import { getEnv } from "./env";

export const STEPUP_COOKIE = "sb_stepup";
export const STEPUP_TTL_SECONDS = 5 * 60;
const STEP_UP_OPERATION = "stepup";
const DEFAULT_STEP_UP_TARGET = "generic";

export type StepUpContext = {
  sessionId?: string | null;
  operation?: string | null;
  ipHash?: string | null;
};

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

function normalizeOperation(operation?: string | null): string {
  const value = operation?.trim();
  return value ? value.slice(0, 120) : DEFAULT_STEP_UP_TARGET;
}

function stepUpPayload(nonce: string, context: StepUpContext = {}) {
  return {
    nonce,
    sessionId: context.sessionId ?? null,
    operation: normalizeOperation(context.operation),
  } as never;
}

async function auditStepUp(
  action: string,
  user: User,
  context: StepUpContext,
  extra?: Record<string, unknown>,
) {
  try {
    await db.insert(auditLogs).values({
      actorId: user.id,
      action,
      entityType: "user",
      entityId: user.id,
      ipHash: context.ipHash ?? null,
      newValue: {
        operation: normalizeOperation(context.operation),
        sessionId: context.sessionId ?? null,
        ...(extra ?? {}),
      } as never,
    });
  } catch {
    // Step-up audit must not block the main auth flow.
  }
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
export async function grantStepUp(user: User | string, context: StepUpContext = {}): Promise<void> {
  const userId = typeof user === "string" ? user : user.id;
  const userObj = typeof user === "string" ? ({ id: userId } as User) : user;
  const nonce = randomToken(24);
  const payload = stepUpPayload(nonce, context);
  await db.insert(operationSnapshots).values({
    operation: STEP_UP_OPERATION,
    payload,
    createdBy: userId,
    expiresAt: new Date(Date.now() + STEPUP_TTL_SECONDS * 1000),
  });
  const store = await cookies();
  store.set(STEPUP_COOKIE, nonce, cookieOptions());
  await auditStepUp("auth.step_up_granted", userObj, context);
}

async function activeStepUp(user: User, context: StepUpContext = {}) {
  const store = await cookies();
  const nonce = store.get(STEPUP_COOKIE)?.value;
  if (!nonce || nonce.length < 20) return null;
  const conditions = [
    eq(operationSnapshots.operation, STEP_UP_OPERATION),
    eq(operationSnapshots.createdBy, user.id),
    isNull(operationSnapshots.undoneAt),
    sql`${operationSnapshots.payload} @> ${JSON.stringify({ nonce })}::jsonb`,
    sql`${operationSnapshots.expiresAt} > now()`,
  ];
  // Backward-compatible binding: only enforce when the step-up was issued with a binding.
  if (context.sessionId) {
    conditions.push(
      sql`(${operationSnapshots.payload}->>'sessionId' is null or ${operationSnapshots.payload}->>'sessionId' = ${context.sessionId})`,
    );
  }
  if (context.operation) {
    conditions.push(
      sql`(${operationSnapshots.payload}->>'operation' is null or ${operationSnapshots.payload}->>'operation' = ${normalizeOperation(context.operation)})`,
    );
  }
  const [row] = await db
    .select({ id: operationSnapshots.id, payload: operationSnapshots.payload })
    .from(operationSnapshots)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

export async function hasRecentStepUp(user: User, context: StepUpContext = {}): Promise<boolean> {
  // Lokalni/single-machine režim: ne traži ponovnu potvrdu za izmene.
  if (getEnv().ALLOW_STAFF_WITHOUT_2FA) return true;
  return Boolean(await activeStepUp(user, context));
}

/** Koristi se u API rutama; baca grešku sa statusom 403 ako potvrda nedostaje. */
export async function requireRecentStepUp(user: User, context: StepUpContext = {}): Promise<void> {
  if (getEnv().ALLOW_STAFF_WITHOUT_2FA) return;
  if (!(await hasRecentStepUp(user, context))) {
    await auditStepUp("auth.step_up_missing", user, context);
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
export async function consumeStepUp(user: User, context: StepUpContext = {}): Promise<boolean> {
  // Lokalni/single-machine režim: bez step-up/2FA potvrde za izmene.
  if (getEnv().ALLOW_STAFF_WITHOUT_2FA) return true;
  const active = await activeStepUp(user, context);
  if (!active) {
    await auditStepUp("auth.step_up_consume_failed", user, context);
    return false;
  }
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
  if (!claimed) {
    await auditStepUp("auth.step_up_consume_failed", user, context, { snapshotId: active.id });
    return false;
  }
  await revokeStepUp();
  await auditStepUp("auth.step_up_consumed", user, context, { snapshotId: active.id });
  return true;
}

/** Briše potvrdu (npr. posle izvršene osetljive operacije). */
export async function revokeStepUp(): Promise<void> {
  const store = await cookies();
  store.delete(STEPUP_COOKIE);
}
