# Prvo zvanično pokretanje na lokalnom Windows računaru

Postupak za produkcijski rad na računaru u školi (**bez Docker-a**): Node.js 22 +
PostgreSQL 17 + Caddy kao HTTPS proxy. Podaci ostaju na školskom računaru.
Ovo je **primarni i potvrđeni put** za izdanje 1.0. Docker/Compose varijanta iz
`docs/deploy.md` je alternativa za eventualni VPS u Srbiji/EU ili za testiranje.

> **Važno:** u produkciji se **ne koristi** `LAN_DEMO=1`. Kolačići su tada
> `Secure` sa `__Host-` prefiksom, što zahteva HTTPS. Zato Caddy nije opcija,
> već obavezan deo lokalne instalacije.

## 1. Preduslovi

- Windows 10/11 sa administratorskim pristupom, stabilna mreža i ime računara
  vidljivo učenicima (npr. `biblioteka.local`).
- [Node.js 22 LTS](https://nodejs.org/) (provera: `node -v`).
- [PostgreSQL 17](https://www.postgresql.org/download/windows/) (`C:\Program Files\PostgreSQL\17\bin`).
- [Git for Windows](https://git-scm.com/download/win).
- [Caddy for Windows](https://caddyserver.com/api/download?os=windows&arch=amd64) — jedan `.exe`.
- Opciono [NSSM](https://nssm.cc/) da se aplikacija i Caddy pokreću kao Windows servisi.

## 2. Preuzimanje koda

```powershell
mkdir C:\opt\biblioteka
cd C:\opt\biblioteka
git clone https://github.com/Gligorijes/SkolskaBibliotekaSS17sep.git .
git checkout v1.6.0
npm.cmd ci
```

`npm.cmd ci` (ne `npm install`) garantuje verzije iz `package-lock.json`.

## 3. Baza podataka

Pokrenuti kao PostgreSQL superuser, sa **sopstvenim, jakim lozinkama** (različite
od svih ostalih tajni). Lozinke se nigde ne upisuju u repozitorijum.

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres `
  -v mig_pw="JakaMigracionaLozinka" `
  -v app_pw="JakaAplikacionaLozinka" `
  -f scripts\postgres-windows-setup.sql
```

Skripta pravi bazu `biblioteka`, role `sb_migrate` (DDL, samo za migracije) i
`sb_app` (DML). `sb_app` nema `UPDATE/DELETE` nad `audit_logs` — to se oduzima
posle migracija u `db/migrate.ts`.

## 4. Konfiguracija

Ako već postoji `.env.local` od prethodnog testiranja, preimenovati ga/izbrisati,
pa generisati produkcijski:

```powershell
node scripts\generate-env.mjs --production
```

Otvoriti `.env.local` i popuniti:

- `DATABASE_URL` — lozinka `sb_app` mora da se poklapa sa `app_pw` iz koraka 3;
- `DATABASE_URL_MIGRATIONS` — lozinka `sb_migrate` mora da se poklapa sa `mig_pw`;
- `APP_URL` — `https://biblioteka.local` (ili stvarni domen), **mora** da počinje
  sa `https://` i da se poklapa sa imenom u Caddy konfiguraciji;
- `CRON_SECRET`, `JWT_*`, `FIELD_ENCRYPTION_KEY`, `IP_HASH_SECRET` — već su
  generisani; čuvati ih u tajnom dosijeu škole;
- `SMTP_*` i `GOOGLE_*` — samo ako se zaista koriste (inače system radi bez njih,
  poruke ostaju u redu mejlova).

`TRUST_PROXY=1` je opravdan **samo** zato što Caddy radi na istom računaru i
prepisuje `X-Forwarded-For`. `LAN_DEMO` ostaje `0`.

## 5. Migracije i prvi nalozi

```powershell
npm.cmd run db:migrate
```

Samo na **sveže kreiranoj** bazi, jednom:

```powershell
$env:ALLOW_DESTRUCTIVE_SEED = "1"
$env:SEED_PASSWORD = "JakaLozinkaZaSeed"
npm.cmd run db:seed
Remove-Item Env:ALLOW_DESTRUCTIVE_SEED, Env:SEED_PASSWORD
```

`db:seed` briše tabele — **nikad ga ne pokretati nad bazom sa stvarnim podacima**.
Pri prvoj prijavi svaki nalog mora da promeni lozinku, a za bibliotekara je
obavezna 2FA. Seed pravi i 30 probnih učenika: pre puštanja u rad ih treba
označiti kao povučene (`withdrawn`) ili zameniti stvarnim učenicima, a lozinke
svih naloga osoblja odmah promeniti.

## 6. HTTPS (Caddy)

### Varijanta A — javni domen škole (preporučeno)

Ako `biblioteka.skola.edu.rs` javno pokazuje na ovaj računar, kopirati
`deploy\Caddyfile.windows` u folder sa `caddy.exe` i postaviti promenljive
`APP_DOMAIN` i `ACME_EMAIL` za Caddy proces. Caddy sam izdaje Let's Encrypt sertifikat.

### Varijanta B — samo lokalna mreža, bez javnog DNS-a

Koristiti `deploy\Caddyfile.windows-local` (`tls internal`). Caddy izdaje
sertifikat sopstvenim lokalnim CA-om. Koren sertifikata se nalazi u
`%APPDATA%\Caddy\pki\authorities\local\certificates\` i mora se instalirati u
„Trusted Root Certification Authority“ na računarima učenika (najlakše preko
grupne politike). Bez toga će browser prikazati upozorenje, a PWA instalacija
neće raditi.

Pokretanje (ili preko NSSM-a kao servis):

```powershell
cd C:\Caddy
.\caddy.exe run --config Caddyfile.windows-local
```

Port 3000 **ne sme** biti otvoren za mrežu — saobraćaj ide samo kroz Caddy.

```powershell
New-NetFirewallRule -DisplayName "Školska biblioteka HTTPS" -Direction Inbound `
  -Action Allow -Protocol TCP -LocalPort 443 -RemoteAddress LocalSubnet -Profile Private
New-NetFirewallRule -DisplayName "Školska biblioteka HTTP" -Direction Inbound `
  -Action Allow -Protocol TCP -LocalPort 80 -RemoteAddress LocalSubnet -Profile Private
```

## 7. Pokretanje aplikacije

```powershell
cd C:\opt\biblioteka
npm.cmd run build
npm.cmd start -- -H 127.0.0.1
```

Aplikacija služi samo na `127.0.0.1:3000`; sav spoljašnji saobraćaj ide kroz
Caddy na 443. `-H 127.0.0.1` sprečava da se produkcijski server izloži na LAN
adresi (gde bi kolačići `Secure` bez HTTPS-a bili neupotrebljivi).

Za trajan rad preko NSSM-a — **put do `next` CLI-ja i argument `start` se
prosleđuju odvojeno** (ako se upišu kao jedan argument, Node javlja
`MODULE_NOT_FOUND`):

```powershell
$nodeExe = "C:\Program Files\nodejs\node.exe"
$nextCli = "C:\opt\biblioteka\node_modules\next\dist\bin\next"
nssm install SkolskaBiblioteka $nodeExe $nextCli
nssm set SkolskaBiblioteka AppParameters "start -H 127.0.0.1 -p 3000"
nssm set SkolskaBiblioteka AppDirectory "C:\opt\biblioteka"
nssm set SkolskaBiblioteka Start SERVICE_AUTO_START
nssm start SkolskaBiblioteka
```

Next.js čita `.env.local` iz radnog direktorijuma, pa `AppDirectory` mora biti
koren projekta. Isto se može uraditi i za Caddy (`AppDirectory` = folder sa
`caddy.exe`, `AppParameters` = `run --config Caddyfile.windows-local`).

## 8. Zakazani poslovi (Task Scheduler)

`/api/cron` je samo POST (GET → 405) i zahteva `Authorization: Bearer <CRON_SECRET>`; način
čuvanja tokena se menja – **tajna se nikad ne upisuje u Task Scheduler komandu**
(izlog Task Scheduler-a i izvoz zadatka su čitljivi običnim korisnicima).

1. Napraviti dosije i fajl sa tajnom, sa minimalnim ACL-om. U primeru zadatke
   pokreće `SYSTEM`; ako koristiš sopstveni servisni nalog, dodaj samo njega:

   ```powershell
   New-Item -ItemType Directory -Force -Path 'C:\ProgramData\SkolskaBiblioteka' | Out-Null
   $line = Select-String -LiteralPath 'C:\opt\biblioteka\.env.local' -Pattern '^CRON_SECRET=(.*)$' | Select-Object -First 1
   if (-not $line) { throw 'CRON_SECRET nije pronađen u .env.local' }
   Set-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -NoNewline -Value $line.Matches[0].Groups[1].Value.Trim().Trim('"', "'")
   icacls 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' /inheritance:r /grant:r '*S-1-5-18:F'
   ```

   (`*S-1-5-18` je `SYSTEM`. Ako zadatak pokreće drugi nalog, dodaj njegov SID
   umesto/systemski pored ovog; ukloni nasleđena prava groups `Users`.)

2. U Task Scheduleru kao **Program** uneti `powershell.exe`, a u
   **Add arguments** jednu od sledećih linija. Token se čita iz fajla tek pri
   izvršavanju:

   - **Svakih 15 minuta** — podsetnici, istek rezervacija, red mejlova:

     ```text
     -NoProfile -Command "$s=(Get-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -Raw).Trim(); Invoke-WebRequest -Method Post -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $s) } 'https://biblioteka.local/api/cron' | Out-Null"
     ```

   - **Dnevno u 03:00** — retencija i anonimizacija:

     ```text
     -NoProfile -Command "$s=(Get-Content -LiteralPath 'C:\ProgramData\SkolskaBiblioteka\cron-secret.txt' -Raw).Trim(); Invoke-WebRequest -Method Post -UseBasicParsing -Headers @{ Authorization = ('Bearer ' + $s) } 'https://biblioteka.local/api/cron?retentionDays=365' | Out-Null"
     ```

   - **Dnevno u 02:30** — rezervna kopija (čuva se u `C:\opt\biblioteka\backups`, rotacija 35 dana):

     ```text
     -NoProfile -Command "Set-Location 'C:\opt\biblioteka'; npm.cmd run db:backup"
     ```

   Preporučeno je i dodatno mrežno ograničenje `/api/cron` u Caddyiju
   (komentarisani primer u `deploy\Caddyfile.windows-local`); Bearer autentikacija
   ostaje obavezna.

`db:backup` pravi `backups\backup_YYYY-MM-DD.dump` (ako fajl već postoji, dodaje
`-HHMMSS`), proverava ga `pg_restore --list`, upisuje `.sha256` i briše
`backup_*.dump` starije od `BACKUP_RETENTION_DAYS` (podrazumevano 35). Rotaciju i
mesečni probni restore vidi u `docs/runbook-oporavak.md`.

## 9. Provera pre puštanja učenicima

- [ ] `https://biblioteka.local/api/health` vraća `status: "ok"` (ne `degraded`).
- [ ] Prijava radi; u DevToolsu kolačići `access_token`/`refresh_token` imaju
      `Secure`, `HttpOnly`, `SameSite=Lax` i `__Host-` prefiks.
- [ ] Odgovor sadrži `Content-Security-Policy` sa `nonce-`; nema inline stilova.
- [ ] HTTP se preusmerava na HTTPS; port 3000 nije dostupan sa mreže.
- [ ] Prijava, 2FA, katalog, brzo izdavanje i razduženje rade na pravom računaru.
- [ ] QR kod članske karte štampa se na beloj pozadini i skenira se na telefonu.
- [ ] `/api/cron` sa tokenom iz ACL-ograničenog fajla vraća `ok: true`; Task
      Scheduler evidencija pokazuje poslednja tri izvršavanja, a u definiciji
      zadatka nema literalnog tokena.
- [ ] Napravljena je rezervna kopija i probni restore na odvojenoj bazi.
- [ ] Probni učenici su povučeni/zamenjeni; lozinke osoblja promenjene.
- [ ] `LAN_DEMO` je `0`; `.env.local` i `cron-secret.txt` nisu u gitu i imaju
      ograničena prava; server sluša samo na `127.0.0.1`.

## 10. Potvrde koje daje škola

Hosting je **potvrđeno lokalni Windows računar u školi** (Docker varijanta iz
`docs/deploy.md` je alternativa, ne podrazumevani put). Ostaje da se potvrde:
ime računara/domen (`biblioteka.local` ili javni domen škole), kontakt
odgovornog lica i DPO-a, da li se koristi SMTP, i odluka
o eksternom penetracionom testu (koji do sada **nije** obavljen). Odluka o
retenciji je doneta: 12 meseci lični podaci i rezervacije, 24 meseca audit,
35 dana backupi.
