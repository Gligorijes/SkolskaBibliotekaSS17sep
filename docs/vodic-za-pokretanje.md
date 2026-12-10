# Vodič za pokretanje na bilo kom računaru (v1.0.4)

Ovaj vodič objašnjava kako se sistem pokreće na **Windowsu, macOS-u i Linuxu**, za razvoj, za lokalnu LAN demonstraciju i za stvarnu produkciju. Sve tajne ostaju na računaru; repozitorijum ne sadrži `.env.local`, lozinke, sadržaj baze ni rezervne kopije.

> **Preporučena verzija:** `v1.0.4`. `v1.0.0` je zamenjeno i ne treba ga instalirati.

## 0. Izaberi put

| Situacija | Put | Šta se koristi |
|---|---|---|
| Stvarni rad u školi na jednom Windows računaru, bez instalacije | **P – Prenosivi folder** | Dvoklik `setup.cmd`, pa `start.cmd`; baza, Node i PostgreSQL u folderu ([detalji](prenosivi-folder.md)) |
| Razvoj, isprobavanje, učenje | **A – Lokalni razvoj** | Node 22 + PostgreSQL 17, `npm run dev`, `http://localhost:3000` |
| Provera na telefonu, ista mreža | **B – LAN demo** | Produkcijski build + `npm run start:lan`, običan HTTP, samo privatna mreža |
| Stvarni rad u školi | **C – Produkcija nativno** | Node 22 + PostgreSQL 17 + Caddy HTTPS, server sluša samo na `127.0.0.1` |
| Brzo pokretanje bez instalacije baze, ili VPS u Srbiji/EU | **D – Docker Compose** | Docker Compose v2 + Caddy, sve u kontejnerima |

Produkcija **mora** imati HTTPS: kolačići su `Secure` sa `__Host-` prefiksom. `LAN_DEMO=1` je samo za privremenu lokalnu HTTP demonstraciju i nikad se ne koristi u produkciji.

---

## 1. Minimalne i preporučene specifikacije

Ovo su praktični minimumi za pokretanje, ne garancija neograničenog kapaciteta. Za veći broj istovremenih korisnika meriti opterećenje i povećati resurse.

| Namena | CPU | RAM | Disk | OS i verzije | Napomene |
|---|---:|---:|---:|---|---|
| **Lokalni razvoj / jedan korisnik** | 2 jezgra | 4 GB | 10 GB | Windows 10/11 64-bit, macOS 12+, Linux x86_64/arm64; Node 22, PostgreSQL 17 | `localhost:3000`, `localhost:5432` |
| **Školski računar – minimum za rad** | 4 jezgra | 8 GB | 40–60 GB SSD | Windows 10/11 64-bit (primarni put), Node 22 LTS, PostgreSQL 17, Caddy | Stabilna LAN, HTTPS ime, rezervna kopija na istom ili mrežnom disku |
| **Školski računar – preporučeno** | 4–8 jezgara | 16 GB | 80–120 GB SSD | Isto kao iznad | UPS preporučljiv; dnevni backup i mesečni probni restore |
| **Docker / VPS alternativa** | 2 vCPU | 4 GB | 40 GB SSD | Ubuntu 22.04/24.04, Docker + Compose v2 | Otvoreni 80/443, domen ka serveru, podaci u Docker volume-u |

**Softverski minimumi:**

- **Node.js 22 LTS** (`.nvmrc` = `22`; `package.json` formalno dozvoljava `>=20.11.0`, ali CI, Docker i produkcija koriste 22).
- **npm** koji dolazi uz Node.
- **PostgreSQL 17** sa ekstenzijom `pg_trgm` (trusted ekstenzija; migracije je aktiviraju).
- **Git**.
- **Caddy** za produkcijski HTTPS.
- **Docker Compose v2** samo za put D.
- Moderni browser (Edge/Chrome/Firefox/Safari) i ekran od **360 px** nadole; kamera ili USB čitač za QR/barkod su opcioni.

Provera instaliranog:

```powershell
# Windows PowerShell
node -v
npm -v
git --version
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" --version
docker compose version   # samo ako koristiš Docker
```

```bash
# macOS / Linux
node -v
npm -v
git --version
psql --version
docker compose version   # samo ako koristiš Docker
```

