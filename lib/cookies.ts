/**
 * Cookie konfiguracija za sesije i korisne prefikse (jezik/tema).
 * Tokeni se nikad ne čuvaju u localStorage.
 *
 * `LAN_DEMO=1` je namenjen isključivo lokalnoj prezentaciji preko običnog
 * HTTP-a (npr. telefon na istoj Wi-Fi mreži). U produkciji se ne postavlja:
 * tada važe `Secure` i `__Host-` prefiks.
 */
import { cookies } from "next/headers";
import { requestIsSecure } from "./request-security";

const lanDemo = process.env.LAN_DEMO === "1" || process.env.LAN_DEMO === "true";

/**
 * Determines if cookies should use Secure flag.
 * Uses centralized requestIsSecure logic which considers:
 * - APP_URL configuration (https:// required in production)
 * - TRUST_PROXY and x-forwarded-proto header
 * - LAN_DEMO override for local HTTP development
 */
export function getCookiesSecure(req?: Request): boolean {
  if (lanDemo) return false;
  if (req) return requestIsSecure(req);
  // Fallback for non-request contexts (e.g., server components at build time)
  return process.env.NODE_ENV === "production" &&
    process.env.APP_URL?.startsWith("https://") === true;
}

/**
 * Gets the cookie prefix based on Secure flag.
 * __Host- prefix requires Secure flag.
 */
export function getCookiePrefix(req?: Request): string {
  return getCookiesSecure(req) ? "__Host-" : "";
}

export function getCookieOptions(req?: Request, maxAge?: number) {
  const secure = getCookiesSecure(req);
  const prefix = getCookiePrefix(req);
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    ...(maxAge ? { maxAge } : {}),
  };
}

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";
export const SCRIPT_COOKIE = "sb_script";
export const THEME_COOKIE = "sb_theme";

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string,
  maxAge: number,
  req?: Request,
) {
  const store = await cookies();
  const options = getCookieOptions(req, maxAge);
  // __Host- prefiks mora ići i na UPIS: čitači (getAccessToken/getRefreshToken) i
  // brisanje već koriste prefiks kad je Secure — bez njega bi na HTTPS upisani
  // „access_token" bio nevidljiv za čitača „__Host-access_token" i prijava ne bi radila.
  const prefix = getCookiePrefix(req);
  store.set(`${prefix}access_token`, accessToken, { ...options, maxAge: 15 * 60 });
  store.set(`${prefix}refresh_token`, refreshToken, { ...options, maxAge });
}

export async function clearAuthCookies(req?: Request) {
  const store = await cookies();
  const prefix = getCookiePrefix(req);
  store.delete(`${prefix}access_token`);
  store.delete(`${prefix}refresh_token`);
}

export async function getRefreshToken(req?: Request): Promise<string | undefined> {
  const store = await cookies();
  const prefix = getCookiePrefix(req);
  return store.get(`${prefix}refresh_token`)?.value;
}

export async function getAccessToken(req?: Request): Promise<string | undefined> {
  const store = await cookies();
  const prefix = getCookiePrefix(req);
  return store.get(`${prefix}access_token`)?.value;
}
