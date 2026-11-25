/**
 * Klijentska IP adresa za rate limiting i audit.
 *
 * X-Forwarded-For je korisnički kontrolisan zaglavlje. Koristi se SAMO kada je
 * TRUST_PROXY=1 (iza reverse proxy-ja koji ga prepisuje). Inače se koristi
 * stabilna oznaka "untrusted", a pravi ključevi limita su po korisniku/emailu.
 */
import { getEnv } from "./env";

/** Sirovi XFF, samo za internu upotrebu (nikad kao poverljiv identitet). */
export function rawForwardedFor(req: Request): string | undefined {
  const value = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return value && value.length <= 64 ? value : undefined;
}

export function clientIp(req: Request): string {
  if (getEnv().TRUST_PROXY) return rawForwardedFor(req) ?? "untrusted";
  return "untrusted";
}

/** IP se u audit logu čuva samo kao heš; ne poverujemo neproverenom XFF-u. */
export function clientIpHash(req: Request, hashIp: (value: string | null | undefined) => string | null) {
  return hashIp(clientIp(req));
}