Na Windowsu u PowerShellu uvek koristi `npm.cmd` umesto `npm` ako execution policy blokira `npm.ps1`.

---

## 2. Zajednički korak: preuzimanje koda

```powershell
# Windows
mkdir C:\opt\biblioteka
cd C:\opt\biblioteka
git clone https://github.com/Gligorijes/SkolskaBibliotekaSS17sep.git .
git checkout v1.0.3
npm.cmd ci
```

```bash
# macOS / Linux
sudo mkdir -p /opt/biblioteka && sudo chown "$USER" /opt/biblioteka
git clone https://github.com/Gligorijes/SkolskaBibliotekaSS17sep.git /opt/biblioteka
cd /opt/biblioteka
git checkout v1.0.3
npm ci
```

`npm ci` (ne `npm install`) garantuje tačne verzije iz `package-lock.json`.

---

## 3. Baza podataka i uloge

Skripte prave dve uloge:

- `sb_migrate` – **DDL**, koristi se samo za `DATABASE_URL_MIGRATIONS` i destruktivne administrativne poslove;
- `sb_app` – **DML**, koristi se za rad aplikacije preko `DATABASE_URL`; nema `UPDATE/DELETE` nad `audit_logs`.

Skripte se pokreću **jednom** kao PostgreSQL superuser. Ako baza/role već postoje, ne pokreći ih ponovo.

### 3.1 Razvojna baza `biblioteka_dev`

```powershell
# Windows
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -f scripts\postgres-local-setup.sql
```

```bash
# macOS / Linux (ako peer auth smeta: sudo -u postgres psql -f ...)
psql -U postgres -f scripts/postgres-local-setup.sql
```

Lozinke u toj skripti su razvojne (`promeni_me_*`) i menjaju se u `.env.local`; za produkciju koristi korak 3.2.

### 3.2 Produkcijska baza `biblioteka`

```powershell
# Windows
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres `
  -v mig_pw="JakaMigracionaLozinka" `
  -v app_pw="JakaAplikacionaLozinka" `
  -f scripts\postgres-windows-setup.sql
```

```bash
# macOS / Linux — ista skripta radi i ovde
psql -U postgres \
  -v mig_pw='JakaMigracionaLozinka' \
  -v app_pw='JakaAplikacionaLozinka' \
  -f scripts/postgres-windows-setup.sql
```

Lozinke moraju biti jake, različite jedna od druge i različite od svih ostalih tajni. Ne upisuj ih ni u repozitorijum ni u ovaj vodič.

---

## 4. Konfiguracija (`.env.local`)

Generiši tajne ključeve:

```powershell
node scripts\generate-env.mjs           # razvoj
node scripts\generate-env.mjs --production  # produkcija
```

```bash
node scripts/generate-env.mjs           # razvoj
node scripts/generate-env.mjs --production  # produkcija
```

Skripta ne menja postojeći `.env.local`; ako želiš novi, prvo preimenuj/obriši stari.

Obavezno popuni/proveri:

| Promenljiva | Razvoj | Produkcija |
|---|---|---|
| `NODE_ENV` | `development` | `production` |
| `DATABASE_URL` | `postgres://sb_app:...127.0.0.1:5432/biblioteka_dev` | `postgres://sb_app:...127.0.0.1:5432/biblioteka` |
| `DATABASE_URL_MIGRATIONS` | ista lozinka kao u koraku 3.1 | ista lozinka kao u koraku 3.2 |
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | generisani Ed25519 par | generisani par; čuvati u tajnom dosijeu škole |
| `FIELD_ENCRYPTION_KEY` | 32 bajta, base64 | isto, nikad ne menjati bez plana migracije šifrovanih podataka |
| `IP_HASH_SECRET` | generisan | generisan |
| `CRON_SECRET` | generisan | obavezan; čitati iz ACL-ograničenog fajla u zakazanom zadatku |
| `APP_URL` | `http://localhost:3000` | `https://biblioteka.local` ili stvarni javni domen |
| `SMTP_*` | prazno – poruke se samo loguju | popuniti ako se koristi e-pošta |
| `ALLOW_STAFF_WITHOUT_2FA` | lokalni default `1` | za javni/online režim postaviti `0` (zahteva 2FA za osoblje) |
| `LAN_DEMO` | `0` | **uvek `0`** |
| `TRUST_PROXY` | `0` | `1` **samo** iza lokalnog Caddyja koji prepisuje `X-Forwarded-For` |
| `ALLOW_STAFF_WITHOUT_2FA` | `0` | **uvek `0`** |
| `DB_SSL` | `false` | `false` za lokalnu bazu; `true` samo za TLS bazu |

