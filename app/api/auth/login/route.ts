/**
 * POST /api/auth/login – prijava emailom i lozinkom.
 * - generičke poruke (ne otkriva da li nalog postoji)
 * - rate limit po IP, po nalogu i po paru nalog/IP (ne po celom sistemu)
 * - 2FA se proverava istim kanalom kao i lozinka
 *
 * Napomena: ne zaključavamo nalog na 5 neuspeha jer bi bilo koji korisnik
 * koji zna tuđi email mogao da ga onesposobi. Umesto toga ograničavamo broj
 * pokušaja i obaveštavamo korisnika nakon ponovljenih neuspeha.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, loginAttempts, auditLogs } from "@/db/schema";
import { loginSchema } from "@/lib/validation";
import { verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { setAuthCookies } from "@/lib/cookies";
import { hashIp } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { verifyTwoFactor } from "@/lib/totp";
import { dbRateLimit, rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { sendSecurityAlert } from "@/services/mail";

export const runtime = "nodejs";

/** Konstantna generička poruka za neuspešne prijave. */
const GENERIC_ERROR = "Pogrešan email ili lozinka.";
const GENERIC_LIMIT_ERROR = "Prijava trenutno nije dostupna. Pokušaj ponovo kasnije.";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(req: Request) {
  try {
    const ip = trustedClientIp(req);
    const ipHash = hashIp(ip);
    const windowMs = 15 * 60 * 1000;
    // When TRUST_PROXY is not enabled, avoid a global shared IP bucket.
    // Use a per-request fallback key and rely on DB per-user limits below.
    const ipKey = ipHash ? `login:ip:${ipHash}` : untrustedClientKey(req, "login", windowMs);
    // Bez pouzdanog XFF-a ključ je samo otisak UA/jezika i lako se menja;
    // viši prag sprečava da svi korisnici iza istog proxy-ja dele mali bucket.
    const ipLimit = rateLimitResponse(rateLimit(ipKey, 100, windowMs));
    if (ipLimit) {
      return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 401 });
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    // Čak i neispravan ulaz tretiramo kao neuspešnu prijavu (bez curenja informacija).
    if (!parsed.success) {
      await sleep(120);
      if (ipHash) await db.insert(loginAttempts).values({ key: `ip:${ipHash}`, success: false });
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const { email, password, totp } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    // Veštačko kašnjenje kada nalog ne postoji (odbrana od user enumeration).
    if (!user) {
      await sleep(120);
      if (ipHash) await db.insert(loginAttempts).values({ key: `ip:${ipHash}`, success: false });
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const now = new Date();
    const locked = Boolean(user.lockedUntil && user.lockedUntil > now);
    const inactive = !user.isActive;

    const pairKey = ipHash
      ? `login:pair:${user.id}:${ipHash}`
      : untrustedClientKey(req, `login:pair:${user.id}`, windowMs);
    const pairLimit = rateLimitResponse(rateLimit(pairKey, 100, windowMs));
    if (pairLimit) return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 401 });
    const userLimit = rateLimitResponse(rateLimit(`login:user:${user.id}`, 50, 15 * 60 * 1000));
    if (userLimit) return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 401 });
    // DB ograničenje je merodavno na više instanci i posle restarta.
    const dbLimited = await dbRateLimit(`user:${user.id}`, 20, 15 * 60 * 1000, false);
    if (!dbLimited.ok) {
      return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 401 });
    }

    const passwordOk =
      !locked &&
      !inactive &&
      Boolean(user.passwordHash && (await verifyPassword(user.passwordHash, password)));
    const twoFactorOk =
      passwordOk && (!user.twoFactorEnabled || Boolean(totp && (await verifyTwoFactor(user, totp))));
    const needsTwoFactor = passwordOk && user.twoFactorEnabled && !totp;

    if (needsTwoFactor && !locked && !inactive) {
      return Response.json({ twoFactorRequired: true }, { status: 200 });
    }

    if (!passwordOk || !twoFactorOk || locked || inactive) {
      if (!inactive) {
        const newCount = user.failedLoginCount + 1;
        await db
          .update(users)
          .set({ failedLoginCount: newCount, updatedAt: new Date() })
          .where(eq(users.id, user.id));
        const attempts = [{ key: `user:${user.id}`, success: false }];
        if (ipHash) attempts.unshift({ key: `ip:${ipHash}`, success: false });
        await db.insert(loginAttempts).values(attempts);
        if (newCount === 5) {
          await sendSecurityAlert(normalizedEmail, "ponovljeni neuspešni pokušaji prijave");
          await db.insert(auditLogs).values({
            actorId: user.id,
            action: "auth.login_repeated_failures",
            entityType: "user",
            entityId: user.id,
            ipHash,
          });
        }
      } else {
        await sleep(120);
      }
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    // Uspešna prijava
    const userAgent = req.headers.get("user-agent")?.slice(0, 200) ?? "Nepoznat uređaj";
    const session = await createSession(user, userAgent, ipHash);
    const env = getEnv();

    await db
      .update(users)
      .set({
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    const successAttempts = [{ key: `user:${user.id}`, success: true }];
    if (ipHash) successAttempts.unshift({ key: `ip:${ipHash}`, success: true });
    await db.insert(loginAttempts).values(successAttempts);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      ipHash,
    });

    await setAuthCookies(session.accessToken, session.refreshToken, env.REFRESH_TOKEN_TTL_DAYS * 86400);

    return Response.json({
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        grade: user.grade,
        department: user.department,
        mustChangePassword: user.mustChangePassword,
      },
      mustChangePassword: user.mustChangePassword,
    });
  } catch {
    logger.error("auth.login_failed_unexpectedly");
    return Response.json({ error: "Prijava trenutno nije dostupna. Pokušaj kasnije." }, { status: 500 });
  }
}
