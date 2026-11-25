/** POST /api/auth/refresh – rotacija refresh tokena. */
import { clearAuthCookies, getRefreshToken, setAuthCookies } from "@/lib/cookies";
import { rotateSessionByToken, SessionReuseError } from "@/lib/session";
import { getEnv } from "@/lib/env";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const xf = clientIp(req);
  const limited = rateLimitResponse(rateLimit(`refresh:ip:${hashIp(xf)}`, 60, 60_000));
  if (limited) return limited;

  const token = await getRefreshToken();
  if (!token) return Response.json({ error: "Nema aktivne sesije." }, { status: 401 });

  try {
    const pair = await rotateSessionByToken(token);
    const env = getEnv();
    await setAuthCookies(pair.accessToken, pair.refreshToken, env.REFRESH_TOKEN_TTL_DAYS * 86400);
    return Response.json({ ok: true });
  } catch (error) {
    // Samo dokazana ponovna upotreba briše kolačiće; privremena greška ne
    // sme da odjavi korisnika (npr. trka između dva taba).
    if (error instanceof SessionReuseError) {
      await clearAuthCookies();
      return Response.json({ error: error.message }, { status: 401 });
    }
    return Response.json(
      { error: "Sesiju nije moguće osvežiti. Prijavi se ponovo." },
      { status: 401 },
    );
  }
}
