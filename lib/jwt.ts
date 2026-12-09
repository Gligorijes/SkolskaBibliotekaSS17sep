/**
 * JWT pristupni tokeni (EdDSA / Ed25519).
 * - eksplicitan algoritam, iss/aud/exp provera
 * - kratkotrajni access token (15 min)
 * - kid header za identifikaciju ključa; verifikacija podržava trenutni ključ
 *   i opciono prethodni javni ključ (JWT_PREVIOUS_PUBLIC_KEY) tokom rotacije.
 */
import { SignJWT, jwtVerify, importPKCS8, importSPKI, type JWTPayload } from "jose";
import { getEnv } from "./env";
import type { Role } from "@/db/schema";
import { createHash } from "node:crypto";

export interface AccessTokenPayload extends JWTPayload {
  sub: string;
  role: Role;
  email: string;
  memberNumber: string;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  sessionId: string;
}

export type AccessTokenInput = Pick<
  AccessTokenPayload,
  "sub" | "role" | "email" | "memberNumber" | "mustChangePassword" | "twoFactorEnabled" | "sessionId"
>;

function pemToBase64url(pem: string): string {
  const base64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/, "")
    .replace(/-----END PUBLIC KEY-----/, "")
    .replace(/\s/g, "");
  return Buffer.from(base64, "base64").toString("base64url");
}

function kidFor(pem: string): string {
  // Use SHA-256 of the public key for unique kid (first 24 chars of base64url)
  const hash = createHash("sha256").update(pem).digest();
  return Buffer.from(hash).toString("base64url").slice(0, 24);
}

async function signingKeys() {
  const env = getEnv();
  const privateKey = await importPKCS8(env.JWT_PRIVATE_KEY, "EdDSA");
  return { privateKey, kid: kidFor(env.JWT_PUBLIC_KEY) };
}

async function verificationKeys() {
  const env = getEnv();
  const keys: Array<{ kid: string; key: Awaited<ReturnType<typeof importSPKI>> }> = [];
  const publicKeys = [env.JWT_PUBLIC_KEY, env.JWT_PREVIOUS_PUBLIC_KEY].filter(
    (v): v is string => Boolean(v && v.trim()),
  );
  for (const pem of publicKeys) {
    keys.push({ kid: kidFor(pem), key: await importSPKI(pem, "EdDSA") });
  }
  return keys;
}

export async function signAccessToken(payload: AccessTokenInput): Promise<string> {
  const env = getEnv();
  const { privateKey: key, kid } = await signingKeys();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "EdDSA", typ: "JWT", kid })
    .setSubject(payload.sub)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
    .setJti(crypto.randomUUID())
    .sign(key);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const env = getEnv();
  const keys = await verificationKeys();
  let lastError: unknown;
  for (const { key } of keys) {
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ["EdDSA"],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        clockTolerance: 5,
      });
      return payload as AccessTokenPayload;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Nevažeći token.");
}