Bool vrednosti prihvataju `1`/`0` i `true`/`false`.

Zaštita fajla:

```powershell
# Windows – ograniči prava na svoj nalog (primer)
icacls .env.local /inheritance:r /grant:r "$env:USERNAME:F"
```

```bash
# macOS / Linux
chmod 600 .env.local
```

---

## 5. Migracije i prvi nalozi

```powershell
npm.cmd run db:migrate
```

```bash
npm run db:migrate
```

Samo na **sveže kreiranoj, praznoj** bazi, jednom, pokreni seed:

```powershell
$env:ALLOW_DESTRUCTIVE_SEED = "1"
$env:SEED_PASSWORD = "JakaLozinkaZaSeed2026!"
npm.cmd run db:seed
Remove-Item Env:ALLOW_DESTRUCTIVE_SEED, Env:SEED_PASSWORD
```

```bash
ALLOW_DESTRUCTIVE_SEED=1 SEED_PASSWORD='JakaLozinkaZaSeed2026!' npm run db:seed
```

`db:seed` **briše tabele** i odbija da radi bez `ALLOW_DESTRUCTIVE_SEED=1` i lozinke od najmanje 12 znakova. Nikad ga ne pokreni nad bazom sa stvarnim podacima. Seed pravi korisnike i podešavanja, ali **ne unosi knjige**; fond se unosi ručno preko `/bibliotekar/knjige` ili uvozom. Ako želiš probni fond za vežbu:

```powershell
$env:SEED_DEMO_BOOKS = "1"; npm.cmd run db:seed
```

```bash
SEED_DEMO_BOOKS=1 ALLOW_DESTRUCTIVE_SEED=1 SEED_PASSWORD='JakaLozinkaZaSeed2026!' npm run db:seed
```

Pri prvoj prijavi svaki nalog menja lozinku. Administratori i bibliotekari u produkciji moraju uključiti 2FA na `/dvofaktorska`; put do uključivanja radi i pre 2FA, ali ostali API-i ostaju blokirani dok se 2FA ne uključi.

---

## 6. Put A – lokalni razvoj

```powershell
npm.cmd run dev
```

```bash
npm run dev
```

Otvori `http://localhost:3000`. Provera baze: `http://localhost:3000/api/health` treba da vrati `status: "ok"`.

Korisne komande za proveru:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:coverage
npm.cmd audit --omit=dev
npm.cmd run build
```

```bash
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm audit --omit=dev
npm run build
```

Poslednja poznata vrednost produkcijskog audita: **0 ranjivosti**.

---

## 7. Put B – LAN demo na telefonu (samo HTTP, samo lokalno)

Ovo je za pregled sa telefona na istoj mreži, **ne za produkciju**.

```powershell
npm.cmd run build
npm.cmd run start:lan            # port 3000
npm.cmd run start:lan -- --port 3001
npm.cmd run start:lan -- --qr    # ispisuje QR sa adresom
```

```bash
npm run build
npm run start:lan
npm run start:lan -- --port 3001
npm run start:lan -- --qr
```

Skripta ispisuje LAN adresu, postavlja `LAN_DEMO=1` samo za taj proces i vezuje server na `0.0.0.0`.

Windows firewall, samo za lokalnu podmrežu:

```powershell
New-NetFirewallRule -DisplayName "Skolska biblioteka (LAN TCP 3000)" `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 `
  -RemoteAddress LocalSubnet -Profile Private
```

Ako telefon ne otvara stranicu:

- URL uvek piši eksplicitno sa `http://`, npr. `http://192.168.1.10:3000`;
- u Brave-u isključi „Always use secure connections“ ili koristi Chrome/Samsung Internet;
- PWA i service worker rade samo preko HTTPS-a ili `localhost`-a, ne preko LAN HTTP-a.

