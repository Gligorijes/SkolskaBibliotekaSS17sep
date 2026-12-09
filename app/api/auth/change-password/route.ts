/** POST /api/auth/change-password – promena lozinke prijavljenog korisnika. */
import { eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validation";
import { verifyPassword, hashPassword } from "@/lib/password";
import { revokeAllUserSessions } from "@/lib/session";
import { clientIpHash } from "@/lib/client-ip";
import { apiError } from "@/lib/api";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const user = await requireAuth({
      allowWhenLocked: true,
      allowWithoutPasswordChange: true,
      allowWithoutTwoFactor: true,
    });
    const limited = rateLimitResponse(rateLimit(`password:user:${user.id}`, 5, 15 * 60_000));
    if (limited) return limited;
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = changePasswordSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke (minimum 10 znaka, slovo i broj)." }, { status: 400 });
    }
    if (!user.passwordHash) {
      return Response.json({ error: "Nalog nema postavljenu lozinku." }, { status: 400 });
    }
    const { verified: currentPasswordOk } = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
    if (!currentPasswordOk) {
      return Response.json({ error: "Trenutna lozinka nije ispravna." }, { status: 400 });
    }
    // Check if new password is different from current
    const { verified: newPasswordSame } = await verifyPassword(user.passwordHash, parsed.data.newPassword);
    if (newPasswordSame) {
      return Response.json({ error: "Nova lozinka mora se razlikovati od trenutne." }, { status: 400 });
    }
    // 2FA trenutno isključena: promena lozinke ide samo uz trenutnu lozinku.

    const hash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({ passwordHash: hash, mustChangePassword: false, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await revokeAllUserSessions(user.id);

    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.password_changed",
      entityType: "user",
      entityId: user.id,
      ipHash: clientIpHash(req),
    });

    return Response.json({ ok: true, message: "Lozinka je promenjena. Prijavi se ponovo." });
  } catch (error) {
    return apiError(error);
  }
}
