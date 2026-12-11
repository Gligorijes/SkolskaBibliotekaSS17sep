/**
 * Generiše lokalni .env.local sa nasumičnim tajnim ključevima.
 * Nikad ne commitovati .env.local (vidi .gitignore).
 */
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log("ℹ .env.local već postoji – ne menjam ništa.");
  process.exit(0);
}

const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

const esc = (pem) => JSON.stringify(pem).slice(1, -1).replace(/"/g, '\\"');

const production = process.argv.includes("--production");

const content = production ? `# Produkcijsko okruženje na lokalnom Windows računaru – TAJNO, ne commitovati!
# Popuni: DATABASE_URL, DATABASE_URL_MIGRATIONS, APP_URL i lozinke rola.
NODE_ENV=production
DATABASE_URL=postgres://sb_app:PromeniAPP@localhost:5432/biblioteka
DATABASE_URL_MIGRATIONS=postgres://sb_migrate:PromeniMIGRACIJE@localhost:5432/biblioteka
DB_SSL=false

JWT_PRIVATE_KEY="${esc(privateKey)}"
JWT_PUBLIC_KEY="${esc(publicKey)}"
JWT_ISSUER=skolska-biblioteka-ss17sep
JWT_AUDIENCE=sb-app
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
ABSOLUTE_SESSION_DAYS=30

FIELD_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}
IP_HASH_SECRET=${randomBytes(32).toString("base64url")}
# CRON_SECRET se nikad ne upisuje u Task Scheduler komandu: kopiraj ga u
# ACL-ograničen fajl i čitaj ga pri svakom pozivu (docs/pokretanje-windows.md §8).
CRON_SECRET=${randomBytes(32).toString("base64url")}
# Samo za E2E/Playwright provizorij (gde seedovani bibliotekar/admin nema 2FA).
# Nikad ne postavljati na 1 u produkciji; normalan default je 0.
ALLOW_STAFF_WITHOUT_2FA=0

# Mejl: EMAIL_ENABLED=1 zahteva SMTP_* u produkciji (vidi lib/env.ts).
# Lokalni režim bez eksterne pošte ostavi na 0 — mejlovi onda ostaju u email_queue.
EMAIL_ENABLED=0
# SMTP_HOST=smtp.tvoj-provider.com
# SMTP_PORT=587
# SMTP_USER=tvoj-email@domen.com
# SMTP_PASS=tvoja-lozinka
# SMTP_FROM=Srednja škola 17. septembar <biblioteka@tvoj-domen.com>

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Mora biti https:// i poklapati se sa imenom u Caddy konfiguraciji.
APP_URL=https://biblioteka.local
# Produkcija ide iza LOKALNOG Caddy-ja (deploy/Caddyfile.windows) na istom
# računaru, koji prepisuje X-Forwarded-For — zato je 1 bezbedno i preporučljivo
# (svaki učenik onda ima svoju IP korpu za rate limit, a ne jedna deljena).
# 0 samo ako aplikacija zaista sluša direktno (bez proxy-ja ispred).
TRUST_PROXY=1
LAN_DEMO=0
` : `# Lokalno okruženje za razvoj – TAJNO, ne commitovati!
NODE_ENV=development
DATABASE_URL=postgres://sb_app:promeni_me_app@127.0.0.1:5432/biblioteka_dev
DATABASE_URL_MIGRATIONS=postgres://sb_migrate:promeni_me_migracije@127.0.0.1:5432/biblioteka_dev
DB_SSL=false

JWT_PRIVATE_KEY="${esc(privateKey)}"
JWT_PUBLIC_KEY="${esc(publicKey)}"
JWT_ISSUER=skolska-biblioteka-ss17sep
JWT_AUDIENCE=sb-app
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30

FIELD_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}
IP_HASH_SECRET=${randomBytes(32).toString("base64url")}
# CRON_SECRET se nikad ne upisuje u Task Scheduler komandu: kopiraj ga u
# ACL-ograničen fajl i čitaj ga pri svakom pozivu (docs/pokretanje-windows.md §8).
CRON_SECRET=${randomBytes(32).toString("base64url")}
# Samo za E2E/Playwright provizorij (gde seedovani bibliotekar/admin nema 2FA).
# Nikad ne postavljati na 1 u produkciji; normalan default je 0.
ALLOW_STAFF_WITHOUT_2FA=0

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=Srednja škola 17. septembar <skolalajkovac@gmail.com>
# U razvoju mejl nije uključen; u produkciji postavi 1 kada podesiš SMTP_*.
EMAIL_ENABLED=0

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
APP_URL=http://localhost:3000
`;

writeFileSync(".env.local", content, "utf8");
console.log(
  production
    ? "✓ .env.local je kreiran za produkciju – popuni lozinke baze i APP_URL pre pokretanja."
    : "✓ .env.local je kreiran sa nasumičnim ključevima.",
);
