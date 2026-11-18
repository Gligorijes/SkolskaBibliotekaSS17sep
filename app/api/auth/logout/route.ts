/** POST /api/auth/logout – poništava tekuću sesiju i briše kolačiće. */
import { clearAuthCookies, getRefreshToken } from "@/lib/cookies";
import { revokeFamily } from "@/lib/session";
import { sha256 } from "@/lib/crypto";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST() {
  const token = await getRefreshToken();
  if (token) {
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, sha256(token)))
      .limit(1);
    if (session) await revokeFamily(session.familyId);
  }
  await clearAuthCookies();
  return Response.json({ ok: true });
}
