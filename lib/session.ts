/**
 * Upravljanje sesijama: refresh token sa rotacijom i detekcijom ponovne upotrebe.
 * Ako se stari (već iskorišćen) token ponovo pošalje -> cela porodica se poništava.
 * Rotacija je u transakciji da istovremeni zahtevi ne bi mogli da je preteknu.
 */
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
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

// From env: ABSOLUTE_SESSION_DAYS (default 30)
function absoluteSessionDays(): number {
  return getEnv().ABSOLUTE_SESSION_DAYS ?? 30;
}

function refreshTtl(): Date {
  const days = getEnv().REFRESH_TOKEN_TTL_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function familyAbsoluteDeadline(familyCreatedAt: Date): Date {
  return new Date(familyCreatedAt.getTime() + absoluteSessionDays() * 24 * 60 * 60 * 1000);
}

function capToAbsoluteDeadline(expiresAt: Date, familyCreatedAt: Date): Date {
  const absolute = familyAbsoluteDeadline(familyCreatedAt);
  return expiresAt > absolute ? absolute : expiresAt;
}

async function familyCreatedAt(
  tx: Pick<typeof db, "select">,
  familyId: string,
): Promise<Date | null> {
  const [row] = await tx
    .select({ createdAt: sessions.createdAt })
    .from(sessions)
    .where(eq(sessions.familyId, familyId))
    .orderBy(asc(sessions.createdAt))
    .limit(1);
  return row?.createdAt ?? null;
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
  tx: Pick<typeof db, "insert"> = db,
): Promise<TokenPair> {
  const refreshToken = randomToken(32);
  const familyId = crypto.randomUUID();
  const createdAt = new Date();
  const expiresAt = capToAbsoluteDeadline(refreshTtl(), createdAt);

  const [session] = await tx
    .insert(sessions)
    .values({
      userId: user.id,
      familyId,
      tokenHash: tokenHash(refreshToken),
      deviceLabel: deviceLabel?.slice(0, 200) ?? null,
      ipHash: ipHash ?? null,
      expiresAt,
      createdAt,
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

/**
 * Proverava da li je dati refresh token već korišćen u poslednjih
 * GRACE_WINDOW_SECONDS sekundi (isti token poslato sa dva taba skoro istovremeno).
 * Vraća sesiju ako je u grace period-u, inače null.
 */
const GRACE_WINDOW_SECONDS = 30;

async function checkGracePeriod(
  tx: Pick<typeof db, "select">,
  token: string,
): Promise<{ sessionId: string; userId: string } | null> {
  const hashes = hashesFor(token);
  const cutoff = new Date(Date.now() - GRACE_WINDOW_SECONDS * 1000);
  const [row] = await tx
    .select({ sessionId: sessions.id, userId: sessions.userId })
    .from(sessions)
    .where(
      and(
        inArray(sessions.tokenHash, hashes),
        // Check if token was used recently (within grace window) instead of checking for null usedAt
        // because rotated tokens have usedAt set to the rotation time
        gt(sessions.usedAt, cutoff),
        gt(sessions.updatedAt ?? sessions.createdAt, cutoff),
      ),
    )
    .limit(1);
  return row ?? null;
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

    // Lock all family rows in a stable order so reuse detection and revocation
    // happen atomically, without concurrent rotate/refresh inserting a new row.
    const familyRows = await tx
      .select({ revokedAt: sessions.revokedAt })
      .from(sessions)
      .where(eq(sessions.familyId, session.familyId))
      .orderBy(asc(sessions.createdAt), asc(sessions.id))
      .for("update");
    const familyRevoked = familyRows.some((row) => row.revokedAt);

    if (session.usedAt) {
      // Grace period: dozvoli isti token ako je rotacija završena u poslednjih
      // GRACE_WINDOW_SECONDS sekundi (paralelni zahtevi sa dva taba).
      const grace = await checkGracePeriod(tx, refreshToken);
      if (grace && grace.sessionId === session.id) {
        // Vrati novootvoreni access token bez nove rotacije
        const accessToken = await signAccessToken({
          sub: user.id,
          role: user.role,
          email: user.email,
          memberNumber: user.memberNumber,
          mustChangePassword: user.mustChangePassword,
          twoFactorEnabled: user.twoFactorEnabled,
          sessionId: session.id,
        });
        return { accessToken, refreshToken, sessionId: session.id, expiresAt: session.expiresAt };
      }
      if (!familyRevoked) {
        await tx
          .update(sessions)
          .set({ revokedAt: now })
          .where(eq(sessions.familyId, session.familyId));
      }
      throw new SessionReuseError();
    }
    if (session.revokedAt || familyRevoked) throw new Error("Sesija je poništena.");
    if (session.expiresAt < now) throw new Error("Sesija je istekla.");
    if (session.userId !== user.id) throw new Error("Nevažeća sesija.");

    const familyStart = (await familyCreatedAt(tx, session.familyId)) ?? session.createdAt;
    const absoluteDeadline = familyAbsoluteDeadline(familyStart);
    if (absoluteDeadline <= now) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(eq(sessions.familyId, session.familyId));
      throw new Error("Sesija je istekla.");
    }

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
    // Apsolutni rok se računa od najstarije sesije u porodici, ne od već
    // izračunatog apsolutnog roka (to bi produžilo važenje za dodatnih 30 dana).
    const expiresAt = capToAbsoluteDeadline(refreshTtl(), familyStart);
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
 * Sve validacije i rotacija u JEDNOJ transakciji da bi se izbegla trka.
 */
export async function rotateSessionByToken(refreshToken: string): Promise<TokenPair> {
  const hashes = hashesFor(refreshToken);
  const now = new Date();

  return db.transaction(async (tx) => {
    // 1. Nađi sesiju i zaključaj red
    const [session] = await tx
      .select()
      .from(sessions)
      .where(inArray(sessions.tokenHash, hashes))
      .limit(1)
      .for("update");

    if (!session) throw new Error("Nevažeća sesija.");

    // 2. Zaključaj sve redove porodice za detekciju ponovne upotrebe
    const familyRows = await tx
      .select({ revokedAt: sessions.revokedAt })
      .from(sessions)
      .where(eq(sessions.familyId, session.familyId))
      .orderBy(asc(sessions.createdAt), asc(sessions.id))
      .for("update");
    const familyRevoked = familyRows.some((row) => row.revokedAt);

    // 3. Proveri da li je sesija već iskorišćena (reuse detekcija)
    if (session.revokedAt || session.usedAt) {
      if (!familyRevoked) {
        await tx
          .update(sessions)
          .set({ revokedAt: now })
          .where(eq(sessions.familyId, session.familyId));
      }
      throw new SessionReuseError();
    }
    if (familyRevoked) throw new Error("Sesija je poništena.");
    if (session.expiresAt < now) throw new Error("Sesija je istekla.");

    // 4. Proveri apsolutni rok (30 dana od prve sesije u porodici)
    const familyStart = (await familyCreatedAt(tx, session.familyId)) ?? session.createdAt;
    const absoluteDeadline = familyAbsoluteDeadline(familyStart);
    if (absoluteDeadline <= now) {
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(eq(sessions.familyId, session.familyId));
      throw new Error("Sesija je istekla.");
    }

    // 5. Oznaci trenutnu sesiju kao iskorišćenju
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

    // 5. Kreiraj novu sesiju u istoj transakciji
    const expiresAt = capToAbsoluteDeadline(refreshTtl(), familyStart);
    const newRefresh = randomToken(32);
    const [newSession] = await tx
      .insert(sessions)
      .values({
        userId: session.userId,
        familyId: session.familyId,
        tokenHash: tokenHash(randomToken(32)), // Will be replaced below
        deviceLabel: session.deviceLabel,
        ipHash: session.ipHash,
        expiresAt,
      })
      .returning();

    // Fix: update with correct token hash
    await tx
      .update(sessions)
      .set({ tokenHash: tokenHash(newRefresh) })
      .where(eq(sessions.id, newSession.id));

    // 6. Učitaj korisnika
    const [user] = await tx.select().from(users).where(eq(users.id, session.userId)).limit(1);
    if (!user || !user.isActive) throw new Error("Nalog nije aktivan.");

    // 7. Generiši access token sa NOVIM sessionId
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

/** Vraća true samo ako je access token još vezan za aktivnu sesiju. */
export async function isSessionActive(sessionId: string, userId: string): Promise<boolean> {
  const now = new Date();
  const [session] = await db
    .select({
      userId: sessions.userId,
      familyId: sessions.familyId,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        isNull(sessions.usedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);
  if (!session) return false;
  const absoluteDeadline = familyAbsoluteDeadline(
    (await familyCreatedAt(db, session.familyId)) ?? session.createdAt,
  );
  return absoluteDeadline > now;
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
  const now = new Date();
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
    .where(
      and(
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        isNull(sessions.usedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .orderBy(sessions.createdAt);
}
