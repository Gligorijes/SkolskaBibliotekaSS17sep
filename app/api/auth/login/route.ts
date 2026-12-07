/** POST /api/auth/login – prijava emailom i lozinkom. */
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
import { dbRateLimit, rateLimit } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { readJsonBody } from "@/lib/http";

export const runtime = "nodejs";

const GENERIC_ERROR = "Pogrešan email, lozinka ili kod za prijavu.";
const GENERIC_LIMIT_ERROR = "Previše pokušaja. Sačekaj malo pa pokušaj ponovo.";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const windowMs = 15 * 60 * 1000;
  const ipKey = ipHash ? `login:ip:${ipHash}` : untrustedClientKey(req, "login", windowMs);
  const ipLimited = rateLimit(ipKey, 100, windowMs);
  if (!ipLimited.ok) {
    return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 429, headers: { "Retry-After": String(ipLimited.retryAfter) } });
  }

  try {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = loginSchema.safeParse(body.data);
    if (!parsed.success) {
      await sleep(120);
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const { email, password, totp } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user) {
      await sleep(120);
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const pairKey = ipHash
      ? `login:pair:${user.id}:${ipHash}`
      : untrustedClientKey(req, `login:pair:${user.id}`, windowMs);
    const pairLimited = rateLimit(pairKey, 100, windowMs);
    if (!pairLimited.ok) return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 429, headers: { "Retry-After": String(pairLimited.retryAfter) } });
    const userLimited = rateLimit(`login:user:${user.id}`, 50, 15 * 60 * 1000);
    if (!userLimited.ok) return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 429, headers: { "Retry-After": String(userLimited.retryAfter) } });
    const dbLimited = await dbRateLimit(`user:${user.id}`, 20, 15 * 60 * 1000, false);
    if (!dbLimited.ok) {
      return Response.json({ error: GENERIC_LIMIT_ERROR }, { status: 429, headers: { "Retry-After": String(dbLimited.retryAfter) } });
    }

    if (!user.isActive || user.passwordHash === null) {
      await sleep(120);
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const passwordOk = await verifyPassword(user.passwordHash, password);
    const totpOk =
      passwordOk && (!user.twoFactorEnabled || Boolean(totp && (await verifyTwoFactor(user, totp))));
    const needsTwoFactor = passwordOk && user.twoFactorEnabled && !totp;
    if (needsTwoFactor) {
      return Response.json({ twoFactorRequired: true }, { status: 200 });
    }

    if (!totpOk) {
      if (passwordOk && user.twoFactorEnabled && totp) {
        const attempts = [{ key: `user:${user.id}`, success: false }];
        if (ipHash) attempts.unshift({ key: `ip:${ipHash}`, success: false });
        await db.insert(loginAttempts).values(attempts);
        await db.insert(auditLogs).values({
          actorId: user.id,
          action: "auth.login_failed",
          entityType: "user",
          entityId: user.id,
          ipHash,
        });
      }
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const successAttempts = [{ key: `user:${user.id}`, success: true }];
    if (ipHash) successAttempts.unshift({ key: `ip:${ipHash}`, success: true });
    await db.insert(loginAttempts).values(successAttempts);

    const session = await createSession(user, req.headers.get("user-agent") ?? undefined, ipHash);
    const env = getEnv();
    await setAuthCookies(
      session.accessToken,
      session.refreshToken,
      env.REFRESH_TOKEN_TTL_DAYS * 86400,
    );

    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.login",
      entityType: "session",
      entityId: session.sessionId,
      ipHash,
    });

    logger.info("login_success", { userId: user.id, role: user.role });

    return Response.json({
      ok: true,
      mustChangePassword: user.mustChangePassword,
      role: user.role,
    });
  } catch (e) {
    logger.error("login_error", { message: e instanceof Error ? e.message : String(e) });
    return Response.json({ error: "Prijava trenutno nije dostupna. Pokušaj kasnije." }, { status: 500 });
  }
}
