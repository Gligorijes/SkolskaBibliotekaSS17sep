# Školska biblioteka – Srednja škola „17. septembar“, Lajkovac

Kompletan web sistem za upravljanje školskom bibliotekom (katalog, pozajmice, rezervacije, korisnici, prelazak školske godine i dokumentacija usklađenosti).

- Adresa škole: Vuka Karadžića 19, 14224 Lajkovac
- Telefon: +381 (14) 3431-145 · e-pošta: skolalajkovac@gmail.com
- Veb: https://tehnika.edu.rs/ · Instagram: @srednjaskolalajkovac · Facebook/Twitter: ss17septembar

## Tehnologije

- **Frontend i backend:** Next.js 16.4.6 (App Router, Turbopack) + TypeScript, React 19
- **Baza:** PostgreSQL 17 + Drizzle ORM (migracije i seed)
- **Autentikacija:** JWT (EdDSA, httpOnly kolačići, rotacija refresh tokena, reuse detekcija), argon2id, TOTP 2FA
- **UI:** Tailwind CSS + komponente po stilu shadcn/ui, responzivan dizajn (360px+), PWA manifest
- **Ostalo:** Zod, Nodemailer/SMTP, Vitest, Playwright, Docker

## Uloge i ovlašćenja (RBAC)

- **Učenik** – katalog, svoje pozajmice/rezervacije, predlog nabavke, profil i „Moji podaci“, zahtev za izmenu ličnih podataka (stupi na snagu tek po odobrenju)
- **Nastavnik** – kao učenik + duži rok/veći broj knjiga i preporuka lektire (bez uvida u tuđe istorije)
- **Bibliotekar** – izdavanje i razduženje, ručno upravljanje fondom (unos/izmena/primerci/statusi), korisnici, kašnjenja, uvoz/izvoz, izveštaji, pregled i odobravanje zahteva za izmenu podataka (uz step-up)
- **Administrator** – sve bibliotekarske radnje + podešavanja, prelazak godine (dry run/undo 24h), audit log, incidenti, zahtevi lica, retencija

Autorizacija se proverava **isključivo na serveru** (API rute i server komponente); UI samo sakriva nedozvoljene akcije.

## Funkcionalnosti

- **Katalog:** knjiga i primerak odvojeni entiteti, inventarni broj i barkod/QR, pretraga tolerantna na greške i ćirilica/latinica (`pg_trgm`), filteri, paginacija, ISBN autopopunjavanje, uvoz CSV/XLSX sa pregledom, štampa nalepnica (PDF), otpis uz čuvanje istorije. Fond se podrazumevano ne seeduje – knjige ručno unosi bibliotekar/administrator.
- **Ručno upravljanje fondom** (`/bibliotekar/knjige`, admin i bibliotekar): unos nove knjige (i po ISBN-u), izmena podataka, dodavanje fizičkih primeraka, promena statusa primerka, otpis (soft delete) i trajno brisanje knjige. Pražnjenje celog fonda traži step-up i kucanu potvrdu `OBRIŠI SVE`; jednokratni reset se može uraditi i skriptom `npm run db:purge-books -- --force`. Sve purge akcije se evidentiraju u audit logu (`book.purged` / `fond.purged`).
- **Pozajmice:** izdavanje i razduženje skeniranjem (kamera ili USB čitač), rezervacije sa redom čekanja, produženje (prema pravilima), podsetnici 2 dana pre/dan isteka/kašnjenje, blokada pri kašnjenju (podesivo).
- **Promena ličnih podataka** (`/profil` → „Promena ličnih podataka“, `/bibliotekar/zahtevi`): učenici i nastavnici traže izmenu imena, prezimena, razreda ili odeljenja. Zahtev se evidentira u bazi sa audit zapisom, ali se podaci **ne menjaju odmah** – izmenu primenjuje bibliotekar (ili administrator) tek po odobrenju, uz step-up potvrdu. Email, članski broj i uloga su zaključani i njih menja škola. Odbijeno je samoodobrenje sopstvenog zahteva; stroga `zod` `.strict()` šema sprečava izmenu neovlašćenih polja. Odluka upisuje `profile_change.approved` / `profile_change.rejected` u neizmenjiv audit log.
- **Školske godine:** prelazak učenika uz podršku trajanja profila (Bravar-zavarivač 3 godine, ostali 4), pregled pre potvrde, undo 24h i audit; arhiviranje maturanata tek posle razduženja.
- **Pismo i lokalizacija:** prekidač ćirilica/latinica (pamćenje), datumi `DD.MM.YYYY.`, zona `Europe/Belgrade`.
- **Bezbednost i privatnost:** minimalizacija podataka (bez JMBG/adrese/telefona roditelja), CSP sa nonce-om, sigurni headeri, CSRF zaštita OAuth toka, rate limiting, step-up potvrda za osetljive operacije, hešovan IP u auditu, SSRF zaštita za spoljne URL-ove, zaštita od CSV formula injection.
- **Lako korišćenje:** dugme „A+“ u zaglavlju uvećava tekst i dodirne zone na celom sajtu; izbor se pamti u kolačiću. Panel bibliotekara ima korake 1–4 i stranicu `/bibliotekar/pomoc` sa uputstvom.
- **Nadzor:** `GET /api/health` proverava aplikaciju i bazu; svaki odgovor ima `x-request-id` zaglavlje, a greške se upisuju kao struktuirani JSON log.

