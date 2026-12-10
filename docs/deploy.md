# Deploy – hosting, DNS, cron i backup

## 1. Potvrđeno okruženje

Cilj za izdanje 1.0 je **lokalni Windows računar u školi**: Node.js 22 +
PostgreSQL 17 + Caddy kao HTTPS proxy, bez Docker-a. Podaci ostaju u školi, u
Srbiji/EU; cloud van EU se ne koristi. Detaljan korak-po-korak postupak je
[`docs/pokretanje-windows.md`](pokretanje-windows.md) i on je primarni put.

Docker/Compose varijanta (odeljak 3) je **alternativa** za eventualni VPS u
Srbiji/EU ili za razvoj/testing, ne pretpostavka za 1.0. Shared/cPanel hosting
se ne koristi (nema PostgreSQL 17/Node 22/Docker u potrebnom obliku).

## 2. Lokalni Windows (primarni put)

1. Instalirati Node 22, PostgreSQL 17 i Caddy; opciono NSSM za servise.
2. Kreirati bazu i role (`scripts/postgres-windows-setup.sql`), generisati
   `.env.local` (`node scripts\generate-env.mjs --production`) i popuniti lozinke.
3. `npm.cmd run db:migrate`, zatim jednom `npm.cmd run db:seed` na **praznoj**
   bazi uz `ALLOW_DESTRUCTIVE_SEED=1` i jak `SEED_PASSWORD`.
4. `npm.cmd run build`, pa `npm.cmd start -- -H 127.0.0.1`. Ako se koristi NSSM,
   `AppParameters` je `start -H 127.0.0.1 -p 3000` — putanja do `next` CLI-ja i
   `start` se prosleđuju kao odvojeni argumenti.
