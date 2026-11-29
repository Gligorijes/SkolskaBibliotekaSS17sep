/**
 * Određivanje da li je dolazni zahtev stigao preko HTTPS-a.
 * Čista funkcija – može se unit-testirati bez Next.js proxy-ja.
 *
 * `X-Forwarded-Proto` se koristi SAMO kad je TRUST_PROXY=1, jer je inače
 * korisnički kontrolisan. APP_URL je autoritativan kada je eksplicitno
 * podešen; lokalna LAN demo ostaje HTTP.
 */
import { getEnv, type Env } from "./env";

type SecurityEnv = Pick<Env, "APP_URL" | "TRUST_PROXY">;

export function requestIsSecure(req: Request, env: SecurityEnv = getEnv()): boolean {
  const configured = env.APP_URL?.toLowerCase() ?? "";
  if (configured.startsWith("https://")) return true;
  if (configured.startsWith("http://")) return false;

  if (env.TRUST_PROXY) {
    const proto = req.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    return proto === "https";
  }

  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}