## Šta se dobija kloniranjem repozitorijuma

Git sadrži izvorni kod, šeme baze i migracije, seed skriptu, šablon za uvoz knjiga (`templates/import-knjiga.csv`) i dokumentaciju. **Ne sadrži `.env.local`, lozinke, sadržaj baze ni rezervne kopije** – oni su namerno ignorirani.

Novo okruženje se priprema ovim redosledom: baza/role → `.env.local` → `npm.cmd install` → `npm.cmd run db:migrate` → `npm.cmd run db:seed` → uvoz fonda. `db:seed` kreira probne korisnike i podešavanja, ne prave knjige; detalji su u `docs/priprema-podataka.md`.

## Instalacija (razvojno okruženje)

### Preduslovi
- Node.js LTS (≥ 20.11), npm
- PostgreSQL 17
- Git

### 1. Baza podataka

Kao PostgreSQL superuser kreirati bazu i role (lozinke promeniti):

```powershell
psql -U postgres -f scripts/postgres-local-setup.sql
```

Skripta kreira bazu `biblioteka_dev`, role `sb_migrate` (DDL/migracije) i `sb_app` (DML bez `UPDATE/DELETE` nad `audit_logs`). Na Windows-u `psql` je obično u `C:\Program Files\PostgreSQL\17\bin\`.

### 2. Konfiguracija

```powershell
copy .env.example .env.local
```

Popuniti `.env.local` (baza, JWT ključevi, `FIELD_ENCRYPTION_KEY`, `IP_HASH_SECRET`, po potrebi SMTP i Google). Primer generisanja tajni:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
node -e "const {generateKeyPairSync}=require('crypto');const k=generateKeyPairSync('ed25519');console.log(k.privateKey.export({type:'pkcs8',format:'pem'}).replace(/\n/g,'\\n'));console.log(k.publicKey.export({type:'spki',format:'pem'}).replace(/\n/g,'\\n'))"
```

### 3. Zavisnosti, migracije i probni podaci

```powershell
npm.cmd install
npm.cmd run db:migrate
npm.cmd run db:seed
```

`db:seed` kreira korisnike i podešavanja, ali **ne unosi probne knjige** – fond popunjava bibliotekar ručno preko `/bibliotekar/knjige` (ili administrator). Stari demo scenario (50 knjiga, primerci, pozajmice, rezervacije, obavezna lektira) uključuje se eksplicitno:

```powershell
$env:SEED_DEMO_BOOKS = "1"; npm.cmd run db:seed
```

Za jednokratno pražnjenje celog fonda (knjige, primerci, pozajmice, rezervacije, lektira, tagovi; korisnici i audit ostaju):

```powershell
npm.cmd run db:purge-books -- --force
```

