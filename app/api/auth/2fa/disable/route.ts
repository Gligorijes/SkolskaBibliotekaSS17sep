/** POST /api/auth/2fa/disable – isključivanje 2FA uz obaveznu step-up potvrdu. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, twoFactorBackupCodes, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await requireAuth();
    const blocked = stepUpResponse(await consumeStepUp(user));
    if (blocked) return blocked;

    await db
      .update(users)
      .set({
        twoFactorEnabled: false,
        twoFactorSecret: null,
        lastTotpStep: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    await db.delete(twoFactorBackupCodes).where(eq(twoFactorBackupCodes.userId, user.id));
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "2fa.disabled",
      entityType: "user",
      entityId: user.id,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
