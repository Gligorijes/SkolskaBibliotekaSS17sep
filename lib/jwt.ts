/**
 * JWT pristupni tokeni (EdDSA / Ed25519).
 * - eksplicitan algoritam, iss/aud/exp provera
 * - kratkotrajni access token (15 min)
 * - podrška za rotaciju ključeva preko `kid` (vidi README)
 */
import { SignJWT, jwtVerify, importPKCS8, importSPKI, type JWTPayload, type KeyLike } from "jose";
import { getEnv } from "./env";
import type { Role } from "@/db/schema";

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

let privateKey: KeyLike | null = null;
let publicKey: KeyLike | null = null;

async function keys() {
  const env = getEnv();
  // bez keširanja za testove sa različitim ključevima
  const priv = await importPKCS8(env.JWT_PRIVATE_KEY, "EdDSA");
  const pub = await importSPKI(env.JWT_PUBLIC_KEY, "EdDSA");
  privateKey = priv;
  publicKey = pub;
  return { privateKey: priv, publicKey: pub };
}

function pemToBase64url(pem: string): string {
  const base64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/, "")
    .replace(/-----END PUBLIC KEY-----/, "")
    .replace(/\s/g, "");
  return Buffer.from(base64, "base64").toString("base64url");
}

export async function signAccessToken(payload: AccessTokenInput): Promise<string> {
  const env = getEnv();
  const { privateKey: key } = await keys();
  const kid = pemToBase64url(env.JWT_PUBLIC_KEY).slice(0, 16);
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
  const { publicKey: key } = await keys();
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["EdDSA"],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    clockTolerance: 5,
  });
  return payload as AccessTokenPayload;
}
