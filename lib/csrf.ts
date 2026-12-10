/**
 * CSRF zaštita za mutirajuće zahteve (POST/PUT/PATCH/DELETE).
 *
 * Koristi Origin/Referer umesto cookie tokena: pretraživači uvek šalju Origin
 * na cross-site POST-ovima, pa ako Origin ne odgovara hostu sa kojim je klijent
 * stvarno povezan (ili APP_URL), zahtev je lažiran (CSRF) i odbija se.
 */
import { getEnv } from "./env";

/**
 * Vraća true ako Origin (ili Referer, ako Origin manjka) odgovara:
 * - host zaglavlju zahteva (tačno ono na šta je klijent povezan, i iza proxy-ja), ili
 * - podešenom APP_URL (produkcioni domen).
 * Zahtev bez Origin i Referer-a se odbija — to nije legitimni browser zahtev.
 */
export function validateOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  if (!origin && !referer) return false;

  let check: URL;
  try {
    check = new URL(origin || (referer as string));
  } catch {
    return false;
  }

  const host = req.headers.get("host");
  if (host && check.host === host) return true;

  try {
    return check.origin === new URL(getEnv().APP_URL).origin;
  } catch {
    return false;
  }
}
