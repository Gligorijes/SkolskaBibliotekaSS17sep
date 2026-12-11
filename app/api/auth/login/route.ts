/** POST /api/auth/login – prijava emailom i lozinkom. */
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { loginSchema } from "@/lib/validation";
import { verifyPassword, dummyHash, hashPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { setAuthCookies } from "@/lib/cookies";
import { hashIp, tokenHash } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { dbRateLimit, rateLimit, recordFailedAttempts } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { hasRecentEmail, sendSecurityAlert } from "@/services/mail";
import { readJsonBody } from "@/lib/http";

export const runtime = "nodejs";

const GENERIC_ERROR = "Pogrešan email ili lozinka.";
const GENERIC_LIMIT_ERROR = "Previše pokušaja. Pokušaj ponovo kasnije.";

function tooMany(retryAfter: number) {
  return Response.json(
    { error: GENERIC_LIMIT_ERROR, retryAfter },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export async function POST(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const windowMs = 15 * 60 * 1000;
  const ipKey = ipHash ? `login:ip:${ipHash}` : untrustedClientKey(req, "login", windowMs);
  const ipLimited = rateLimit(ipKey, 100, windowMs);
  if (!ipLimited.ok) return tooMany(ipLimited.retryAfter);

  try {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = loginSchema.safeParse(body.data);
    if (!parsed.success) {
      // Isti oblik odgovora, bez otkrivanja šta nije prošlo.
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const emailKey = tokenHash(normalizedEmail);

    // RANO — pre verifyPassword: limiti, i u memoriji i u bazi, da napadač ne
    // može beskonačno da gađa lozinke za poznat email i da dummyHash() ne troši
    // CPU bez limita. Limit PO EMAILU broji SAMO neuspešne pokušaje (inače bi
    // bilo ko sa mreže sa 100 zahteva zaključao nalog bibliotekara): u memoriji
    // samo "peek" (consume=false), pravi brojač neuspeha je u bazi (20/15 min).
    const emailLimited = rateLimit(`login:email:${emailKey}`, 20, windowMs, false);
    if (!emailLimited.ok) return tooMany(emailLimited.retryAfter);

    const pairKey = ipHash
      ? `login:pair:${emailKey}:${ipHash}`
      : untrustedClientKey(req, `login:pair:${emailKey}`, windowMs);
    const pairLimited = rateLimit(pairKey, 10, windowMs);
    if (!pairLimited.ok) return tooMany(pairLimited.retryAfter);

    // DB provera bez upisa (recordAttempt=false): success:false redove već upisuje
    // blok za neuspešnu prijavu ispod (kroz recordFailedAttempts, atomically).
    const dbEmailLimited = await dbRateLimit(`login:email:${emailKey}`, 20, windowMs, false, false);
    if (!dbEmailLimited.ok) return tooMany(dbEmailLimited.retryAfter);
    const dbPairLimited = ipHash
      ? await dbRateLimit(`login:pair:${emailKey}:${ipHash}`, 10, windowMs, false, false)
      : { ok: true, retryAfter: 0 };
    if (!dbPairLimited.ok) return tooMany(dbPairLimited.retryAfter);

    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    // Uvek jedan argon2 verify (dummy hash kad nalog ne postoji) da se ne otkriva
    // postojanje. needsRehash se pamti za slučaj uspešne prijave (rehash ispod).
    const hash = user?.passwordHash ?? (await dummyHash());
    const { verified: passwordOk, needsRehash } = await verifyPassword(hash, password);
    const ok = Boolean(user && user.isActive && user.passwordHash && passwordOk);

    // Ključevi za beleženje neuspeha (isti za postojeći i nepostojeći nalog).
    const attemptKeys = [
      ...(ipHash ? [`login:ip:${ipHash}`] : []),
      ...(ipHash ? [`login:pair:${emailKey}:${ipHash}`] : []),
      `login:email:${emailKey}`,
    ];

    if (!ok) {
      if (user) {
        const [counter] = await db.transaction(async (tx) => {
          const [row] = await tx
            .update(users)
            .set({ failedLoginCount: sql`${users.failedLoginCount} + 1`, updatedAt: new Date() })
            .where(eq(users.id, user.id))
            .returning({ n: users.failedLoginCount });
          await tx.insert(auditLogs).values({
            actorId: user.id,
            action: "auth.login_failed",
            entityType: "user",
            entityId: user.id,
            ipHash,
            newValue: { failedLoginCount: row?.n ?? null },
          });
          return [row];
        });
        // Neuspeh beležimo atomically (advisory lock) — vidi recordFailedAttempts.
        await recordFailedAttempts(attemptKeys);
        const n = counter?.n ?? 0;
        if (n > 0 && n % 5 === 0) {
          const since = new Date(Date.now() - 60 * 60 * 1000);
          const recent = await hasRecentEmail(user.email, "security_alert", since).catch(() => true);
          if (!recent) {
            await sendSecurityAlert(user.email, `Više neuspešnih pokušaja prijave (${n}).`).catch(() => undefined);
          }
        }
      } else {
        // Beleži i za nepostojeći email (isti ključ po emailu) da limit važi podjednako.
        await recordFailedAttempts(attemptKeys);
      }
      return Response.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const session = await db.transaction(async (tx) => {
      const s = await createSession(user!, req.headers.get("user-agent") ?? undefined, ipHash, tx);
      await tx
        .update(users)
        .set({ failedLoginCount: 0, lastLoginAt: new Date(), updatedAt: new Date() })
        .where(eq(users.id, user!.id));
      await tx.insert(auditLogs).values({
        actorId: user!.id,
        action: "auth.login",
        entityType: "session",
        entityId: s.sessionId,
        ipHash,
      });
      // Rehash ako su argon2 parametri promenjeni — BEZ ponovne verifikacije:
      // needsRehash je već dobijen iz JEDINE verifyPassword poziva iznad (L75).
      if (needsRehash) {
        const newHash = await hashPassword(password);
        await tx
          .update(users)
          .set({ passwordHash: newHash, updatedAt: new Date() })
          .where(eq(users.id, user!.id));
      }
      return s;
    });

    const env = getEnv();
    await setAuthCookies(
      session.accessToken,
      session.refreshToken,
      env.REFRESH_TOKEN_TTL_DAYS * 86400,
      req,
    );

    logger.info("login_success", { userId: user!.id, role: user!.role });

    return Response.json({
      ok: true,
      mustChangePassword: user!.mustChangePassword,
      role: user!.role,
    });
  } catch (e) {
    logger.error("auth.login_failed", { message: e instanceof Error ? e.message : "unknown" });
    return Response.json({ error: "Prijava trenutno nije dostupna. Pokušaj kasnije." }, { status: 500 });
  }
}
