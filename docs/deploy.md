# Deploy – hosting, DNS, cron i backup

Dokument pokriva produkcijsko postavljanje sistema. Podaci o učenicima ostaju u
Srbiji/EU; cloud van EU se **ne koristi**.

## 1. Izbor varijante hostinga

| Situacija | Preporuka |
|---|---|
| Škola ima VPS ili server sa Docker-om | Varijanta A – direktan deploy (ovaj dokument) |
| Škola plaća shared/cPanel hosting bez Docker-a | Varijanta B – mali VPS u Srbiji/EU + preusmeravanje domena |
| Cloud provajder van EU | Ne koristiti za podatke učenika |

> **Nepoznato:** tačan tip školskog hostinga još nije potvrđen. Kada se potvrdi,
> izabrati A ili B i dopuniti ovaj dokument konkretnim domenom i IP adresom.
> Ako se sistem pokreće na lokalnom Windows računaru u školi (bez Docker-a),
> koristiti `docs/pokretanje-windows.md`.

### Varijanta A – VPS/Docker (preporučeno)

Server u Srbiji ili EU (npr. 2 vCPU, 4 GB RAM, 40 GB SSD), Ubuntu 22.04/24.04,
Docker + Compose v2, otvoreni portovi 80/443.

### Varijanta B – shared/cPanel hosting

Shared hosting najčešće ne podržava PostgreSQL 17, Node.js 22 i Docker.
Tada se podiže mali VPS u Srbiji/EU, a **DNS zapisi** škole preusmere na njega.
Postojeći sajt škole može ostati na starom hostingu; biblioteka dobija poddomen.

## 2. DNS

Kod registrara domena (ili u cPanel DNS zoni) podesiti:

| Tip | Ime | Vrednost | TTL |
|---|---|---|---|
| A | `biblioteka` (ili `@`) | javna IPv4 adresa VPS-a | 300–3600 |
| AAAA | `biblioteka` | javna IPv6 adresa (ako postoji) | 300–3600 |
| CNAME | `www.biblioteka` | `biblioteka.tvoja-skola.edu.rs` | 3600 |

