/** GET /api/auth/google/callback – provera ID tokena, domena i postojećeg naloga. */
import { and, eq, isNull } from "drizzle-orm";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { createSession } from "@/lib/session";
import { ACCESS_COOKIE, REFRESH_COOKIE, cookiesSecure } from "@/lib/cookies";
import { trustedClientIp, untrustedClientKey } from "@/lib/client-ip";
import { getAllowedGoogleDomains } from "@/services/settings";
import { hashIp, safeEqual } from "@/lib/crypto";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function errorRedirect(env: ReturnType<typeof getEnv>, reason: string): NextResponse {
  const res = NextResponse.redirect(new URL(`/prijava?error=${reason}`, env.APP_URL), 302);
  res.cookies.set("sb_oauth_state", "", {
    httpOnly: true,
    secure: cookiesSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: Request) {
  const env = getEnv();
  const ip = trustedClientIp(req);
  const ipHash = hashIp(ip);
  const key = ipHash ? `google:callback:${ipHash}` : untrustedClientKey(req, "google:callback", 15 * 60_000);
  const limited = rateLimitResponse(rateLimit(key, 20, 15 * 60_000));
  if (limited) return limited;

  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return errorRedirect(env, "google_nedostupno");
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const store = await cookies();
  const savedState = store.get("sb_oauth_state")?.value;

  // CSRF zaštita: state mora da se poklapa.
  if (!code || !state || !savedState || !safeEqual(state, savedState)) {
    return errorRedirect(env, "google_state");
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
    if (!tokenRes.ok) return errorRedirect(env, "google_token");
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) return errorRedirect(env, "google_token");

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
      return errorRedirect(env, "google_domen");
    }

    // Namerno: nema automatskog kreiranja naloga.
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.isActive) return errorRedirect(env, "google_nalog");
    if (user.googleSubject && user.googleSubject !== subject) {
      return errorRedirect(env, "google_nalog");
    }
    // Google prijava ne sme da zaobiđe TOTP.
    if (user.twoFactorEnabled) return errorRedirect(env, "google_2fa");

    if (!user.googleSubject) {
      const [bound] = await db
        .update(users)
        .set({ googleSubject: subject, updatedAt: new Date() })
        .where(and(eq(users.id, user.id), isNull(users.googleSubject)))
        .returning({ id: users.id });
      if (!bound) return errorRedirect(env, "google_nalog");
    }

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

    const res = NextResponse.redirect(new URL("/", env.APP_URL), 302);
    const secure = cookiesSecure;
    res.cookies.set("sb_oauth_state", "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 });
    res.cookies.set(ACCESS_COOKIE, session.accessToken, {
      httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 15 * 60,
    });
    res.cookies.set(REFRESH_COOKIE, session.refreshToken, {
      httpOnly: true, secure, sameSite: "lax", path: "/",
      maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400,
    });
    return res;
  } catch {
    return errorRedirect(env, "google_greska");
  }
}
