/**
 * POST /api/auth/forgot-password.
 * Uvek vraća istu poruku (bez otkrivanja da li nalog postoji).
 * Token: 256 bita, u bazi se čuva samo heš, važi 1h, jednokratan.
 * Novi zahtev poništava sve prethodne važeće tokene tog korisnika.
 */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { users, passwordResetTokens, auditLogs } from "@/db/schema";
import { forgotPasswordSchema } from "@/lib/validation";
import { randomToken, tokenHash, hashIp } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { sendPasswordReset } from "@/services/mail";
import { dbRateLimit, rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";

export async function POST(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const ipKey = ipHash ? `forgot:ip:${ipHash}` : untrustedClientKey(req, "forgot", 15 * 60_000);
  const ipLimit = rateLimitResponse(rateLimit(ipKey, 5, 15 * 60_000));
  if (ipLimit) return ipLimit;

  const GENERIC = "Ako nalog postoji, poslali smo link za promenu lozinke.";
  try {
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) return Response.json({ message: GENERIC });

    const email = parsed.data.email.trim().toLowerCase();
    const [user] = await db
      .select({ id: users.id, email: users.email, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    // Do not record DB/email rate-limit attempts for unknown emails; that allows
    // targeted DoS against a real address. Keep a generic response in all cases.
    if (!user || !user.isActive) {
      return Response.json({ message: GENERIC });
    }

    const emailLimit = rateLimitResponse(
      rateLimit(`forgot:email:${tokenHash(email)}`, 3, 60 * 60_000),
    );
    if (emailLimit) return Response.json({ message: GENERIC });
    const dbLimited = await dbRateLimit(`forgot:${tokenHash(email)}`, 5, 60 * 60_000);
    if (!dbLimited.ok) return Response.json({ message: GENERIC });

    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await db.transaction(async (tx) => {
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(passwordResetTokens.userId, user.id),
            isNull(passwordResetTokens.usedAt),
          ),
        );
      await tx.insert(passwordResetTokens).values({
        userId: user.id,
        tokenHash: tokenHash(token),
        expiresAt,
      });
    });

    const link = `${getEnv().APP_URL}/promena-lozinke?token=${encodeURIComponent(token)}`;
    await sendPasswordReset(user.email, link);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.password_reset_requested",
      entityType: "user",
      entityId: user.id,
      ipHash,
    });
    return Response.json({ message: GENERIC });
  } catch {
    return Response.json({ message: GENERIC });
  }
}