Skripta bez `--force` odbija da radi. Ista logika dostupna je i u UI-ju (dugme „Isprazni fond“ sa step-up potvrdom i kucanjem `OBRIŠI SVE`).

Pre prvog uvoza ili veće izmene napravite rezervnu kopiju:

```powershell
npm.cmd run db:backup
```

Kopija ide u `backups/` (ignorirano od gita). Procedura pripreme i provere: `docs/priprema-podataka.md`, oporavak: `docs/runbook-oporavak.md`.

Na Windows PowerShell-u koristiti `npm.cmd` (execution policy može blokirati `npm.ps1`).

### 4. Pokretanje

```powershell
npm.cmd run dev
```

Aplikacija: http://localhost:3000

Provera: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` (34/34), `npm.cmd audit --omit=dev` (0 produkcijskih ranjivosti), `npm.cmd run build`, `npm.cmd run test:e2e` (uz pokrenut server; 12/12 testova – katalog, prijava, responzivnost, vidljivost ulaza, članska kartica, ručno upravljanje fondom i tok zahteva za izmenu podataka). E2E testovi sami kreiraju i uklanjaju svoje knjige, pa rade i na praznom fondu; test promene podataka vraća originalne vrednosti korisnika.

### 5. Automatska provera (CI)

`.github/workflows/ci.yml` na svaki push na `main` i na pull request pokreće: `typecheck`, `lint`, `npm audit --omit=dev` (bezbednosni gate za produkcijske zavisnosti), unit testove, migracije i seed na privremenoj PostgreSQL bazi, `build` i Playwright E2E. Ako E2E padne, izveštaj se čuva kao artefakt (`playwright-report`).

Isti spisak se može pustiti lokalno:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

### Testiranje sa telefona na istoj mreži (LAN)

U produkcijskom buildu kolačići su `Secure` (`__Host-`), pa prijava preko običnog HTTP-a ne radi. Za lokalnu demonstraciju pokrenuti server preko pomoćne skripte:

```powershell
npm.cmd run start:lan            # port 3000
npm.cmd run start:lan -- --port 3001
npm.cmd run start:lan -- --qr    # ispiše i QR kod u terminalu
```

Skripta postavlja `LAN_DEMO=1`, ispiše `localhost` i LAN adrese (npr. `http://<IP-računara>:3000`) i zahteva da build već postoji (`npm.cmd run build`).

