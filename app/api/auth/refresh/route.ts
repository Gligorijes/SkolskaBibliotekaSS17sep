/** POST /api/auth/refresh – rotacija refresh tokena. */
import { getRefreshToken, setAuthCookies, clearAuthCookies } from "@/lib/cookies";
import { rotateSessionByToken, SessionReuseError } from "@/lib/session";
import { getEnv } from "@/lib/env";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST() {
  const limited = rateLimitResponse(rateLimit("refresh:global", 120, 60_000));
  if (limited) return limited;

  const token = await getRefreshToken();
  if (!token) return Response.json({ error: "Nema aktivne sesije." }, { status: 401 });

  try {
    const pair = await rotateSessionByToken(token);
    const env = getEnv();
    await setAuthCookies(pair.accessToken, pair.refreshToken, env.REFRESH_TOKEN_TTL_DAYS * 86400);
    return Response.json({ ok: true });
  } catch (error) {
    await clearAuthCookies();
    if (error instanceof SessionReuseError) {
      return Response.json({ error: error.message }, { status: 401 });
    }
    return Response.json({ error: "Sesija je istekla. Prijavi se ponovo." }, { status: 401 });
  }
}
