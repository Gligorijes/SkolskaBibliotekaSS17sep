/** POST /api/auth/sessions/logout-all – odjava sa svih uređaja. */
import { clearAuthCookies } from "@/lib/cookies";
import { requireAuth } from "@/lib/auth";
import { revokeAllUserSessions } from "@/lib/session";
import { apiError } from "@/lib/api";
import { auditLogs } from "@/db/schema";
import { db } from "@/db";
import { clientIpHash } from "@/lib/client-ip";

export async function POST(req: Request) {
  try {
    const user = await requireAuth({
      allowWhenLocked: true,
      allowWithoutPasswordChange: true,
      allowWithoutTwoFactor: true,
    });
    await revokeAllUserSessions(user.id);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.logout_all",
      entityType: "user",
      entityId: user.id,
      ipHash: clientIpHash(req),
    });
    await clearAuthCookies(req);
    // POST-Redirect-GET: preusmeri nazad na profil da browser ne bi prikazivao JSON i tražio favicon.ico
    return Response.redirect(new URL("/profil", req.url), 303);
  } catch (error) {
    return apiError(error);
  }
}
