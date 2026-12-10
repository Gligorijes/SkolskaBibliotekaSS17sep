/** POST /api/auth/logout – poništava tekuću sesiju i briše kolačiće. */
import { inArray } from "drizzle-orm";
import { clearAuthCookies, getRefreshToken } from "@/lib/cookies";
import { hashesFor, revokeFamily } from "@/lib/session";
import { db } from "@/db";
import { auditLogs, sessions } from "@/db/schema";
import { clientIpHash } from "@/lib/client-ip";

export async function POST(req: Request) {
  const token = await getRefreshToken(req);
  if (token) {
    const [session] = await db
      .select({ familyId: sessions.familyId, userId: sessions.userId })
      .from(sessions)
      .where(inArray(sessions.tokenHash, hashesFor(token)))
      .limit(1);
    if (session) {
      await revokeFamily(session.familyId);
      await db.insert(auditLogs).values({
        actorId: session.userId,
        action: "auth.logout",
        entityType: "session",
        entityId: session.familyId,
        ipHash: clientIpHash(req),
      });
    }
  }
  await clearAuthCookies(req);
  return Response.json({ ok: true });
}
