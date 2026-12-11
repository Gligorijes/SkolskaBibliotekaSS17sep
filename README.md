# Školska biblioteka – Srednja škola „17. septembar“, Lajkovac

> ⚠ **Važno: 2FA i step-up potvrda su trenutno isključene** (vidi odeljak [Status 2FA i step-up](#status-2fa-i-step-up) na dnu README-a).

Kompletan web sistem za upravljanje školskom bibliotekom (katalog, pozajmice, rezervacije, korisnici, prelazak školske godine i dokumentacija usklađenosti).

- Adresa škole: Vuka Karadžića 19, 14224 Lajkovac
- Telefon: +381 (14) 3431-145 · e-pošta: skolalajkovac@gmail.com
- Veb: https://tehnika.edu.rs/ · Instagram: @srednjaskolalajkovac · Facebook/Twitter: ss17septembar

## Tehnologije

- **Frontend i backend:** Next.js 16.4.6 (App Router, Turbopack) + TypeScript, React 19
- **Baza:** PostgreSQL 17 + Drizzle ORM (migracije i seed)
- **Autentikacija:** JWT (EdDSA, httpOnly kolačići, rotacija refresh tokena u transakciji sa novim ID sesije, reuse detekcija, provera revokacije sesije pri svakom zahtevu, heševi tokena razdvojeni po domenu: `ip`/`token`/`stepup`/`csrf` iz iste tajne, uz čitljivost legacy heševa), argon2id, TOTP 2FA (zaštita od ponovne upotrebe koraka, rezervni kodovi se troše atomički)
- **UI:** Tailwind CSS + komponente po stilu shadcn/ui, responzivan dizajn (360px+), PWA manifest
- **Ostalo:** Zod, Nodemailer/SMTP, Vitest, Playwright, Docker

## Uloge i ovlašćenja (RBAC)

- **Učenik** – katalog, svoje pozajmice/rezervacije, predlog nabavke, profil i „Moji podaci“, zahtev za izmenu ličnih podataka (stupi na snagu tek po odobrenju)
- **Nastavnik** – kao učenik + duži rok/veći broj knjiga i preporuka lektire (bez uvida u tuđe istorije)
- **Bibliotekar** – izdavanje i razduženje, ručno upravljanje fondom (unos/izmena/primerci/statusi), korisnici, kašnjenja, uvoz/izvoz, izveštaji, pregled i odobravanje zahteva za izmenu podataka (uz step-up)
- **Administrator** – sve bibliotekarske radnje + podešavanja, prelazak godine (dry run/undo 24h), audit log, incidenti, zahtevi lica, retencija

Autorizacija se proverava **isključivo na serveru** (API rute i server komponente); UI samo sakriva nedozvoljene akcije.

## Funkcionalnosti

- **Katalog:** knjiga i primerak odvojeni entiteti, inventarni broj i barkod/QR, pretraga tolerantna na greške i ćirilica/latinica (`pg_trgm`), filteri, paginacija, ISBN autopopunjavanje, uvoz CSV/XLSX sa pregledom, štampa nalepnica (PDF), otpis uz čuvanje istorije. Fond se podrazumevano ne seeduje – knjige ručno unosi bibliotekar/administrator. Filteri „dostupno“ i „u čitanju“ primenjuju se pre paginacije i brojanja, pa broj rezultata odgovara prikazanom fondu; pretraga koristi GIN FTS indeks (`books_search_fts_idx`) uz `pg_trgm` podršku za pretragu sa greškama.
- **Ručno upravljanje fondom** (`/bibliotekar/knjige`, admin i bibliotekar): unos nove knjige (i po ISBN-u), izmena podataka, dodavanje fizičkih primeraka, promena statusa primerka, otpis (soft delete) i trajno brisanje knjige. Pražnjenje celog fonda traži step-up i kucanu potvrdu `OBRIŠI SVE`; jednokratni reset se može uraditi i skriptom `npm run db:purge-books -- --force`. Sve purge akcije se evidentiraju u audit logu (`book.purged` / `fond.purged`).
- **Pozajmice:** izdavanje i razduženje skeniranjem (kamera ili USB čitač), rezervacije sa redom čekanja, produženje (prema pravilima), podsetnici 2 dana pre/dan isteka/kašnjenje, blokada pri kašnjenju (podesivo). Izdavanje i rezervacije izvode se transakciono, uz zaključavanje redova baze; jedan primerak može imati samo jednu aktivnu pozajmicu. Rezervacija zadržava određeni primerak (dodeljen `copyId`, status „rezervisana“), a po isteku roka preuzimanja sledeći u redu čekanja se promoviše.
- **Promena ličnih podataka** (`/profil` → „Promena ličnih podataka“, `/bibliotekar/zahtevi`): učenici i nastavnici traže izmenu imena, prezimena, razreda ili odeljenja. Zahtev se evidentira u bazi sa audit zapisom, ali se podaci **ne menjaju odmah** – izmenu primenjuje bibliotekar (ili administrator) tek po odobrenju, uz step-up potvrdu. Email, članski broj i uloga su zaključani i njih menja škola. Odbijeno je samoodobrenje sopstvenog zahteva; stroga `zod` `.strict()` šema sprečava izmenu neovlašćenih polja. Odluka upisuje `profile_change.approved` / `profile_change.rejected` u neizmenjiv audit log.
- **Školske godine:** prelazak učenika uz podršku trajanja profila (Bravar-zavarivač 3 godine, ostali 4), pregled pre potvrde, undo 24h i audit; arhiviranje maturanata tek posle razduženja.
- **Pismo i lokalizacija:** prekidač ćirilica/latinica (pamćenje), datumi `DD.MM.YYYY.`, zona `Europe/Belgrade`.
- **Bezbednost i privatnost:** minimalizacija podataka (bez JMBG/adrese/telefona roditelja), CSP sa nonce-om, sigurni headeri, CSRF zaštita OAuth toka, rate limiting (DB evidencija prijava + proxy-aware IP), jednokratna step-up potvrda u bazi, redakcija ličnih podataka pri upisu u audit (`lib/audit.ts`), ograničenje broja redova uvoza, hešovan IP u auditu, SSRF zaštita za spoljne URL-ove, zaštita od CSV formula injection.
- **Lako korišćenje:** dugme „A+“ u zaglavlju uvećava tekst i dodirne zone na celom sajtu; izbor se pamti u kolačiću. Panel bibliotekara ima korake 1–4 i stranicu `/bibliotekar/pomoc` sa uputstvom.
- **Nadzor:** `GET /api/health` proverava aplikaciju i bazu; svaki odgovor ima `x-request-id` zaglavlje, a greške se upisuju kao struktuirani JSON log.

## Životni ciklus naloga, maturanti i retencija

- Statusi naloga su `active` → `graduate` → `archived` → `anonymized`; dodatni status je `withdrawn` (korisnik je napustio školu).
- Maturanti (`graduate`) mogu da se prijave i da razduže knjige, ali ne mogu da pozajmljuju nove. Posao `archiveGraduates` arhivira ih nakon 90 dana ako nemaju otvorenih pozajmica.
- Autoritativni režim čuvanja: lični podaci učenika anonimizuju se **12 meseci posle arhiviranja** (`retentionDays=365`), zatvorene rezervacije se brišu posle **12 meseci**, audit log posle **24 meseca** (privilegovanom rolom), a backupi se rotiraju u roku od **35 dana**. Nalozi osoblja (administrator i bibliotekar) se nikada ne anonimiziraju.
- Filter „maturanti sa dugom“, PDF potvrda o razduženju, podsetnici u maju/junu za maturante i režim inventure (skener, audit samo za čitanje) uvode se u ovoj fazi; videti `docs/korisnicko-uputstvo.md`.

## Nalozi, pristup i uvoz podataka

- Naloge uspostavlja škola (ručno ili uvozom); nema samostalne registracije, a Google se koristi samo za dohvatanje metapodataka o knjigama po ISBN-u. Dozvoljeni domeni za email i pravila naloga opisani su u `docs/priprema-podataka.md`. Uvoz CSV/XLSX prolazi kroz analizu i pregled pre upisa; upis potvrđuje jednokratna step-up potvrda, a ćelije koje počinju sa `=`, `+`, `-`, `@` sanitizuju se protiv formula injection.
- Postojeći administratorski i bibliotekarski nalozi se **nikada** ne menjaju uvozom, seed skriptom ni alatom za oporavak.
- Step-up potvrda (lozinka ili TOTP) koristi se jednokratno i važi kratko (5 minuta): traži se za upis uvoza, undo, purge, retenciju/anonimizaciju, izmenu podešavanja, prelazak školske godine, odluke o zahtevima za izmenu podataka i isključivanje 2FA.
- Neuspešne prijave ne zaključuju nalog na osnovu predvidivih email adresa; umesto toga primenjuju se ograničenja po IP adresi, po korisniku i po kombinaciji IP/korisnik, uz upozorenja administratore.

## Šta se dobija kloniranjem repozitorijuma

Git sadrži izvorni kod, šeme baze i migracije, seed skriptu, šablon za uvoz knjiga (`templates/import-knjiga.csv`) i dokumentaciju. **Ne sadrži `.env.local`, lozinke, sadržaj baze ni rezervne kopije** – oni su namerno ignorirani.

Novo okruženje se priprema ovim redosledom: baza/role → `.env.local` → `npm.cmd install` → `npm.cmd run db:migrate` → `npm.cmd run db:seed` → uvoz fonda. `db:seed` kreira probne korisnike i podešavanja, ne prave knjige; detalji su u `docs/priprema-podataka.md`. Seed zahteva `ALLOW_DESTRUCTIVE_SEED=1` (briše postojeće tabele) i `SEED_PASSWORD` od najmanje 12 znakova, a `mustChangePassword` je podrazumevano uključen (CI koristi `SEED_MUST_CHANGE_PASSWORD=0` za E2E).

## Prenosivi folder (preporučeno za školu)

Ceo sistem — sajt, baza, Node.js i PostgreSQL — može da radi iz **jednog foldera**, bez instaliranja baze i bez internet veze, i da se prenosi kopiranjem na drugi računar.

1. Jednokratno: dvoklik na `setup.cmd` (folder dobija `vendor\pgsql`, `vendor\node` i bazu u `.data\pg`).
2. Svaki put: dvoklik na `start.cmd` → sajt se otvara na `http://localhost:3000`.
3. Zaustavljanje: `stop.cmd`.
4. Rezervna kopija: `backup.cmd`.

Svi podaci biblioteke su u `.data\pg`, tajne u `.env.local`; oba ostaju u folderu i ne idu u git. Detalji, prelazak na drugi računar i ograničenja: [`docs/prenosivi-folder.md`](docs/prenosivi-folder.md).

## Instalacija (razvojno okruženje)

**Kompletan vodič za bilo koji računar** (Windows/macOS/Linux, minimalne specifikacije, razvoj, LAN demo, produkcija sa HTTPS-om i Docker alternativa): [`docs/vodic-za-pokretanje.md`](docs/vodic-za-pokretanje.md). U nastavku je kratka putanja za razvoj.

### Preduslovi
- Node.js 22 LTS (`package.json` dozvoljava minimum 20.11.0; CI i Docker koriste 22, vidi `.nvmrc`), npm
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

Popuniti `.env.local` (baza, JWT ključevi, `FIELD_ENCRYPTION_KEY`, `IP_HASH_SECRET`, po potrebi SMTP). Primer generisanja tajni:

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

Kopija ide u `backups/` pod predvidivim imenom `backup_YYYY-MM-DD.dump` (uz `-HHMMSS[-N]` ako već postoji), ima `.sha256` otisak i rotira se posle `BACKUP_RETENTION_DAYS` (podrazumevano 35); postojeći fajl se nikad ne prepisuje. Procedura pripreme i provere: `docs/priprema-podataka.md`, oporavak: `docs/runbook-oporavak.md`.

Na Windows PowerShell-u koristiti `npm.cmd` (execution policy može blokirati `npm.ps1`).

### 4. Pokretanje

```powershell
npm.cmd run dev
```

Aplikacija: http://localhost:3000

Provera: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run test:coverage` (globalni pragovi: 50% statements/lines, 45% functions, 35% branches, uz dodatne pragove po bezbednosno osetljivim datotekama), `npm.cmd audit --omit=dev` (poslednja provera: 0 produkcijskih ranjivosti), `npm.cmd run build` i `npm.cmd run test:e2e`. E2E se pokreće na produkcionom build-u (`npm start`); broj testova i rezultat čitaju se iz poslednjeg CI izveštaja jer se testovi dodaju. E2E testovi sami kreiraju i uklanjaju svoje knjige, pa rade i na praznom fondu; test promene podataka vraća originalne vrednosti korisnika. Broj paralelnih radnika je 4 (`E2E_WORKERS` ga može promeniti) jer bazni pool u dev režimu ima 5 konekcija; CI koristi 2 radnika zbog sporijeg runner-a.

### 5. Automatska provera (CI)

`.github/workflows/ci.yml` na svaki push na `main` i na pull request pokreće: `typecheck`, `lint`, `npm audit --omit=dev` (bezbednosni gate za produkcijske zavisnosti), unit testove sa pokrivenošću, proveru da destruktivne skripti zaista odbijaju bez zaštite (`db:seed` bez `ALLOW_DESTRUCTIVE_SEED`, sa kratkom lozinkom, i `db:purge-books` bez `--force`), migracije i seed na privremenoj PostgreSQL bazi, backup sa rotacijom i **pravi restore u throwaway bazu**, `build`, proveru Docker konfiguracije i build ciljeva (`default` i `migrator`) i Playwright E2E na produkcionom serveru. Ako E2E padne, izveštaj se čuva kao artefakt (`playwright-report`). U CI-u se za seed postavlja `SEED_MUST_CHANGE_PASSWORD=0` da bi E2E testovi mogli da se prijave; ostali uslovi seed-a (`ALLOW_DESTRUCTIVE_SEED=1`, `SEED_PASSWORD` od najmanje 12 znakova) važe i tamo. E2E webServer i CI E2E korak postavljaju `ALLOW_STAFF_WITHOUT_2FA=1` isključivo zato što seedovani bibliotekar/admin nemaju 2FA; taj se flag ne koristi u normalnom pokretanju produkcije (`0` je podrazumevano i preporučeno).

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

- Sajt je dostupan na `http://<IP-računara>:3000` (adrese prikazuje `scripts/start-lan.mjs` pre pokretanja servera).
- `LAN_DEMO=1` isključuje `Secure`/`__Host-` kolačiće i `upgrade-insecure-requests` **samo za taj proces**; vredi samo za HTTP na `localhost`/privatnoj adresi, ne koristi se u produkciji.
- `TRUST_PROXY=1` postavlja se **samo** iza reverse proxy-ja koji prepisuje `X-Forwarded-For`; inače se klijentska adresa ne uzima iz zaglavlja, a rate limiting se oslanja na korisničke ključeve i DB evidenciju neuspešnih prijava.
- `ALLOW_DESTRUCTIVE_PURGE=1` je „break-glass" prekidač za pražnjenje celog fonda; uključuje se ručno tek pošto je napravljena i proverena rezervna kopija (`docs/runbook-oporavak.md`).
- Windows firewall mora da dozvoli dolazni TCP 3000, ograničeno na lokalnu mrežu:

  ```powershell
  New-NetFirewallRule -DisplayName "Skolska biblioteka (LAN TCP 3000)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -RemoteAddress LocalSubnet -Profile Private
  ```

- PWA instalacija i service worker rade samo preko HTTPS-a (ili `localhost`-a), ne preko LAN HTTP-a.
- Ako telefon prijavi `ERR_TOO_MANY_RETRIES` ili „site can't be reached", proveriti da browser ne prebacuje na HTTPS:
  - Brave: Settings → Shields → isključiti „Always use secure connections" (HTTPS by Default), ili otvoriti u Chrome-u/Samsung Internet-u.
  - URL uvek upisati sa `http://` (npr. `http://<IP-računara>:3000`), nikada `https://`.

### Testni nalozi (seed)

Lozinka za sve u primeru: `Biblioteka2026!` (seed koristi `SEED_PASSWORD`, najmanje 12 znakova).
- Administratori: `admin@biblioteka.ss17sep.edu.rs`, `admin2@biblioteka.ss17sep.edu.rs`
- Bibliotekar: `bibliotekar@biblioteka.ss17sep.edu.rs`
- Nastavnici: `nastavnik1@biblioteka.ss17sep.edu.rs`, `nastavnik2@biblioteka.ss17sep.edu.rs`
- Učenici: `ucenik1@skola.ss17sep.edu.rs` … `ucenik30@skola.ss17sep.edu.rs`

## Produkcija – lokalni Windows (primarno)

Potvrđeni cilj za izdanje 1.0 je **lokalni Windows računar u školi**: Node.js 22 + PostgreSQL 17 + Caddy za HTTPS (bez Docker-a). Kompletan postupak — baza i role, `.env.local`, NSSM servis, Caddy sa `biblioteka.local` ili javnim domenom, Task Scheduler, go-live checklista — nalazi se u [`docs/pokretanje-windows.md`](docs/pokretanje-windows.md).

```powershell
node scripts\generate-env.mjs --production
# Popuniti DATABASE_URL, DATABASE_URL_MIGRATIONS, lozinke rola i APP_URL u .env.local
npm.cmd run db:migrate
npm.cmd run build
npm.cmd start -- -H 127.0.0.1
```

Ako se koristi NSSM, putanja do `next` CLI-ja i argument `start` prosleđuju se odvojeno, a `AppParameters` je `start -H 127.0.0.1 -p 3000`. Port 3000 ostaje vezan za `127.0.0.1`; sav spoljašnji saobraćaj ide kroz Caddy preko HTTPS-a.

### Alternativa: Docker/Compose (VPS u Srbiji/EU ili testiranje)

```powershell
copy .env.example .env.local
# Popuniti tajne i Docker promenljive:
# POSTGRES_PASSWORD, APP_PASSWORD, MIGRATIONS_PASSWORD, APP_DOMAIN, ACME_EMAIL, APP_URL, CRON_SECRET.
docker compose --env-file .env.local up -d --build
```

Migracije se primenjuju jednokratnim `migrate` servisom iz BuildKit cilja `migrator` (dodeljuje i prava aplikacionoj roli). Migracija `0003` dodaje status naloga, `last_totp_step`, oznake za mature/odjavljene korisnike i izuzetak prelaska godine, parcijalne jedinstvene indekse i FTS indeks `books_search_fts_idx`; `0004` uvodi kanonski članski broj (indeks `users_member_number_upper_idx`), a `0005` atomarno preuzimanje redova mejlova (`email_queue.locked_at`). Slika aplikacije sadrži `data/common-passwords.txt`, koji se koristi pri proveri čestih lozinki. Aplikacija nije javno izložena na portu 3000 – saobraćaj ide kroz Caddy. CI proverava `docker compose config`, oba build cilja i pokretanje `db` + `migrate` do uspešnog izlaza.

Detalji (DNS zapisi, cron, backup, rotacija i probni restore): [`docs/deploy.md`](docs/deploy.md) i [`docs/runbook-oporavak.md`](docs/runbook-oporavak.md).

### Zakazani poslovi (cron)

Endpoint `/api/cron` pokreće podsetnike, istek rezervacija, obradu i čišćenje reda mejlova, retenciju tokena/sesija/rezervacija/audita, anonimizaciju i arhiviranje maturanata (`archiveGraduates`, posle 90 dana bez otvorenih pozajmica). **Samo POST** (GET vraća 405) i zahteva zaglavlje `Authorization: Bearer <CRON_SECRET>`.

`cron` servis u `docker-compose.yml` poziva ga svakih 15 minuta i jednom dnevno bez parametra (važi podrazumevanih 365 dana). Bez Docker-a koristiti Task Scheduler/crontab prema `docs/deploy.md` i `docs/pokretanje-windows.md` — token se prethodno upiše u ACL-ograničen fajl i čita pri svakom pozivu; ne upisuje se u definiciju zadatka. Brisanje starog audita koristi `DATABASE_URL_MIGRATIONS`, nikad aplikacionu rolu.

## Uputstvo za bibliotekara (sažetak)

1. **Prijava:** otvoriti `/prijava` i uneti nalog. Pri prvoj prijavi obavezna je promena lozinke; 2FA je obavezna za administratore i bibliotekare u produkciji.
2. **Izdavanje:** Panel → „Izdaj“ → pretražiti i izabrati knjigu, pa skenirati QR sa članske karte učenika (ili ukucati članski broj) i potvrditi. Prefiks `SB17SEP:` sa QR-a se uklanja automatski; pre potvrde prikazuje se ime učenika. Sistem proverava kašnjenja, maksimum i rezervacije.
3. **Razduženje:** skenirati barkod primerka ili uneti ručno; ako knjigu čeka neko u rezervaciji, prelazi u status „spremna za preuzimanje“.
4. **Upravljanje fondom:** Panel → „Upravljanje fondom“ (`/bibliotekar/knjige`). Tu se ručno dodaje knjiga (po potrebi „Popuni“ po ISBN-u), menjaju podaci, dodaju primerci i menjaju statusi primeraka. Dugme „Obriši“ trajno briše knjigu i traži step-up potvrdu; otpis koji čuva istoriju ostaje dostupan preko `DELETE /api/books/[id]`. „Isprazni fond“ je samo za administratora i briše sve uz step-up, kucanje `OBRIŠI SVE` i prethodno napravljenu rezervnu kopiju (`ALLOW_DESTRUCTIVE_PURGE=1`). Nalepnice sa QR kodom štampaju se sa stranice knjige u katalogu.
5. **Uvoz:** Administracija/Bibliotekar → Uvoz → pregled CSV/XLSX → potvrda identiteta → upis. Izvoz kataloga je dostupan kao CSV.
6. **Kašnjenja i izveštaji:** u panelu i na stranici „Kašnjenja“/„Izveštaji“; podsetnici se šalju automatski (SMTP mora biti podešen).
7. **Pomoć i veći prikaz:** ikona `?` u zaglavlju vodi na `/bibliotekar/pomoc`, a dugme „A+“ uvećava tekst i dugmad. Katalog može da sačuva aktivne filtere dugmetom „Sačuvaj“ i vrati ih preko „Moji filteri“.

## ZZPL i bezbednost (ASVS L2 orijentisano)

- Klasifikacija, politika privatnosti, DPIA 1.0, evidencija obrade i prava lica: `docs/`.
- Audit log je neizmenjiv za aplikacionog korisnika; pretraga tuđih profila se evidentira.
- Step-up potvrda je jednokratna i obavezna za prelazak godine, promenu podešavanja, retenciju/anonimizaciju, uvoz, undo, odluke o zahtevima za izmenu podataka, isključivanje 2FA i brisanje iz fonda (pojedinačno i celog fonda).
- sesija se proverava pri svakom zahtevu, a refresh token se rotira u transakciji. Umesto zaključavanja naloga zbog predvidivih email adresa koriste se ograničenja po IP adresi, korisniku i njihovoj kombinaciji, uz upozorenja administratore.
- Tajne su u `.env` (bez commitovanja); transport mora biti HTTPS; kolačići su httpOnly/SameSite i `Secure` u produkciji (`LAN_DEMO=1` samo za lokalnu HTTP demonstraciju). CSP koristi nonce bez inline stilova, QR kodovi se štampaju na beloj podlozi, a podaci ostaju u Srbiji/EU.

Preporučena instalaciona verzija je `v1.6.0`. Starija izdanja su istorijska i zamenjena su novijim ispravkama; aktuelni spisak je u `CHANGELOG.md`.

Istorija izmena: [`CHANGELOG.md`](CHANGELOG.md). Prijava ranjivosti i podržane verzije: [`SECURITY.md`](SECURITY.md). Poznata ograničenja i rizici: `docs/poznata-ogranicenja-i-rizici.md`. Pregled bezbednosti: `docs/izvestaj-bezbednosnog-pregleda.md`. Oporavak: `docs/runbook-oporavak.md`.

---

## Status 2FA i step-up potvrde (privremeno isključeno)

Dvofaktorska autentikacija (TOTP) i step-up potvrda (ponovno unošenje lozinke ili koda pre osetljivih radnji) **postoje u kodu, ali trenutno ne rade**. Isključene su namerno.

**Razlog:** sistem se privremeno koristi na lokalnom računaru biblioteke, dok škola ne nađe odgovarajući hosting. U tom režimu dodatna potvrda samo usporava rad bibliotekara.

**Šta to znači u praksi:**
- Prijava traži samo email i lozinku, i za bibliotekare i administratore. Uključivanje 2FA na stranici `/dvofaktorska` NE štiti prijavu.
- Osetljive radnje (brisanje fonda, prelazak školske godine, anonimizacija, uvoz, izmena podešavanja) izvršavaju se bez ponovne potvrde. Pre njih napravi rezervnu kopiju (`backup.cmd`).
- Promenljiva `ALLOW_STAFF_WITHOUT_2FA` trenutno nema efekta.
- Sve u ovom README-u i u `docs/` što pominje 2FA ili step-up opisuje planirano ponašanje, ne trenutno.

**Pre prelaska na javni/online hosting obavezno:**
- [ ] Vratiti proveru TOTP-a pri prijavi (`app/api/auth/login/route.ts`) i proveru 2FA u `requireAuth` (`lib/auth.ts`).
- [ ] Vratiti pravu implementaciju `hasRecentStepUp`, `requireRecentStepUp` i `consumeStepUp` u `lib/step-up.ts` (sada samo vraćaju `true`).
- [ ] Vratiti enforcement za `ALLOW_STAFF_WITHOUT_2FA=0` i proveriti da `FIELD_ENCRYPTION_KEY` posle dekodiranja ima tačno 32 bajta.
- [ ] Pokrenuti `npm run test:staff-2fa` i E2E testove bez `ALLOW_STAFF_WITHOUT_2FA=1`.
- [ ] Uključiti HTTPS i proveriti `TRUST_PROXY`.
