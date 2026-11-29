# Prvo zvanično pokretanje na lokalnom Windows računaru

Postupak za produkcijski rad na računaru u školi (**bez Docker-a**): Node.js 22 +
PostgreSQL 17 + Caddy kao HTTPS proxy. Podaci ostaju na školskom računaru.
Za VPS/Docker varijantu vidi `docs/deploy.md`.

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
git checkout v1.0.0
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
npm.cmd start
```

Za trajan rad preko NSSM-a:

```powershell
nssm install SkolskaBiblioteka "C:\Program Files\nodejs\node.exe" `
  "C:\opt\biblioteka\node_modules\next\dist\bin\next start"
nssm set SkolskaBiblioteka AppDirectory "C:\opt\biblioteka"
nssm set SkolskaBiblioteka Start SERVICE_AUTO_START
nssm start SkolskaBiblioteka
```

Next.js čita `.env.local` iz radnog direktorijuma, pa `AppDirectory` mora biti
koren projekta. Isto se može uraditi i za Caddy.

## 8. Zakazani poslovi (Task Scheduler)

`/api/cron` zahteva `Authorization: Bearer <CRON_SECRET>`.

- **Svakih 15 minuta** — podsetnici, istek rezervacija, red mejlova:

```powershell
powershell.exe -NoProfile -Command "Invoke-WebRequest -UseBasicParsing -Headers @{Authorization='Bearer <CRON_SECRET>'} https://biblioteka.local/api/cron | Out-Null"
```

- **Dnevno u 03:00** — retencija i anonimizacija:

```powershell
powershell.exe -NoProfile -Command "Invoke-WebRequest -UseBasicParsing -Headers @{Authorization='Bearer <CRON_SECRET>'} 'https://biblioteka.local/api/cron?retentionDays=365' | Out-Null"
```

- **Dnevno u 02:30** — rezervna kopija (čuva se u `C:\opt\biblioteka\backups`, 35 dana):

```powershell
powershell.exe -NoProfile -Command "cd 'C:\opt\biblioteka'; npm.cmd run db:backup"
```

`db:backup` pravi `pg_dump -Fc`, proverava ga `pg_restore --list` i upisuje
SHA-256 otisak. Rotaciju i mesečni probni restore vidi u `docs/runbook-oporavak.md`.

## 9. Provera pre puštanja učenicima

- [ ] `https://biblioteka.local/api/health` vraća `status: "ok"` (ne `degraded`).
- [ ] Prijava radi; u DevToolsu kolačići `access_token`/`refresh_token` imaju
      `Secure`, `HttpOnly`, `SameSite=Lax` i `__Host-` prefiks.
- [ ] Odgovor sadrži `Content-Security-Policy` sa `nonce-`; nema inline stilova.
- [ ] HTTP se preusmerava na HTTPS; port 3000 nije dostupan sa mreže.
- [ ] Prijava, 2FA, katalog, brzo izdavanje i razduženje rade na pravom računaru.
- [ ] QR kod članske karte štampa se na beloj pozadini i skenira se na telefonu.
- [ ] `/api/cron` sa tokenom vraća `ok: true`; Task Scheduler evidencija pokazuje
      poslednja tri izvršavanja.
- [ ] Napravljena je rezervna kopija i probni restore na odvojenoj bazi.
- [ ] Probni učenici su povučeni/zamenjeni; lozinke osoblja promenjene.
- [ ] `LAN_DEMO` je `0`; `.env.local` nije u gitu i ima ograničena prava.

## 10. Potvrde koje daje škola

Hosting je lokalni računar u školi — ostaje da se potvrde: ime računara/domen,
kontakt odgovornog lica i DPO-a, da li se koriste SMTP i Google prijava, i odluka
o eksternom penetracionom testu (`docs/deploy.md` §8). Odluka o retenciji je
doneta: 12 meseci lični podaci i rezervacije, 24 meseca audit, 35 dana backupi.
