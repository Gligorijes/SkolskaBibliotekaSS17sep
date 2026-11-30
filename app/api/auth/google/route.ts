/** GET /api/auth/google – preusmeravanje na Google OAuth uz CSRF state kolačić. */
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { randomToken, hashIp } from "@/lib/crypto";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { cookiesSecure } from "@/lib/cookies";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getAllowedGoogleDomains } from "@/services/settings";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const key = ipHash ? `google:start:${ipHash}` : untrustedClientKey(req, "google:start", 15 * 60_000);
  const limited = rateLimitResponse(rateLimit(key, 10, 15 * 60_000));
  if (limited) return limited;

  const env = getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return Response.json({ error: "Google prijava nije konfigurisana." }, { status: 503 });
  }

  const state = randomToken(32);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", `${env.APP_URL}/api/auth/google/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");

  const domains = await getAllowedGoogleDomains();
  if (domains[0]) url.searchParams.set("hd", domains[0]);

  // Response.redirect() ima nepromenljiva zaglavlja – NextResponse je promenljiv.
  const res = NextResponse.redirect(url.toString(), 302);
  res.cookies.set("sb_oauth_state", state, {
    httpOnly: true,
    secure: cookiesSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
