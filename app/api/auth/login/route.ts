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
import { clientIp } from "@/lib/client-ip";
import { verifyTwoFactor } from "@/lib/totp";
import { dbRateLimit, rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { sendSecurityAlert } from "@/services/mail";

export const runtime = "nodejs";

/** Konstantna generička poruka za sve neuspešne prijave. */
const GENERIC_ERROR = "Pogrešan email ili lozinka.";
const LOCKED_ERROR = "Nalog je privremeno zaključan. Pokušaj ponovo za 15 minuta.";

export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const ipHash = hashIp(ip);
    // Školska mreža deli jedan NAT/IP – visok prag, a merodavna je DB evidencija
    // neuspešnih pokušaja po korisniku (vidi dbRateLimit ispod).
    const ipLimit = rateLimitResponse(rateLimit(`login:ip:${ipHash}`, 100, 15 * 60 * 1000));
    if (ipLimit) return ipLimit;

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

    // Postojeće (legacy) zaključavanje se poštuje, ali se više ne stvara automatizmom.
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return Response.json({ error: LOCKED_ERROR }, { status: 429 });
    }
    if (!user.isActive) {
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const pairLimit = rateLimitResponse(
      rateLimit(`login:pair:${user.id}:${ipHash}`, 20, 15 * 60 * 1000),
    );
    if (pairLimit) return pairLimit;
    const userLimit = rateLimitResponse(
      rateLimit(`login:user:${user.id}`, 50, 15 * 60 * 1000),
    );
    if (userLimit) return userLimit;
    // DB ograničenje je merodavno na više instanci i posle restarta.
    const dbLimited = await dbRateLimit(`user:${user.id}`, 20, 15 * 60 * 1000, false);
    if (!dbLimited.ok) {
      return Response.json(
        { error: "Previše neuspešnih pokušaja. Sačekaj 15 minuta." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const passwordOk = Boolean(user.passwordHash && (await verifyPassword(user.passwordHash, password)));

    if (!passwordOk) {
      const newCount = user.failedLoginCount + 1;
      await db
        .update(users)
        .set({ failedLoginCount: newCount, updatedAt: new Date() })
        .where(eq(users.id, user.id));
      await db.insert(loginAttempts).values([
        { key: `ip:${ipHash}`, success: false },
        { key: `user:${user.id}`, success: false },
      ]);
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
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    if (user.twoFactorEnabled) {
      if (!totp) {
        return Response.json({ twoFactorRequired: true }, { status: 200 });
      }
      if (!(await verifyTwoFactor(user, totp))) {
        const newCount = user.failedLoginCount + 1;
        await db
          .update(users)
          .set({ failedLoginCount: newCount, updatedAt: new Date() })
          .where(eq(users.id, user.id));
        await db.insert(loginAttempts).values([
          { key: `ip:${ipHash}`, success: false },
          { key: `user:${user.id}`, success: false },
        ]);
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
  } catch {
    logger.error("auth.login_failed_unexpectedly");
    return Response.json({ error: "Prijava trenutno nije dostupna. Pokušaj kasnije." }, { status: 500 });
  }
}
