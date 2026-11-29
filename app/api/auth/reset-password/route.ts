/** POST /api/auth/reset-password – jednokratna promena lozinke putem tokena. */
import { and, eq, inArray, isNull, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, passwordResetTokens, sessions, auditLogs } from "@/db/schema";
import { resetPasswordSchema } from "@/lib/validation";
import { hashIp, legacyTokenHash, tokenHash } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { hashPassword } from "@/lib/password";
import { dbRateLimit, rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/http";

export async function POST(req: Request) {
  const xf = clientIp(req);
  const limited = rateLimitResponse(rateLimit(`reset:ip:${hashIp(xf)}`, 10, 15 * 60_000));
  if (limited) return limited;
  // DB evidencija radi i na više instanci; ključ je heš IP adrese, ne token.
  const dbLimited = await dbRateLimit(`reset:ip:${hashIp(xf)}`, 10, 15 * 60_000);
  if (!dbLimited.ok) {
    return Response.json(
      { error: "Previše pokušaja. Sačekaj malo pa zatraži novi link." },
      { status: 429, headers: { "Retry-After": String(dbLimited.retryAfter) } },
    );
  }

  try {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = resetPasswordSchema.safeParse(body.data);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke." }, { status: 400 });
    }

    const hashes = [...new Set([tokenHash(parsed.data.token), legacyTokenHash(parsed.data.token)])];
    const now = new Date();
    const [existing] = await db
      .select({ id: passwordResetTokens.id })
      .from(passwordResetTokens)
      .where(
        and(
          inArray(passwordResetTokens.tokenHash, hashes),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);
    if (!existing) {
      return Response.json({ error: "Link je istekao ili je već korišćen. Zatraži novi." }, { status: 400 });
    }
    const newHash = await hashPassword(parsed.data.password);

    // Atomarno trošenje tokena: samo jedan istovremeni zahtev može da ga iskoristi.
    const userId = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            inArray(passwordResetTokens.tokenHash, hashes),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, now),
          ),
        )
        .returning({ userId: passwordResetTokens.userId });
      if (!claimed) return null;

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.userId, claimed.userId),
            isNull(passwordResetTokens.usedAt),
          ),
        );
      await tx
        .update(users)
        .set({ passwordHash: newHash, mustChangePassword: false, updatedAt: now })
        .where(eq(users.id, claimed.userId));
      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(eq(sessions.userId, claimed.userId));
      await tx.insert(auditLogs).values({
        actorId: claimed.userId,
        action: "auth.password_reset_completed",
        entityType: "user",
        entityId: claimed.userId,
        ipHash: hashIp(xf),
      });
      return claimed.userId;
    });

    if (!userId) {
      return Response.json({ error: "Link je istekao ili je već korišćen. Zatraži novi." }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Došlo je do greške. Pokušaj ponovo." }, { status: 500 });
  }
}