---

## 8. Put C – produkcija nativno (Windows prvenstveno, macOS/Linux isto načelo)

### 8.1 Pokretanje aplikacije

```powershell
cd C:\opt\biblioteka
npm.cmd run build
npm.cmd start -- -H 127.0.0.1 -p 3000
```

```bash
cd /opt/biblioteka
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

Server sluša **samo na `127.0.0.1:3000`**. Sav spoljašnji saobraćaj ide kroz Caddy na 443. Port 3000 ne otvarati firewall-om.

`output: "standalone"` u `next.config.ts` može da ispiše upozorenje pri `next start`; to je poznato i E2E prolazi. Ako želiš da koristiš minimalni standalone server, posle build-a je potrebno kopirati statičke fajlove i eksportovati sve promenljive iz `.env.local` u okruženje servisa:

```powershell
Copy-Item -Recurse -Force public .next\standalone\public
Copy-Item -Recurse -Force .next\static .next\standalone\.next\static
# .env.local se ovde ne čita automatski – postaviti env u servisu
```

```bash
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
# .env.local se ovde ne čita automatski – postaviti env u servisu
```

Ako ne želiš ručno da upravljaš env-om servisa, ostani na `npm start`, koji čita `.env.local` iz radnog direktorijuma.

### 8.2 Windows servis preko NSSM-a (opciono)

Put do `next` CLI-ja i argument `start` prosleđuju se **odvojeno**:

```powershell
$nodeExe = "C:\Program Files\nodejs\node.exe"
$nextCli = "C:\opt\biblioteka\node_modules\next\dist\bin\next"
nssm install SkolskaBiblioteka $nodeExe $nextCli
nssm set SkolskaBiblioteka AppParameters "start -H 127.0.0.1 -p 3000"
nssm set SkolskaBiblioteka AppDirectory "C:\opt\biblioteka"
nssm set SkolskaBiblioteka Start SERVICE_AUTO_START
nssm start SkolskaBiblioteka
```

`AppDirectory` mora biti koren projekta da bi Next.js našao `.env.local`. Na macOS/Linuxu ekvivalent je `systemd` jedinica sa `WorkingDirectory=/opt/biblioteka` i istim argumentima.

### 8.3 HTTPS sa Caddyjem

**Varijanta 1 – bez javnog DNS-a (lokalna mreža):**

- na računaru dodaj `127.0.0.1 biblioteka.local` u hosts fajl;
- na klijentima ime `biblioteka.local` mora pokazivati na IP školskog računara (lokalni DNS ili hosts fajl);
- pokreni `caddy run --config deploy/Caddyfile.windows-local` (fajl je generički Caddyfile, ime je istorijsko);
- Caddy koristi `tls internal`; koren lokalnog CA mora biti instaliran na klijentima. Na Windowsu je u `%APPDATA%\Caddy\pki\authorities\local\certificates\`; na drugim sistemima koristi Caddyjevu dokumentovanu komandu za instalaciju poverenja;
- `APP_URL` u `.env.local` mora biti tačno `https://biblioteka.local` (ili ime koje si izabrao).

**Varijanta 2 – javni domen škole:**

- A zapis `biblioteka.tvoja-skola.edu.rs` pokazuje na javni IP računara;
- Caddy procesu postavi `APP_DOMAIN` i `ACME_EMAIL`;
- pokreni `caddy run --config deploy/Caddyfile.windows`;
- `APP_URL` mora biti `https://biblioteka.tvoja-skola.edu.rs`.

Firewall na školskom računaru, samo za LAN:

```powershell
New-NetFirewallRule -DisplayName "Školska biblioteka HTTPS" -Direction Inbound `
  -Action Allow -Protocol TCP -LocalPort 443 -RemoteAddress LocalSubnet -Profile Private
New-NetFirewallRule -DisplayName "Školska biblioteka HTTP" -Direction Inbound `
  -Action Allow -Protocol TCP -LocalPort 80 -RemoteAddress LocalSubnet -Profile Private
```

### 8.4 Zakazani poslovi

`/api/cron` radi podsetnike, istek rezervacija, red mejlova, retenciju i arhiviranje maturanata. **Samo POST** (GET → 405) i zahteva `Authorization: Bearer <CRON_SECRET>`.