- Sajt je dostupan na `http://<IP-računara>:3000` (IP se prikaže u `next start` izlazu kao „Network").
- `LAN_DEMO=1` isključuje `Secure`/`__Host-` kolačiće i `upgrade-insecure-requests` **samo za taj proces**; ne koristiti u produkciji.
- Windows firewall mora da dozvoli dolazni TCP 3000, ograničeno na lokalnu mrežu:

  ```powershell
  New-NetFirewallRule -DisplayName "Skolska biblioteka (LAN TCP 3000)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -RemoteAddress LocalSubnet -Profile Any
  ```

- PWA instalacija i service worker rade samo preko HTTPS-a (ili `localhost`-a), ne preko LAN HTTP-a.
- Ako telefon prijavi `ERR_TOO_MANY_RETRIES` ili „site can't be reached", proveriti da browser ne prebacuje na HTTPS:
  - Brave: Settings → Shields → isključiti „Always use secure connections" (HTTPS by Default), ili otvoriti u Chrome-u/Samsung Internet-u.
  - URL uvek upisati sa `http://` (npr. `http://<IP-računara>:3000`), nikada `https://`.

### Testni nalozi (seed)

Lozinka za sve: `Biblioteka2026!`
- Administratori: `admin@biblioteka.ss17sep.edu.rs`, `admin2@biblioteka.ss17sep.edu.rs`
- Bibliotekar: `bibliotekar@biblioteka.ss17sep.edu.rs`
- Nastavnici: `nastavnik1@biblioteka.ss17sep.edu.rs`, `nastavnik2@biblioteka.ss17sep.edu.rs`
- Učenici: `ucenik1@skola.ss17sep.edu.rs` … `ucenik30@skola.ss17sep.edu.rs`

## Produkcija i Docker

Kompletan stack: PostgreSQL + Next.js + Caddy (HTTPS) + cron + automatski backup.

```powershell
copy .env.example .env.local
# Popuniti tajne i Docker promenljive:
# POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD, APP_DOMAIN, ACME_EMAIL, APP_URL, CRON_SECRET.
docker compose --env-file .env.local up -d --build
```

Migracije se primenjuju automatski kroz jednokratni `migrate` servis (dodeljuje i prava aplikacionoj roli). Aplikacija nije javno izložena na portu 3000 – saobraćaj ide kroz Caddy, koji izdaje Let's Encrypt sertifikat.

Detalji (DNS zapisi, varijante hostinga, cron, backup i probni restore): `docs/deploy.md`.

### Zakazani poslovi (cron)

Endpoint `/api/cron` pokreće podsetnike, istek rezervacija, obradu/red čišćenje mejlova i retenciju tokena/sesija. Zahteva zaglavlje `Authorization: Bearer <CRON_SECRET>`.

`cron` servis u `docker-compose.yml` poziva ga svakih 15 minuta, a retenciju (`?retentionDays=1825`) jednom dnevno. Bez Docker-a koristiti crontab/Task Scheduler (primer u `docs/deploy.md`).

## Uputstvo za bibliotekara (sažetak)

1. **Prijava:** otvoriti `/prijava` i uneti nalog. Pri prvoj prijavi obavezna je promena lozinke; za bibliotekara je obavezna 2FA.
2. **Izdavanje:** Panel → „Brze akcije“ ili skener → skenirati QR/barkod članske karte, pa barkod primerka. Sistem proverava kašnjenja, maksimum i rezervacije.
3. **Razduženje:** skenirati barkod primerka ili uneti ručno; ako knjigu čeka neko u rezervaciji, prelazi u status „spremna za preuzimanje“.
4. **Upravljanje fondom:** Panel → „Upravljanje fondom“ (`/bibliotekar/knjige`). Tu se ručno dodaje knjiga (po potrebi „Popuni“ po ISBN-u), menjaju podaci, dodaju primerci i menjaju statusi primeraka. Dugme „Obriši“ trajno briše knjigu i traži step-up potvrdu; otpis koji čuva istoriju ostaje dostupan preko `DELETE /api/books/[id]`. „Isprazni fond“ briše sve uz step-up i kucanje `OBRIŠI SVE`. Nalepnice sa QR kodom štampaju se sa stranice knjige u katalogu.
5. **Uvoz:** Administracija/Bibliotekar → Uvoz → pregled CSV/XLSX → potvrda identiteta → upis. Izvoz kataloga je dostupan kao CSV.
6. **Kašnjenja i izveštaji:** u panelu i na stranici „Kašnjenja“/„Izveštaji“; podsetnici se šalju automatski (SMTP mora biti podešen).
7. **Pomoć i veći prikaz:** ikona `?` u zaglavlju vodi na `/bibliotekar/pomoc`, a dugme „A+“ uvećava tekst i dugmad. Katalog može da sačuva aktivne filtere dugmetom „Sačuvaj“ i vrati ih preko „Moji filteri“.

## ZZPL i bezbednost (ASVS L2 orijentisano)

- Klasifikacija, politika privatnosti, DPIA nacrt, evidencija obrade i prava lica: `docs/`.
- Audit log je neizmenjiv za aplikacionog korisnika; pretraga tuđih profila se evidentira.
- Step-up potvrda je obavezna za prelazak godine, promenu podešavanja, retenciju/anonimizaciju, uvoz i brisanje iz fonda (pojedinačno i celog fonda).
- Tajne su u `.env` (bez commitovanja); transport mora biti HTTPS; kolačići su httpOnly/SameSite.

Poznata ograničenja i rizici: `docs/poznata-ogranicenja-i-rizici.md`. Pregled bezbednosti: `docs/izvestaj-bezbednosnog-pregleda.md`. Oporavak: `docs/runbook-oporavak.md`.