- Za poddomen: `biblioteka.tvoja-skola.edu.rs` → A zapis na IP VPS-a.
- Za glavni domen: `@` → A zapis; ukloniti stare A zapise koji pokazuju na shared hosting.
- Provera: `nslookup biblioteka.tvoja-skola.edu.rs` mora vratiti IP VPS-a.
- Portovi 80 i 443 moraju biti dostupni sa interneta (Caddy izdaje Let's Encrypt sertifikat).

## 3. Priprema servera (Varijanta A)

```bash
# Docker i Compose
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"

# Kod
sudo mkdir -p /opt/biblioteka && sudo chown "$USER" /opt/biblioteka
git clone https://github.com/Gligorijes/SkolskaBibliotekaSS17sep.git /opt/biblioteka
cd /opt/biblioteka

# Konfiguracija
cp .env.example .env.local
# Popuniti tajne (JWT, FIELD_ENCRYPTION_KEY, IP_HASH_SECRET, CRON_SECRET,
# POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD, APP_DOMAIN, ACME_EMAIL).
# Dozvoljeni domeni za prijavu podešavaju se u administraciji
# (allowed_email_domains, allowed_google_domains; podrazumevano ss17sep.edu.rs).
```

Generisanje tajni:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
node -e "const {generateKeyPairSync}=require('crypto');const k=generateKeyPairSync('ed25519');console.log(k.privateKey.export({type:'pkcs8',format:'pem'}).replace(/\n/g,'\\n'));console.log(k.publicKey.export({type:'spki',format:'pem'}).replace(/\n/g,'\\n'))"
```

## 4. Pokretanje

```bash
cd /opt/biblioteka
docker compose --env-file .env.local up -d --build
```

Šta se dešava:

1. `db` – PostgreSQL 17, pri prvom pokretanju `scripts/postgres-init.sh` kreira
   role `sb_migrate` (DDL) i `sb_app` (DML).
2. `migrate` – jednokratni kontejner primenjuje migracije i dodeljuje prava
   aplikacionoj roli (uključujući nove tabele), pa izlazi. Migracije `0003`–`0005`
   dodaju status naloga, `last_totp_step`, oznake za mature/odjavljene korisnike
   parcijalne jedinstvene indekse, FTS indeks `books_search_fts_idx`, kanonski članski broj (`users_member_number_upper_idx`) i atomarno preuzimanje redova mejlova (`email_queue.locked_at`). Slika aplikacije sadrži `data/common-passwords.txt`
   koji se koristi pri proveri čestih lozinki.
3. `app` – Next.js standalone server, dostupan samo unutar Docker mreže.
4. `caddy` – HTTPS reverse proxy, automatski Let's Encrypt sertifikat.
5. `cron` – podsetnici/istek rezervacija svakih 15 min, retencija dnevno u 03:00.
6. `backup` – dnevni `pg_dump` sa rotacijom.

Provera:

```bash
docker compose --env-file .env.local ps
docker compose --env-file .env.local logs -f app
curl -I https://biblioteka.tvoja-skola.edu.rs/katalog
```

## 5. Cron raspored

| Posao | Učestalost | Kako |
|---|---|---|
| Podsetnici, istek rezervacija, red mejlova | svakih 15 min | `cron` servis → `/api/cron` |
| Retencija/anonimizacija | dnevno ~03:00 | `cron` servis → `/api/cron` (365 dana / 12 meseci; audit 24 meseca privilegovanom rolom) |
| Arhiviranje maturanata (`archiveGraduates`) | preko cron-a | `cron` servis → `/api/cron`, posle 90 dana bez otvorenih pozajmica |
| Backup baze | dnevno | `backup` servis → `deploy/backup.sh` |

Endpoint `/api/cron` zahteva `Authorization: Bearer <CRON_SECRET>`.
Bez Docker-a koristiti sistemski cron:

```cron
*/15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://biblioteka.tvoja-skola.edu.rs/api/cron
0 3 * * *    curl -fsS -H "Authorization: Bearer $CRON_SECRET" "https://biblioteka.tvoja-skola.edu.rs/api/cron"
30 2 * * *   /opt/biblioteka/deploy/backup.sh once
```

## 6. Backup i probni restore

Kopije se čuvaju 35 dana (dnevne i mesečne), sa SHA-256 checksumom i proverom `pg_restore --list`.

Ručni backup:

```bash
docker compose --env-file .env.local exec backup /bin/sh /usr/local/bin/backup.sh once
```

Probni restore (obavezno mesečno, na odvojenoj bazi):

```bash
# 1) Izabrati kopiju
ls -lh backups/daily | tail

# 2) Kreirati test bazu
docker compose --env-file .env.local exec db createdb -U postgres biblioteka_restore

# 3) Restore
docker compose --env-file .env.local exec -T db \
  pg_restore -U sb_migrate -d biblioteka_restore --clean --if-exists < backups/daily/<fajl>.dump

# 4) Provera (brojevi ne smeju biti nula)
docker compose --env-file .env.local exec db psql -U postgres -d biblioteka_restore \
  -c "select (select count(*) from users) as users, (select count(*) from books) as books, (select count(*) from loans) as loans;"

# 5) Čišćenje
docker compose --env-file .env.local exec db dropdb -U postgres biblioteka_restore
```

Detaljna procedura oporavka: `docs/runbook-oporavak.md`.

## 7. Bezbednosna provera pre puštanja

- [ ] HTTPS radi, HTTP se preusmerava na HTTPS (Caddy automatski).
- [ ] `.env.local` nije u gitu i ima `chmod 600`.
- [ ] `CRON_SECRET`, `POSTGRES_PASSWORD`, `APP_PASSWORD`, `MIGRATIONS_PASSWORD` su jake i različite.
- [ ] JWT ključevi i `FIELD_ENCRYPTION_KEY` su generisani; čuvaju se u backup-u tajni.
- [ ] `APP_URL` je tačan https domen.
- [ ] Port 3000 nije javno dostupan (samo Caddy).
- [ ] Backup je prošao i probni restore je uspešan.
- [ ] Prijava, 2FA, katalog, izdavanje i razduženje rade.
- [ ] Dozvoljeni domeni u administraciji (`allowed_email_domains`, `allowed_google_domains`) odgovaraju školi (podrazumevano `ss17sep.edu.rs`); Google prijava ne kreira naloge i ne zaobilazi 2FA.
- [ ] `LAN_DEMO=1` nije postavljen u produkciji; kolačići su `Secure`, a CSP koristi nonce bez inline stilova.
- [ ] Seed nije pokrenut nad bazom sa stvarnim podacima; administratorski i bibliotekarski nalozi nisu menjani.
- [ ] `/api/cron` vraća `ok: true` sa ispravnim tokenom.

## 8. Potvrde koje daje škola pre go-live

Tehničko izdanje 1.0 je spremno; sledeće stavke su organizacione odluke rukovaoca i unose se u interni dosije sistema:

- Tip hostinga i izabrana varijanta (A/B).
- Produkcijski domen i IP adresa, DNS i Let's Encrypt kontakt.
- Ime/kontakt ovlašćenog lica i DPO-a ako je imenovan (vidi `docs/dpia.md` i `docs/evidencija-obrade.md`).
- SMTP i Google OAuth kredencijali ako se koriste; sistem radi i bez njih uz evidenciju u redu mejlova.
- Odluka o eksternom penetracionom testu (preporuka za širu produkciju).

Odluka o retenciji je doneta: 12 meseci za lične podatke i rezervacije, 24 meseca za audit, 35 dana za backup-e.

Bezbednosna politika i prijava ranjivosti: `SECURITY.md`.
