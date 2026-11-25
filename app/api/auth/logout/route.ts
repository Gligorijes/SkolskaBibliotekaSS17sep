/** POST /api/auth/logout – poništava tekuću sesiju i briše kolačiće. */
import { inArray } from "drizzle-orm";
import { clearAuthCookies, getRefreshToken } from "@/lib/cookies";
import { hashesFor, revokeFamily } from "@/lib/session";
import { db } from "@/db";
import { sessions } from "@/db/schema";

export async function POST() {
  const token = await getRefreshToken();
  if (token) {
    const [session] = await db
      .select()
      .from(sessions)
      .where(inArray(sessions.tokenHash, hashesFor(token)))
      .limit(1);
    if (session) await revokeFamily(session.familyId);
  }
  await clearAuthCookies();
  return Response.json({ ok: true });
}