**Token se nikad ne upisuje u komandu zadatka.** Na Windowsu ga kopiraj iz `.env.local` u `C:\ProgramData\SkolskaBiblioteka\cron-secret.txt` i ograniči prava:

```powershell
New-Item -ItemType Directory -Force -Path 'C:\ProgramData\SkolskaBiblioteka' | Out-Null
$line = Select-String -LiteralPath 'C:\opt\biblioteka\.env.local' -Pattern '^CRON_SECRET=(.*)$' | Select-Object -First 1
Set-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -NoNewline -Value $line.Matches[0].Groups[1].Value.Trim().Trim('"', "'")
icacls 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' /inheritance:r /grant:r '*S-1-5-18:F'
```

Task Scheduler → Program: `powershell.exe`; argumenti:

```text
# svakih 15 minuta
-NoProfile -Command "$s=(Get-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -Raw).Trim(); Invoke-WebRequest -Method Post -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $s) } 'https://biblioteka.local/api/cron' | Out-Null"

# dnevno, retencija
-NoProfile -Command "$s=(Get-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -Raw).Trim(); Invoke-WebRequest -Method Post -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $s) } 'https://biblioteka.local/api/cron?retentionDays=365' | Out-Null"

# dnevno 02:30, backup
-NoProfile -Command "Set-Location 'C:\opt\biblioteka'; npm.cmd run db:backup"
```

Na macOS/Linuxu, fajl sa `chmod 600` i crontab:

```cron
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer $(cat /etc/skolska-biblioteka/cron_secret)" https://biblioteka.local/api/cron
0 3 * * *   curl -fsS -X POST -H "Authorization: Bearer $(cat /etc/skolska-biblioteka/cron_secret)" "https://biblioteka.local/api/cron?retentionDays=365"
30 2 * * * cd /opt/biblioteka && npm run db:backup
```

---

## 9. Put D – Docker Compose (bilo koji OS sa Dockerom)

```powershell
cd C:\opt\biblioteka
copy .env.example .env.local
# Popuni: POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD, CRON_SECRET,
# JWT_*, FIELD_ENCRYPTION_KEY, IP_HASH_SECRET, APP_DOMAIN, ACME_EMAIL, APP_URL
docker compose --env-file .env.local up -d --build
```

```bash
cd /opt/biblioteka
cp .env.example .env.local
# Ista popunjena polja kao iznad
docker compose --env-file .env.local up -d --build
```

Provera:

```bash
docker compose --env-file .env.local ps
docker compose --env-file .env.local logs -f app
docker compose --env-file .env.local logs migrate
curl -I https://biblioteka.tvoja-skola.edu.rs/katalog
```

Pokreću se `db` (PostgreSQL 17), jednokratni `migrate`, `app` (samo na Docker mreži), `caddy`, `cron` i `backup`. Port 3000 nije izložen. CI proverava `docker compose config`, oba build cilja (`default`, `migrator`) i uspešan izlaz `migrate` servisa.

---

## 10. Backup i oporavak

```powershell
npm.cmd run db:backup
```

```bash
npm run db:backup
```

Skripta koristi `pg_dump -Fc`, proverava dump sa `pg_restore --list`, upisuje `.sha256` i rotira `backup_*.dump` posle `BACKUP_RETENTION_DAYS` (podrazumevano **35 dana**). Ako `pg_dump` nije u PATH-u:

```powershell
$env:PG_DUMP = "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe"
```

```bash
export PG_DUMP=/usr/lib/postgresql/17/bin/pg_dump
```

Mesečno uradi probni restore na **odvojenoj** bazi:

```bash
createdb -h 127.0.0.1 -U postgres biblioteka_restore
pg_restore -h 127.0.0.1 -U postgres -d biblioteka_restore --no-owner --clean --if-exists backups/daily/<fajl>.dump
psql -h 127.0.0.1 -U postgres -d biblioteka_restore -c \
  "select (select count(*) from users) as users, (select count(*) from books) as books;"
dropdb -h 127.0.0.1 -U postgres biblioteka_restore
```

Za Windows putanju dump-a i detalje vidi `docs/runbook-oporavak.md`. Pre bilo kakvog uvoza ili brisanja fonda napravi backup.

