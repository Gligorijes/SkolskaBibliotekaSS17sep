/** GET /api/auth/google/callback – provera ID tokena, domena i postojećeg naloga. */
import { eq } from "drizzle-orm";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { createSession } from "@/lib/session";
import { getAllowedGoogleDomains } from "@/services/settings";
import { hashIp, safeEqual } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function errorRedirect(envUrl: string, reason: string): Response {
  const res = Response.redirect(new URL(`/prijava?error=${reason}`, envUrl), 302);
  res.headers.set("Set-Cookie", "sb_oauth_state=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  return res;
}

export async function GET(req: Request) {
  const env = getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return errorRedirect(env.APP_URL, "google_nedostupno");
  }
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const store = await cookies();
  const savedState = store.get("sb_oauth_state")?.value;

  // CSRF zaštita: state mora da se poklapa.
  if (!code || !state || !savedState || !safeEqual(state, savedState)) {
    return errorRedirect(env.APP_URL, "google_state");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${env.APP_URL}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });
    if (!tokenRes.ok) return errorRedirect(env.APP_URL, "google_token");
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) return errorRedirect(env.APP_URL, "google_token");

    const { payload } = await jwtVerify(tokens.id_token, JWKS, {
      issuer: "https://accounts.google.com",
      audience: env.GOOGLE_CLIENT_ID,
    });
    const email = String(payload.email ?? "").toLowerCase();
    const verified = payload.email_verified === true;
    const subject = String(payload.sub ?? "");
    const domain = email.split("@")[1] ?? "";
    const allowed = await getAllowedGoogleDomains();

    if (!verified || !email || !subject || !allowed.some((d) => d.toLowerCase() === domain)) {
      return errorRedirect(env.APP_URL, "google_domen");
    }

    // Namerno: nema automatskog kreiranja naloga.
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.isActive) return errorRedirect(env.APP_URL, "google_nalog");
    if (user.googleSubject && user.googleSubject !== subject) {
      return errorRedirect(env.APP_URL, "google_nalog");
    }
    if (!user.googleSubject) {
      await db.update(users).set({ googleSubject: subject, updatedAt: new Date() }).where(eq(users.id, user.id));
    }

    const xf = req.headers.get("x-forwarded-for");
    const ipHash = hashIp(xf?.split(",")[0]?.trim() ?? null);
    const session = await createSession(user, "Google prijava", ipHash);
    await db
      .update(users)
      .set({ lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "auth.google_login",
      entityType: "user",
      entityId: user.id,
      ipHash,
    });

    const res = Response.redirect(new URL("/", env.APP_URL), 302);
    const secure = env.NODE_ENV === "production" && process.env.LAN_DEMO !== "1" ? "Secure; " : "";
    res.headers.set("Set-Cookie", [
      `sb_oauth_state=; HttpOnly; ${secure}SameSite=Lax; Path=/; Max-Age=0`,
      `${secure ? "__Host-" : ""}access_token=${session.accessToken}; HttpOnly; ${secure}SameSite=Lax; Path=/; Max-Age=900`,
      `${secure ? "__Host-" : ""}refresh_token=${session.refreshToken}; HttpOnly; ${secure}SameSite=Lax; Path=/; Max-Age=${env.REFRESH_TOKEN_TTL_DAYS * 86400}`,
    ].join(", "));
    return res;
  } catch {
    return errorRedirect(env.APP_URL, "google_greska");
  }
}
