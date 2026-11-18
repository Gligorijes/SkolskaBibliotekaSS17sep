/** GET /api/auth/google – preusmeravanje na Google OAuth uz CSRF state kolačić. */
import { getEnv } from "@/lib/env";
import { randomToken } from "@/lib/crypto";

export const runtime = "nodejs";

export async function GET() {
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
  url.searchParams.set("hd", "ss17sep.edu.rs"); // hint, ali se domen proverava i na serveru

  const res = Response.redirect(url.toString(), 302);
  const secure = env.NODE_ENV === "production" ? "Secure; " : "";
  res.headers.set(
    "Set-Cookie",
    `sb_oauth_state=${state}; HttpOnly; ${secure}SameSite=Lax; Path=/; Max-Age=600`,
  );
  return res;
}
