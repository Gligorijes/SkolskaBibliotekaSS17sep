/**
 * Kriptografske pomoćne funkcije:
 * - AES-256-GCM šifrovanje na nivou polja (TOTP tajne)
 * - HMAC hešovanje IP adresa (audit log ne čuva sirovi IP)
 * - generisanje bezbednih tokena i njihovo hešovanje za bazu
 *
 * Jedan tajni ključ iz okruženja se koristi samo kao koren. Za svaku namenu
 * izvodi se poseban potključ (domain separation), pa heš IP-a, heš tokena i
 * potpis step-up kolačića ne dele isti HMAC ključ.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";

function key(): Buffer {
  return Buffer.from(getEnv().FIELD_ENCRYPTION_KEY, "base64");
}

/** Izvodi namenski potključ iz korenske tajne (bez novih env promenljivih). */
export function derivedKey(purpose: "ip" | "token" | "stepup" | "csrf"): Buffer {
  return createHmac("sha256", getEnv().IP_HASH_SECRET)
    .update(`skolska-biblioteka/${purpose}/v1`)
    .digest();
}

/** Šifruje string. Format: base64(iv):base64(authTag):base64(ciphertext) */
export function encryptField(plain: string): string {
  const iv = randomBytes(12); // GCM preporučeni IV
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/** Dešifruje string koji je kreirala `encryptField`. */
export function decryptField(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(":");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Neispravan šifrovani payload.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** Jednosmerni HMAC heš IP adrese – ne može se rekonstruisati, ali se mogu porediti. */
export function hashIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  return createHmac("sha256", derivedKey("ip")).update(ip).digest("hex");
}

/** Kriptografski nasumičan token (256 bita) za reset lozinke i pozivnice. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Heš tokena koji se čuva u bazi (namenski ključ, različit od IP heša). */
export function tokenHash(value: string): string {
  return createHmac("sha256", derivedKey("token")).update(value).digest("hex");
}

/**
 * Stari heš tokena. Koristi se SAMO za čitanje tokena izdatih pre uvođenja
 * domenski razdvojenih ključeva, da se aktivne sesije ne bi prekidale.
 */
export function legacyTokenHash(value: string): string {
  return createHmac("sha256", getEnv().IP_HASH_SECRET).update(value).digest("hex");
}

/** Kompatibilni alias za stari heš (ne koristiti za nove zapise). */
export const sha256 = legacyTokenHash;

/** Konstantno-vremensko poređenje (npr. za OAuth state i potpise). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** Generiše CSRF token (base64url) i njegove validnosti. */
export function generateCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Proverava CSRF token sa konstantnim vremenom. */
export function validateCsrfToken(token: string | null, expected: string | null): boolean {
  if (!token || !expected) return false;
  return safeEqual(token, expected);
}

/** Ime kolačića za CSRF token. */
export const CSRF_COOKIE = "csrf_token";

/** Postavlja CSRF token u kolačić (Secure u produkciji, SameSite=Strict). */
export async function setCsrfCookie(token: string, secure: boolean) {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.set(CSRF_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60, // 1 hour
  });
}

/** Uklanja CSRF kolačić. */
export async function clearCsrfCookie() {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  store.delete(CSRF_COOKIE);
}

/** Validira CSRF token iz request tela ili zaglavlja. */
export async function validateCsrfRequest(req: Request): Promise<boolean> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const cookieToken = store.get(CSRF_COOKIE)?.value ?? null;
  
  // Check header first (for AJAX), then form body
  const headerToken = req.headers.get("x-csrf-token");
  let bodyToken: string | null = null;
  if (req.method !== "GET") {
    try {
      const formData = await req.clone().formData();
      const token = formData.get("csrf_token");
      bodyToken = typeof token === "string" ? token : null;
    } catch {
      bodyToken = null;
    }
  }
  
  const providedToken = headerToken ?? bodyToken;
  return validateCsrfToken(providedToken, cookieToken);
}