---

## 11. Provera pre puštanja korisnicima

- [ ] `https://<tvoj-domen>/api/health` vraća `status: "ok"` (ne `degraded`).
- [ ] HTTP se preusmerava na HTTPS; port 3000 nije dostupan sa mreže.
- [ ] Kolačići `access_token`/`refresh_token` imaju `Secure`, `HttpOnly`, `SameSite=Lax` i `__Host-` prefiks.
- [ ] Odgovori imaju `Content-Security-Policy` sa `nonce-`; nema inline stilova.
- [ ] `LAN_DEMO=0`, `ALLOW_STAFF_WITHOUT_2FA=0`, `TRUST_PROXY=1` samo iza Caddyja.
- [ ] Bibliotekar bez 2FA može da otvori `/dvofaktorska` i uključi 2FA (`npm run test:staff-2fa` proverava produkcijski default); ostali API-i su dotle blokirani.
- [ ] Prijava, katalog, izdavanje, razduženje i rezervacije rade na pravom računaru.
- [ ] QR članske karte štampa se na beloj pozadini i skenira se na telefonu.
- [ ] `/api/cron` vraća `ok: true` sa tokenom iz zaštićenog fajla; u definiciji zadatka nema literalnog tokena.
- [ ] Backup je napravljen i probni restore uspešan; evidencija sa datumom postoji.
- [ ] Probni učenici su povučeni ili zamenjeni; lozinke osoblja promenjene.
- [ ] `.env.local`, `cron-secret.txt` i `backups/` nisu u gitu.

Škola i dalje potvrđuje domen/hostname, odgovorno lice/DPO, SMTP, Google OAuth i odluku o eksternom penetracionom testu. Eksterni penetracioni test **nije obavljen**; interni pregled ga ne zamenjuje.

---

## 12. Česti problemi

| Simptom | Uzrok i rešenje |
|---|---|
| `npm.ps1 cannot be loaded` na Windowsu | Koristi `npm.cmd` umesto `npm`. |
| `Seed odbijen` | Nedostaje `ALLOW_DESTRUCTIVE_SEED=1` ili je `SEED_PASSWORD` kraći od 12 znakova. |
| `pg_dump nije pronađen` | Dodaj `C:\Program Files\PostgreSQL\17\bin` u PATH ili postavi `PG_DUMP`. |
| `EADDRINUSE :3000` | Drugi proces koristi port 3000; promeni port ili zaustavi stari server. |
| Prijava radi na HTTP-u, ali ne preko Caddyja | Proveri `APP_URL`, `TRUST_PROXY=1` i da kolačići nisu `Secure` bez HTTPS-a. `LAN_DEMO=1` nije rešenje za produkciju. |
| Admin/bibliotekar ne može da radi, a nema 2FA | To je očekivano u produkciji; otvori `/dvofaktorska`, potvrdi lozinkom i uključi 2FA. |
| Telefon ne vidi LAN demo | Proveri firewall, koristi `http://IP:3000`, isključi prisilni HTTPS u browseru. |
| `health` vraća `degraded` | Proveri `DATABASE_URL`, da li je Postgres pokrenut i da li `sb_app` ima pristup bazi. |
| Greška pri migraciji „role already exists“ | Skripta za bazu se pokreće samo jednom; nastavi sa `npm run db:migrate`. |
| `next start` piše upozorenje o `standalone` | Poznato upozorenje; `npm start` i E2E rade. Za minimalni server koristi `node .next/standalone/server.js` uz eksportovani env i kopirane `public`/`.next/static`. |

---

## 13. Više detalja

- [`docs/pokretanje-windows.md`](pokretanje-windows.md) – kompletan Windows produkcijski put, NSSM, Caddy, Task Scheduler, go-live checklista.
- [`docs/deploy.md`](deploy.md) – DNS, cron, backup i Docker/VPS varijanta.
- [`docs/runbook-oporavak.md`](runbook-oporavak.md) – oporavak i probni restore.
- [`docs/korisnicko-uputstvo.md`](korisnicko-uputstvo.md) – rad bibliotekara i nastavnika.
- [`README.md`](../README.md) – funkcionalnosti, RBAC i testni nalozi.
