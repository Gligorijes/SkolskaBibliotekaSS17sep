/**
 * POST /api/auth/login – prijava emailom i lozinkom.
 * - generičke poruke (ne otkriva da li nalog postoji)
 * - rate limit po IP i po nalogu, progresivno zaključavanje
 * - obavezna 2FA za uloge koje je imaju uključenu
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, loginAttempts, auditLogs } from "@/db/schema";
import { loginSchema } from "@/lib/validation";
import { verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { setAuthCookies } from "@/lib/cookies";
import { hashIp } from "@/lib/crypto";
import { verifyTwoFactor } from "@/lib/totp";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { sendSecurityAlert } from "@/services/mail";

export const runtime = "nodejs";

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  return xf?.split(",")[0]?.trim() ?? "unknown";
}

/** Konstantna generička poruka za sve neuspešne prijave. */
const GENERIC_ERROR = "Pogrečan email ili lozinka.";
const LOCKED_ERROR = "Nalog je privremeno zaključan. Pokušaj ponovo za 15 minuta.";

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const ipHash = hashIp(ip);
    const ipLimit = rateLimit(`login:ip:${ipHash}`, 20, 15 * 60 * 1000);
    const blocked = rateLimitResponse(ipLimit);
    if (blocked) return blocked;

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    // Čak i neispravan ulaz tretiramo kao neuspešnu prijavu (bez curenja informacija).
    if (!parsed.success) {
      await db.insert(loginAttempts).values({ key: `ip:${ipHash}`, success: false });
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
      await new Promise((r) => setTimeout(r, 120));
      await db.insert(loginAttempts).values({ key: `ip:${ipHash}`, success: false });
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    // Zaključavanje naloga nakon 5 neuspeha (progresivno).
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return Response.json({ error: LOCKED_ERROR }, { status: 429 });
    }

    if (!user.isActive) {
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
      const newCount = user.failedLoginCount + 1;
      const lockedUntil = newCount >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await db
        .update(users)
        .set({
          failedLoginCount: lockedUntil ? 0 : newCount,
          lockedUntil,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
      await db.insert(loginAttempts).values([
        { key: `ip:${ipHash}`, success: false },
        { key: `user:${user.id}`, success: false },
      ]);

      if (lockedUntil) {
        await sendSecurityAlert(normalizedEmail, "zaključavanje naloga");
        await db.insert(auditLogs).values({
          actorId: user.id,
          action: "auth.login_locked",
          entityType: "user",
          entityId: user.id,
          ipHash,
        });
      }
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    // 2FA korak
    if (user.twoFactorEnabled) {
      if (!totp) {
        return Response.json({ twoFactorRequired: true }, { status: 200 });
      }
      if (!(await verifyTwoFactor(user, totp))) {
        await db.insert(loginAttempts).values({ key: `ip:${ipHash}`, success: false });
        return Response.json({ error: "Neispravan kod za dvofaktorsku prijavu." }, { status: 401 });
      }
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
    await db.insert(loginAttempts).values([
      { key: `ip:${ipHash}`, success: true },
      { key: `user:${user.id}`, success: true },
    ]);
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
  } catch (error) {
    console.error("Login error:", error);
    return Response.json({ error: "Prijava trenutno nije dostupna. Pokušaj kasnije." }, { status: 500 });
  }
}
