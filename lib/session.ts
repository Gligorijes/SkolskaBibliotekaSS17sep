/**
 * Upravljanje sesijama: refresh token sa rotacijom i detekcijom ponovne upotrebe.
 * Ako se stari (već iskorišćen) token ponovo pošalje -> cela porodica se poništava.
 * Rotacija je u transakciji da istovremeni zahtevi ne bi mogli da je preteknu.
 */
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";
import { getEnv } from "./env";
import { legacyTokenHash, randomToken, tokenHash } from "./crypto";
import { signAccessToken } from "./jwt";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresAt: Date;
}

function refreshTtl(): Date {
  const days = getEnv().REFRESH_TOKEN_TTL_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

/** Heševi za novi i legacy token (legacy se samo čita, ne upisuje). */
export function hashesFor(refreshToken: string): string[] {
  return [...new Set([tokenHash(refreshToken), legacyTokenHash(refreshToken)])];
}

/** Kreira novu sesiju i vraća par tokena. */
export async function createSession(
  user: User,
  deviceLabel?: string,
  ipHash?: string | null,
): Promise<TokenPair> {
  const refreshToken = randomToken(32);
  const familyId = crypto.randomUUID();
  const expiresAt = refreshTtl();

  const [session] = await db
    .insert(sessions)
    .values({
      userId: user.id,
      familyId,
      tokenHash: tokenHash(refreshToken),
      deviceLabel: deviceLabel?.slice(0, 200) ?? null,
      ipHash: ipHash ?? null,
      expiresAt,
    })
    .returning();

  const accessToken = await signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
    memberNumber: user.memberNumber,
    mustChangePassword: user.mustChangePassword,
    twoFactorEnabled: user.twoFactorEnabled,
    sessionId: session.id,
  });

  return { accessToken, refreshToken, sessionId: session.id, expiresAt };
}

export class SessionReuseError extends Error {
  constructor() {
    super("Otkrivena je ponovna upotreba tokena. Sve sesije su poništene.");
  }
}

/** Rotira refresh token. Vraća novi par ili baca grešku. */
export async function rotateSession(
  refreshToken: string,
  user: User,
): Promise<TokenPair> {
  const hashes = hashesFor(refreshToken);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(sessions)
      .where(inArray(sessions.tokenHash, hashes))
      .limit(1)
      .for("update");

    if (!session) throw new Error("Nevažeća sesija. Prijavi se ponovo.");

    if (session.usedAt) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(eq(sessions.familyId, session.familyId));
      throw new SessionReuseError();
    }
    if (session.revokedAt) throw new Error("Sesija je poništena.");
    if (session.expiresAt < now) throw new Error("Sesija je istekla.");
    if (session.userId !== user.id) throw new Error("Nevažeća sesija.");

    // Ponovo proveri porodicu unutar transakcije: istovremeni logout ne sme
    // da bude preteknut ubacivanjem nove sesije.
    const [family] = await tx
      .select({ revokedAt: sessions.revokedAt })
      .from(sessions)
      .where(eq(sessions.familyId, session.familyId))
      .limit(1)
      .for("update");
    if (family?.revokedAt) throw new Error("Sesija je poništena.");

    const [updated] = await tx
      .update(sessions)
      .set({ usedAt: now })
      .where(
        and(
          eq(sessions.id, session.id),
          isNull(sessions.usedAt),
          isNull(sessions.revokedAt),
        ),
      )
      .returning();
    if (!updated) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(eq(sessions.familyId, session.familyId));
      throw new SessionReuseError();
    }

    const newRefresh = randomToken(32);
    const expiresAt = refreshTtl();
    const [newSession] = await tx
      .insert(sessions)
      .values({
        userId: user.id,
        familyId: session.familyId,
        tokenHash: tokenHash(newRefresh),
        deviceLabel: session.deviceLabel,
        ipHash: session.ipHash,
        expiresAt,
      })
      .returning();

    // Access token mora da nosi ID NOVE sesije da bi opoziv odmah važio.
    const accessToken = await signAccessToken({
      sub: user.id,
      role: user.role,
      email: user.email,
      memberNumber: user.memberNumber,
      mustChangePassword: user.mustChangePassword,
      twoFactorEnabled: user.twoFactorEnabled,
      sessionId: newSession.id,
    });

    return { accessToken, refreshToken: newRefresh, sessionId: newSession.id, expiresAt };
  });
}

/**
 * Rotacija kada access token više nije dostupan (istekao).
 * Korisnik se učitava iz sesije u bazi.
 */
export async function rotateSessionByToken(refreshToken: string): Promise<TokenPair> {
  const [session] = await db
    .select()
    .from(sessions)
    .where(inArray(sessions.tokenHash, hashesFor(refreshToken)))
    .limit(1);
  if (!session) throw new Error("Nevažeća sesija.");
  if (session.revokedAt || session.usedAt) throw new SessionReuseError();
  if (session.expiresAt < new Date()) throw new Error("Sesija je istekla.");

  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user || !user.isActive) throw new Error("Nalog nije aktivan.");
  return rotateSession(refreshToken, user);
}

/** Vraća true samo ako je access token još vezan za aktivnu sesiju. */
export async function isSessionActive(sessionId: string, userId: string): Promise<boolean> {
  const [session] = await db
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        isNull(sessions.usedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(session);
}

export async function revokeFamily(familyId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.familyId, familyId));
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sessionId));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.userId, userId));
}

export async function listUserSessions(userId: string) {
  return db
    .select({
      id: sessions.id,
      deviceLabel: sessions.deviceLabel,
      ipHash: sessions.ipHash,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
      revokedAt: sessions.revokedAt,
    })
    .from(sessions)
    .where(eq(sessions.userId, userId));
}
