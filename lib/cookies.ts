/**
 * Cookie konfiguracija za sesije i korisne prefikse (jezik/tema).
 * Tokeni se nikad ne čuvaju u localStorage.
 *
 * `LAN_DEMO=1` je namenjen isključivo lokalnoj prezentaciji preko običnog
 * HTTP-a (npr. telefon na istoj Wi-Fi mreži). U produkciji se ne postavlja:
 * tada važe `Secure` i `__Host-` prefiks.
 */
import { cookies } from "next/headers";

const lanDemo = process.env.LAN_DEMO === "1" || process.env.LAN_DEMO === "true";
/** Secure se izvodi iz poverljivog HTTPS ulaza, ne samo iz NODE_ENV. */
export const cookiesSecure =
  process.env.NODE_ENV === "production" &&
  process.env.APP_URL?.startsWith("https://") === true &&
  !lanDemo;
const secure = cookiesSecure;
// __Host- prefiks zahteva Secure; na lokalnom HTTP-u se koristi običan naziv.
const prefix = secure ? "__Host-" : "";

export const ACCESS_COOKIE = `${prefix}access_token`;
export const REFRESH_COOKIE = `${prefix}refresh_token`;
export const SCRIPT_COOKIE = "sb_script"; // samo prikaz, ne-ovlašćenje
export const THEME_COOKIE = "sb_theme";

const base = {
  httpOnly: true,
  secure,
  sameSite: "lax" as const,
  path: "/",
};

export async function setAuthCookies(accessToken: string, refreshToken: string, maxAge: number) {
  const store = await cookies();
  store.set(ACCESS_COOKIE, accessToken, { ...base, maxAge: 15 * 60 });
  store.set(REFRESH_COOKIE, refreshToken, { ...base, maxAge });
}

export async function clearAuthCookies() {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function getRefreshToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(REFRESH_COOKIE)?.value;
}

export async function getAccessToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(ACCESS_COOKIE)?.value;
}
