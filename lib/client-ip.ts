/**
 * Klijentska IP adresa za rate limiting i audit.
 *
 * X-Forwarded-For je korisnički kontrolisan zaglavlje. Koristi se SAMO kada je
 * TRUST_PROXY=1 (iza reverse proxy-ja koji ga prepisuje). Inače se ne koristi
 * kao identitet; caller-i treba da koriste route/user/email ključeve.
 */
import { getEnv } from "./env";
import { hashIp } from "./crypto";

/** Sirovi XFF, samo za internu upotrebu (nikad kao poverljiv identitet). */
export function rawForwardedFor(req: Request): string | undefined {
  const value = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return value && value.length <= 64 ? value : undefined;
}

/** Trusted client IP only when TRUST_PROXY=1. */
export function trustedClientIp(req: Request): string | null {
  if (getEnv().TRUST_PROXY) return rawForwardedFor(req) ?? "unknown";
  return null;
}

/** Backward-compatible: returns "untrusted" when proxy is not trusted. */
export function clientIp(req: Request): string {
  return trustedClientIp(req) ?? "untrusted";
}

/**
 * Stable fallback key for unauthenticated limits when proxy is not trusted.
 * Uses a more detailed fingerprint: UA, accept, encoding, language + route + coarse time bucket.
 * This better differentiates clients behind the same NAT (school network).
 */
export function untrustedClientKey(req: Request, route: string, windowMs: number): string {
  const ua = req.headers.get("user-agent")?.slice(0, 200) ?? "unknown-ua";
  const accept = req.headers.get("accept")?.slice(0, 100) ?? "";
  const encoding = req.headers.get("accept-encoding")?.slice(0, 50) ?? "";
  const lang = req.headers.get("accept-language")?.slice(0, 80) ?? "";
  const coarse = Math.floor(Date.now() / windowMs);
  const digest = hashIp(`${route}|${coarse}|${ua}|${accept}|${encoding}|${lang}`) ?? "unknown";
  return `untrusted:${route}:${digest}`;
}

/** IP se u audit logu čuva samo kao heš; ne poverujemo neproverenom XFF-u. */
export function clientIpHash(
  req: Request,
  hashFn: (value: string | null | undefined) => string | null = hashIp,
) {
  return hashFn(trustedClientIp(req));
}
