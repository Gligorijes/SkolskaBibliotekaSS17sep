/**
 * Kriptografske pomoćne funkcije:
 * - AES-256-GCM šifrovanje na nivou polja (TOTP tajne, refresh tokeni ako se čuvaju)
 * - HMAC hešovanje IP adresa (audit log ne čuva sirovi IP)
 * - generisanje bezbednih tokena
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "./env";

function key(): Buffer {
  return Buffer.from(getEnv().FIELD_ENCRYPTION_KEY, "base64");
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
  return createHmac("sha256", getEnv().IP_HASH_SECRET).update(ip).digest("hex");
}

/** Kriptografski nasumičan token (256 bita) za reset lozinke. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 heš tokena za čuvanje u bazi. */
export function sha256(value: string): string {
  return createHmac("sha256", getEnv().IP_HASH_SECRET).update(value).digest("hex");
}

/** Konstantno-vremensko poređenje (npr. za TOTP/backup kodove). */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
