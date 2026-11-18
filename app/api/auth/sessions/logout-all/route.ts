/** POST /api/auth/sessions/logout-all – odjava sa svih uređaja. */
import { clearAuthCookies } from "@/lib/cookies";
import { requireAuth } from "@/lib/auth";
import { revokeAllUserSessions } from "@/lib/session";
import { auditLogs } from "@/db/schema";
import { db } from "@/db";

export async function POST() {
  try {
    const user = await requireAuth();
    await revokeAllUserSessions(user.id);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.logout_all",
      entityType: "user",
      entityId: user.id,
    });
    await clearAuthCookies();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 401 });
  }
}
