/**
 * Centralizovana validacija okruženja (Zod).
 * Sve tajne dolaze iz .env / secret manager-a, nikad iz koda.
 */
import { z } from "zod";

// Dokumentacija i skripte koriste LAN_DEMO=1 / TRUST_PROXY=1 / DB_SSL=true,
// pa obe notacije moraju proći validaciju i imati isto značenje.
const bool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1")
  .default(false);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_MIGRATIONS: z.string().min(1).optional(),
  DB_SSL: bool,

  // JWT: asimetrinski EdDSA ključevi, eksplicitni issuer/audience.
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_PUBLIC_KEY: z.string().min(1),
  // Opcioni prethodni javni ključ za rotaciju: stari tokeni ostaju validni dok ne isteknu.
  JWT_PREVIOUS_PUBLIC_KEY: z.string().min(1).optional(),
  JWT_ISSUER: z.string().default("skolska-biblioteka-ss17sep"),
  JWT_AUDIENCE: z.string().default("sb-app"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(900), // 15 min
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  // Šifrovanje osetljivih polja i hešovanje IP adresa
  FIELD_ENCRYPTION_KEY: z.string().min(32), // 32 bajta, base64
  IP_HASH_SECRET: z.string().min(32),

  // SMTP
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: z.string().default("Srednja škola 17. septembar <skolalajkovac@gmail.com>"),
  // Mejl se šalje samo ako je EMAIL_ENABLED=1 (SMTP podešen). Lokalni režim
  // bez SMTP-a (npr. školski računar bez eksterne pošte) onda ne zahteva SMTP_*.
  EMAIL_ENABLED: bool,

  APP_URL: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v : undefined),
    z.string().url().optional(),
  ),

  // Samo za lokalnu LAN demonstraciju preko običnog HTTP-a (localhost/private IP).
  LAN_DEMO: bool,

  // X-Forwarded-For se koristi samo iza pouzdanog reverse proxy-ja koji ga prepisuje.
  TRUST_PROXY: bool,

  // Samo za testove na produkcionom buildu: E2E koristi seedovane naloge bez 2FA.
  // U produkciji ostaje 0 i osoblje mora da uključi 2FA pre rada.
    // Single-machine/lokalni režim (podrazumevano): osoblje može bez 2FA.
  // Za javni/online režim OBAVEZNO postaviti false (ALLOW_STAFF_WITHOUT_2FA=false).
  ALLOW_STAFF_WITHOUT_2FA: z.enum(["true","false","1","0"]).transform((v)=>v==="true"||v==="1").default(true),

  // Zaštita cron endpointa (Bearer token)
  CRON_SECRET: z.string().default(""),

  // Apsolutni maksimalan vek sesije u danima (default 30)
  ABSOLUTE_SESSION_DAYS: z.coerce.number().int().positive().default(30),
}).superRefine((env, ctx) => {
  const isLocalHost = (host: string) =>
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1";

  const appUrl = env.APP_URL;
  if (env.NODE_ENV === "production") {
    if (!appUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["APP_URL"],
        message: "APP_URL je obavezan u produkciji.",
      });
    } else {
      try {
        const url = new URL(appUrl);
        const localHttp = url.protocol === "http:" && isLocalHost(url.hostname);
        if (url.protocol !== "https:" && !(env.LAN_DEMO && localHttp) && !localHttp) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["APP_URL"],
            message: "U produkciji APP_URL mora biti https (osim LAN_DEMO=1 ili localhost/privatna adresa).",
          });
        }
      } catch {
        // URL format validira zod; ovde nema sta da se radi.
      }
    }
    // Production-specific required secrets
    if (!env.CRON_SECRET || env.CRON_SECRET.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CRON_SECRET"],
        message: "CRON_SECRET je obavezan u produkciji (min 32 karaktera).",
      });
    }
    if (env.ALLOW_STAFF_WITHOUT_2FA) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ALLOW_STAFF_WITHOUT_2FA"],
        message: "ALLOW_STAFF_WITHOUT_2FA=false je obavezan u produkciji (HTTPS + 2FA za osoblje).",
      });
    }
    // SMTP je obavezan u produkciji samo kada je mejl uključen (EMAIL_ENABLED=1).
    // Lokalni režim bez eksterne pošte radi i bez SMTP_* (mejlovi ostaju u email_queue).
    if (env.EMAIL_ENABLED && (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMTP_HOST"],
        message: "EMAIL_ENABLED=1 zahteva SMTP podesavanja (HOST, USER, PASS) u produkciji.",
      });
    }
  }

  if (!env.LAN_DEMO) return;
  let localHttp = false;
  try {
    const url = new URL(appUrl ?? "http://localhost:3000");
    const host = url.hostname;
    localHttp = url.protocol === "http:" && isLocalHost(host);
  } catch {
    localHttp = false;
  }
  if (!localHttp) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["LAN_DEMO"],
      message: "LAN_DEMO=1 je dozvoljen samo za lokalnu demonstraciju preko HTTP-a na localhost/privatnoj adresi; u produkciji kolačići moraju biti Secure.",
    });
  }
}).transform((env) => ({
  ...env,
  APP_URL: env.APP_URL ?? "http://localhost:3000",
}));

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