5. Pokrenuti Caddy sa `deploy\Caddyfile.windows` (javni domen, Let's Encrypt) ili
   `deploy\Caddyfile.windows-local` (`tls internal`, `biblioteka.local`, lokalni
   CA se instalira klijentima). Port 3000 ostaje vezan za `127.0.0.1` i nije
   otvoren firewall-om.

### DNS i ime

- **Bez javnog DNS-a (podrazumevano):** koristi se `biblioteka.local` iz lokalnog
  Caddy `tls internal` sertifikata; ime se može dodati u hosts fajl / lokalni DNS
  škole. Nema A zapisa kod registrara, nema portova 80/443 ka internetu.
- **Ako škola već ima javni domen:** A zapis `biblioteka.tvoja-skola.edu.rs`
  pokazuje na javni IP računara (ili VPS-a), 80/443 su dostupni, a Caddy izdaje
  Let's Encrypt sertifikat (`APP_DOMAIN`, `ACME_EMAIL`). Stari A zapisi koji
  pokazuju na shared hosting se uklanjaju.
- `APP_URL` u `.env.local` mora biti `https://...` i poklapati se sa imenom u
  Caddy konfiguraciji. Provera: `nslookup biblioteka.tvoja-skola.edu.rs` i
  `https://biblioteka.local/api/health`.

## 3. Alternativa: Docker/Compose na VPS-u u Srbiji/EU

Server: Ubuntu 22.04/24.04, 2 vCPU / 4 GB RAM / 40 GB SSD, Docker + Compose v2,
otvoreni 80/443.

```bash
sudo mkdir -p /opt/biblioteka && sudo chown "$USER" /opt/biblioteka
git clone https://github.com/Gligorijes/SkolskaBibliotekaSS17sep.git /opt/biblioteka
cd /opt/biblioteka
cp .env.example .env.local
# Popuniti tajne: POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD,
# CRON_SECRET, JWT_*, FIELD_ENCRYPTION_KEY, IP_HASH_SECRET, APP_DOMAIN, ACME_EMAIL, APP_URL.
docker compose --env-file .env.local up -d --build
```

Šta se pokreće: `db` (PostgreSQL 17 + role iz `scripts/postgres-init.sh`),
jednokratni `migrate` (BuildKit target `migrator` iz `Dockerfile`), `app`
(standalone, samo na Docker mreži), `caddy` (HTTPS), `cron` i `backup`. Provera:

```bash
docker compose --env-file .env.local ps
docker compose --env-file .env.local logs -f app
docker compose --env-file .env.local logs migrate
curl -I https://biblioteka.tvoja-skola.edu.rs/katalog
```

CI proverava `docker compose config`, oba Docker build cilja (`default` i
`migrator`) i pokretanje `db` + `migrate` do uspešnog izlaza.

### Vercel (samo demo/preview)

Vercel je zgodan za prikaz UI-ja, ali nije primarni produkcijski put (vidi
odeljak 1 i DPIA). Dve stvari su obavezne da stranice ne bi vraćale 500:

- **Spoljna PostgreSQL baza.** Vercel ne hostuje bazu. `DATABASE_URL` mora da
  pokazuje na bazu dostupnu sa interneta (npr. Neon ili Supabase), uz
  `DB_SSL=true`. `localhost` baza sa razvojnog računara se ne vidi sa Vercela.
- **Sve obavezne promenljive u Project → Settings → Environment Variables:**
  `DATABASE_URL`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `FIELD_ENCRYPTION_KEY`,
  `IP_HASH_SECRET`, `APP_URL=https://<projekat>.vercel.app`, `CRON_SECRET`,
  `TRUST_PROXY=1`, `ALLOW_STAFF_WITHOUT_2FA=0`. Ako neka nedostaje, svaka ruta
  vraća 500 uz `Neispravna ili nedostajuća okruženjska promenljiva`.

Nakon unosa promenljivih pokrenuti migracije i seed nad tom bazom
(`npm run db:migrate`, `npm run db:seed`) sa `DATABASE_URL_MIGRATIONS`, pa
redeploy. Za stvarne podatke učenika koristiti primarni put iz odeljka 1;
demo na Vercelu ne treba da sadrži lične podatke.

## 4. Cron raspored i tajna

| Posao | Učestalost | Kako |
|---|---|---|
| Podsetnici, istek rezervacija, red mejlova | svakih 15 min | Task Scheduler / `cron` servis → `/api/cron` |
| Retencija/anonimizacija | dnevno ~03:00 | `/api/cron` (365 dana / 12 meseci; audit 24 meseca privilegovanom rolom) |
| Arhiviranje maturanata | preko cron-a | `archiveGraduates`, posle 90 dana bez otvorenih pozajmica |
| Backup baze | dnevno 02:30 | `npm.cmd run db:backup` (Windows) ili `deploy/backup.sh once` |

Endpoint `/api/cron` je **samo POST** (GET vraća 405) i zahteva `Authorization: Bearer <CRON_SECRET>`.

**Token se ne upisuje u zakazanu komandu.** Na Windowsu ga kopirati iz
`.env.local` u `C:\ProgramData\SkolskaBiblioteka\cron-secret.txt`, ukloniti
nasleđena prava (`icacls ... /inheritance:r /grant:r '*S-1-5-18:F'`), a Task
Scheduler prosleđuje samo putanju do fajla; token se čita pri svakom pozivu:

```text
-NoProfile -Command "$s=(Get-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -Raw).Trim(); Invoke-WebRequest -Method Post -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $s) } 'https://biblioteka.local/api/cron' | Out-Null"
```

Kompletne tri komande i napomene o ACL-u: `docs/pokretanje-windows.md` §8. Na
Linuxu koristiti fajl sa `chmod 600` (vlasnik: korisnik pod kojim radi cron):

```cron
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer $(cat /etc/skolska-biblioteka/cron_secret)" https://biblioteka.tvoja-skola.edu.rs/api/cron
0 3 * * *    curl -fsS -X POST -H "Authorization: Bearer $(cat /etc/skolska-biblioteka/cron_secret)" "https://biblioteka.tvoja-skola.edu.rs/api/cron"
30 2 * * *   /opt/biblioteka/deploy/backup.sh once
```

U Docker varijanti `cron` servis dobija `CRON_SECRET` iz `.env.local` (unutar
kontejnera, izvan dosega Task Scheduler evidencije). Dodatno se pristup
`/api/cron` može ograničiti po mreži u Caddyju – komentarisani primer nalazi se u
`deploy\Caddyfile.windows-local`; Bearer autentikacija ostaje obavezna.

## 5. Backup i probni restore

Kopije se čuvaju **35 dana** (`BACKUP_RETENTION_DAYS`, Windows i Docker), sa
SHA-256 checksumom i proverom `pg_restore --list`. Windows skripta piše
`backups\backup_YYYY-MM-DD.dump` (uz `-HHMMSS` ako već postoji) i rotira samo
svoje `backup_*.dump` fajlove i `.sha256` sidecare. Docker `deploy/backup.sh`
koristi `backups/daily` i `backups/monthly`.

Ručno:

```powershell
npm.cmd run db:backup
$env:BACKUP_RETENTION_DAYS = "35"   # opciono
```

```bash
docker compose --env-file .env.local exec backup /bin/sh /usr/local/bin/backup.sh once
```

Probni restore (obavezno mesečno, na odvojenoj bazi) i CI smoke test:

```bash
createdb -h 127.0.0.1 -U postgres biblioteka_restore
pg_restore -h 127.0.0.1 -U postgres -d biblioteka_restore --no-owner --clean --if-exists backups/daily/<fajl>.dump
psql -h 127.0.0.1 -U postgres -d biblioteka_restore -c \
  "select (select count(*) from users) as users, (select count(*) from books) as books;"
dropdb -h 127.0.0.1 -U postgres biblioteka_restore
```

CI umesto checksuma istog dump-a pravi pravu throwaway bazu, restoruje dump,
proverava broj redova i da `sb_app` i dalje nema `UPDATE/DELETE` nad
`audit_logs`. Detalji: `docs/runbook-oporavak.md`.

## 6. Bezbednosna provera pre puštanja

- [ ] HTTPS radi, HTTP se preusmerava na HTTPS; port 3000 sluša samo na `127.0.0.1`.
- [ ] `.env.local` i `cron-secret.txt` nisu u gitu i imaju ACL samo za opravdane naloge.
- [ ] `CRON_SECRET`, lozinke baze i `JWT_*`/`FIELD_ENCRYPTION_KEY`/`IP_HASH_SECRET` su jake i različite.
- [ ] `APP_URL` je tačan https domen; Caddy ima ispravan sertifikat.
- [ ] Backup je prošao i probni restore je uspešan (evidencija sa datumom).
- [ ] Prijava, 2FA, katalog, izdavanje i razduženje rade na pravom računaru.
- [ ] Dozvoljeni domeni u administraciji odgovaraju školi; - [ ] `LAN_DEMO=1` nije postavljen u produkciji; kolačići su `Secure`, CSP koristi nonce bez inline stilova.
- [ ] Seed nije pokrenut nad bazom sa stvarnim podacima.
- [ ] `/api/cron` vraća `ok: true` sa tokenom pročitanim iz zaštićenog fajla.

## 7. Potvrde koje daje škola pre go-live

Tehničko izdanje 1.0 je spremno; organizacione odluke rukovaoca unose se u
interni dosije sistema:

- Ime računara/domen (`biblioteka.local` ili javni domen) i kontakt ACME emaila.
- Ime/kontakt ovlašćenog lica i DPO-a ako je imenovan (`docs/dpia.md`, `docs/evidencija-obrade.md`).
- SMTP i Google OAuth kredencijali ako se koriste; sistem radi i bez njih uz evidenciju u redu mejlova.
- Odluka o eksternom penetracionom testu — **do sada nije obavljen** (preporuka za širu produkciju).

Odluka o retenciji: 12 meseci lični podaci i rezervacije, 24 meseca audit,
35 dana backupi. Bezbednosna politika i prijava ranjivosti: `SECURITY.md`.
