/**
 * POST /api/auth/forgot-password.
 * Uvek vraća istu poruku (bez otkrivanja da li nalog postoji).
 */
import { and, eq, isNull } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { users, passwordResetTokens, auditLogs } from "@/db/schema";
import { forgotPasswordSchema } from "@/lib/validation";
import { randomToken, tokenHash, hashIp } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { sendPasswordReset } from "@/services/mail";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";
import { readJsonBody } from "@/lib/http";
import { logger } from "@/lib/logger";

const GENERIC = "Ako nalog postoji, poslali smo link za promenu lozinke.";

async function handleForgot(email: string, ipHash: string | null) {
  const [user] = await db
    .select({ id: users.id, email: users.email, isActive: users.isActive })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!user || !user.isActive) return;

  const emailLimit = rateLimit(`forgot:email:${tokenHash(email)}`, 3, 60 * 60_000);
  if (!emailLimit.ok) return;

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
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
}

export async function POST(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const ipKey = ipHash ? `forgot:ip:${ipHash}` : untrustedClientKey(req, "forgot", 15 * 60_000);
  const ipLimit = rateLimitResponse(rateLimit(ipKey, 5, 15 * 60_000));
  if (ipLimit) return ipLimit;

  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const parsed = forgotPasswordSchema.safeParse(body.data);

  // Uvek pokreni obradu u pozadini (after) da vreme odgovora ne zavisi od
  // postojanja naloga. Za nepostojeće naloge handleForgot samo umeće da ne
  // pronađe korisnika i tiho se završi.
  if (parsed.success) {
    const email = parsed.data.email.trim().toLowerCase();
    after(async () => {
      try {
        await handleForgot(email, ipHash);
      } catch (e) {
        logger.error("auth.forgot_failed", { message: e instanceof Error ? e.message : String(e) });
      }
    });
  }
  return Response.json({ message: GENERIC });
}
