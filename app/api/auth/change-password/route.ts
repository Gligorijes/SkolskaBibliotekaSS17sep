/** POST /api/auth/change-password – promena lozinke prijavljenog korisnika. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validation";
import { verifyPassword, hashPassword } from "@/lib/password";
import { revokeAllUserSessions } from "@/lib/session";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { verifyTwoFactor } from "@/lib/totp";
import { apiError } from "@/lib/api";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const user = await requireAuth({ allowWhenLocked: true, allowWithoutPasswordChange: true });
    const limited = rateLimitResponse(rateLimit(`password:user:${user.id}`, 5, 15 * 60_000));
    if (limited) return limited;
    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke (minimum 10 znaka, slovo i broj)." }, { status: 400 });
    }
    if (!user.passwordHash || !(await verifyPassword(user.passwordHash, parsed.data.currentPassword))) {
      return Response.json({ error: "Trenutna lozinka nije ispravna." }, { status: 400 });
    }
    if (await verifyPassword(user.passwordHash, parsed.data.newPassword)) {
      return Response.json({ error: "Nova lozinka mora se razlikovati od trenutne." }, { status: 400 });
    }
    // Promena lozinke je osetljiva radnja: uz 2FA je obavezan sveži TOTP/rezervni kod.
    if (user.twoFactorEnabled) {
      if (!parsed.data.totp || !(await verifyTwoFactor(user, parsed.data.totp))) {
        return Response.json(
          { error: "Unesite važeći TOTP kod ili rezervni kod." },
          { status: 401 },
        );
      }
    }

    const hash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({ passwordHash: hash, mustChangePassword: false, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await revokeAllUserSessions(user.id);

    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.password_changed",
      entityType: "user",
      entityId: user.id,
      ipHash: hashIp(xf),
    });

    return Response.json({ ok: true, message: "Lozinka je promenjena. Prijavi se ponovo." });
  } catch (error) {
    return apiError(error);
  }
}
