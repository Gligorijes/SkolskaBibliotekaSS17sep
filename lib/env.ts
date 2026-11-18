/**
 * Centralizovana validacija okruženja (Zod).
 * Sve tajne dolaze iz .env / secret manager-a, nikad iz koda.
 */
import { z } from "zod";

const bool = z.enum(["true", "false"]).transform((v) => v === "true").default(false);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_MIGRATIONS: z.string().min(1).optional(),
  DB_SSL: bool,

  // JWT: asimetrinski EdDSA ključevi, eksplicitni issuer/audience.
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_PUBLIC_KEY: z.string().min(1),
  JWT_ISSUER: z.string().default("skolska-biblioteka-ss17sep"),
  JWT_AUDIENCE: z.string().default("sb-app"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(900), // 15 min
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  // Šifrovanje osetljivih polja i hešovanje IP adresa
  FIELD_ENCRYPTION_KEY: z.string().min(32), // 32 bajta, base64
  IP_HASH_SECRET: z.string().min(16),

  // SMTP
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: z.string().default("Srednja škola 17. septembar <skolalajkovac@gmail.com>"),

  // Google Sign-In
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  APP_URL: z.string().url().default("http://localhost:3000"),

  // Zaštita cron endpointa (Bearer token)
  CRON_SECRET: z.string().default(""),

  // Opciono: Cloudflare Turnstile nakon više neuspešnih prijava
  TURNSTILE_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Ne štampamo vrednosti, samo imena polja.
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Neispravna ili nedostajuća okruženjska promenljiva: ${fields}`);
  }
  cached = parsed.data;
  return cached;
}
