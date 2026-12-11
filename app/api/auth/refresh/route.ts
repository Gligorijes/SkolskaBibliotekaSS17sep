/** POST /api/auth/refresh – rotacija refresh tokena. */
import { inArray } from "drizzle-orm";
import { clearAuthCookies, getRefreshToken, setAuthCookies } from "@/lib/cookies";
import { rotateSessionByToken, SessionReuseError, hashesFor } from "@/lib/session";
import { getEnv } from "@/lib/env";
import { hashIp } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { db } from "@/db";
import { auditLogs, sessions } from "@/db/schema";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const key = ipHash ? `refresh:ip:${ipHash}` : untrustedClientKey(req, "refresh", 60_000);
  const limited = rateLimitResponse(rateLimit(key, 60, 60_000));
  if (limited) return limited;

  const token = await getRefreshToken(req);
  if (!token) return Response.json({ error: "Nema aktivne sesije." }, { status: 401 });

  try {
    const pair = await rotateSessionByToken(token);
    if (pair === null) {
      // Grace period (30 s): paralelni refresh iz drugog taba — već je rotirano,
      // samo potvrdi 200 BEZ novih kolačića (drugi tab ih već ima).
      return Response.json({ ok: true, grace: true });
    }
    const env = getEnv();
    await setAuthCookies(pair.accessToken, pair.refreshToken, env.REFRESH_TOKEN_TTL_DAYS * 86400, req);
    return Response.json({ ok: true });
  } catch (error) {
    // Samo dokazana ponovna upotreba briše kolačiće; privremena greška ne
    // sme da odjavi korisnika (npr. trka između dva taba).
    if (error instanceof SessionReuseError) {
      const [session] = await db
        .select({ userId: sessions.userId })
        .from(sessions)
        .where(inArray(sessions.tokenHash, hashesFor(token)))
        .limit(1);
      if (session) {
        await db.insert(auditLogs).values({
          actorId: session.userId,
          action: "auth.refresh_reuse_detected",
          entityType: "session",
          entityId: session.userId,
          ipHash,
        });
      }
      await clearAuthCookies(req);
      return Response.json({ error: error.message }, { status: 401 });
    }
    return Response.json(
      { error: "Sesiju nije moguće osvežiti. Prijavi se ponovo." },
      { status: 401 },
    );
  }
}
