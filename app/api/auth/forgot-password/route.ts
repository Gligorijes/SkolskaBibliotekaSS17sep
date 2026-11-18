/**
 * POST /api/auth/forgot-password.
 * Uvek vraća istu poruku (bez otkrivanja da li nalog postoji).
 * Token: 256 bita, u bazi se čuva samo heš, važi 1h, jednokratan.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, passwordResetTokens, auditLogs } from "@/db/schema";
import { forgotPasswordSchema } from "@/lib/validation";
import { randomToken, sha256, hashIp } from "@/lib/crypto";
import { sendPasswordReset } from "@/services/mail";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getEnv } from "@/lib/env";

export async function POST(req: Request) {
  const limited = rateLimitResponse(rateLimit("forgot:global", 10, 15 * 60_000));
  if (limited) return limited;

  const GENERIC = "Ako nalog postoji, poslali smo link za promenu lozinke.";
  try {
    const body = await req.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) return Response.json({ message: GENERIC });

    const email = parsed.data.email.trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user && user.isActive) {
      const token = randomToken(32);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await db.insert(passwordResetTokens).values({
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt,
      });
      const link = `${getEnv().APP_URL}/promena-lozinke?token=${encodeURIComponent(token)}`;
      await sendPasswordReset(user.email, link);
      const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
      await db.insert(auditLogs).values({
        actorId: user.id,
        action: "auth.password_reset_requested",
        entityType: "user",
        entityId: user.id,
        ipHash: hashIp(xf),
      });
    }
    return Response.json({ message: GENERIC });
  } catch {
    return Response.json({ message: GENERIC });
  }
}
