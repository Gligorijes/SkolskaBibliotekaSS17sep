/** POST /api/auth/reset-password – jednokratna promena lozinke putem tokena. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, passwordResetTokens, auditLogs } from "@/db/schema";
import { resetPasswordSchema } from "@/lib/validation";
import { sha256 } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { revokeAllUserSessions } from "@/lib/session";
import { hashIp } from "@/lib/crypto";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const limited = rateLimitResponse(rateLimit("reset:global", 10, 15 * 60_000));
  if (limited) return limited;

  try {
    const body = await req.json();
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke." }, { status: 400 });
    }
    const tokenHash = sha256(parsed.data.token);
    const [row] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1);

    if (!row || row.usedAt || row.expiresAt < new Date()) {
      return Response.json({ error: "Link je istekao ili je već korišćen. Zatraži novi." }, { status: 400 });
    }

    const newHash = await hashPassword(parsed.data.password);
    await db.update(users).set({ passwordHash: newHash, mustChangePassword: false }).where(eq(users.id, row.userId));
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, row.id));
    // Posle reset lozinke poništavaju se sve sesije.
    await revokeAllUserSessions(row.userId);

    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await db.insert(auditLogs).values({
      actorId: row.userId,
      action: "auth.password_reset_completed",
      entityType: "user",
      entityId: row.userId,
      ipHash: hashIp(xf),
    });

    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Došlo je do greške. Pokušaj ponovo." }, { status: 500 });
  }
}
