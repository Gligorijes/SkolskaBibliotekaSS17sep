/**
 * Upravljanje sesijama: refresh token sa rotacijom i detekcijom ponovne upotrebe.
 * Ako se stari (već iskorišćen) token ponovo pošalje -> cela porodica se poništava.
 */
import { eq, and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";
import { getEnv } from "./env";
import { randomToken, sha256 } from "./crypto";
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
      tokenHash: sha256(refreshToken),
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
  const tokenHash = sha256(refreshToken);
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  if (!session) throw new Error("Nevažeća sesija. Prijavi se ponovo.");

  // Detekcija ponovne upotrebe
  if (session.usedAt) {
    await revokeFamily(session.familyId);
    throw new SessionReuseError();
  }
  if (session.revokedAt) throw new Error("Sesija je poništena.");
  if (session.expiresAt < new Date()) throw new Error("Sesija je istekla.");
  if (session.userId !== user.id) throw new Error("Nevažeća sesija.");

  // Atomarno: označi staru kao iskorišćenu samo ako još nije
  const [updated] = await db
    .update(sessions)
    .set({ usedAt: new Date() })
    .where(and(eq(sessions.id, session.id), isNull(sessions.usedAt)))
    .returning();
  if (!updated) {
    await revokeFamily(session.familyId);
    throw new SessionReuseError();
  }

  const newRefresh = randomToken(32);
  const expiresAt = refreshTtl();
  await db.insert(sessions).values({
    userId: user.id,
    familyId: session.familyId,
    tokenHash: sha256(newRefresh),
    deviceLabel: session.deviceLabel,
    ipHash: session.ipHash,
    expiresAt,
  });

  const accessToken = await signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
    memberNumber: user.memberNumber,
    mustChangePassword: user.mustChangePassword,
    twoFactorEnabled: user.twoFactorEnabled,
    sessionId: session.id,
  });

  return { accessToken, refreshToken: newRefresh, sessionId: session.id, expiresAt };
}

/**
 * Rotacija kada access token više nije dostupan (istekao).
 * Korisnik se učitava iz sesije u bazi.
 */
export async function rotateSessionByToken(refreshToken: string): Promise<TokenPair> {
  const tokenHash = sha256(refreshToken);
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  if (!session) throw new Error("Nevažeća sesija.");

  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user || !user.isActive) throw new Error("Nalog nije aktivan.");
  return rotateSession(refreshToken, user);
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
