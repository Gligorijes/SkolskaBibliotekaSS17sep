# Izveštaj bezbednosnog pregleda

**Status odeljaka 1–6:** istorijski pregled od 2026-11-18 (zadržan radi evidencije). Konačna provera za verziju 1.0 nalazi se u odeljku 8.

**Projekat:** Školska biblioteka – Srednja škola „17. septembar“, Lajkovac  
**Datum:** 2026-11-18  
**Opseg:** statički pregled implementacije, konfiguracije, zavisnosti i osnovnih kontrola (bez eksternog penetracionog testa).

## 1. Rezime

Sistem implementira ključne kontrole za autentikaciju, autorizaciju i zaštitu podataka (RBAC na serveru, argon2id, JWT sa rotacijom refresh tokena, 2FA, CSP sa nonce-om, sigurni headeri, validacija ulaza, sanitizacija i zaštita od SSRF/CSV formula injection, audit log). `typecheck`, `test` (15/15) i `build` prolaze u trenutnom stanju.

Preostali rizici su uglavnom operativni i vezani za održavanje: ranjivosti u dev/toolchain zavisnostima koje nisu trivijalno nadograđene, potreba za produkcionim hardeningom (TLS, SMTP, tajne, cron, backup testovi) i nedostatak kompletnog E2E/penetracionog testiranja.

## 2. Implementirane kontrole

| Oblast | Stanje | Napomena |
|---|---|---|
| Autentikacija | Implementirano | EdDSA JWT access/refresh, httpOnly kolačići (`__Host-*` u produkciji), rotacija i reuse detekcija, rate limiting, zaključavanje pri neuspesima |
| Lozinke | Implementirano | argon2id, minimalna složenost, provera čestih lozinki, obavezna promena pri prvoj prijavi, reset token 1h |
| 2FA i step-up | Implementirano | TOTP + rezervni kodovi (šifrovani/hešovani), step-up za osetljive operacije (uključujući trajno brisanje knjige i pražnjenje fonda) |
| Autorizacija | Implementirano | Centralizovani RBAC (`lib/rbac.ts`) primenjen na API/server strani |
| Zaštita sesije/CSRF | Delimično/implementirano | SameSite kolačići; OAuth state sa proverom; API koristi Bearer/JSON obrasce gde je primenjivo – preporučuje se dodatna CSRF strategija za state-changing forme ako se uvedu klasični POST obrasci |
| Ulaz/izlaz | Implementirano | Zod validacija, sanitizacija opisa, bezbedni spoljni URL-ovi (SSRF allowlist), zaštita od CSV formula injection |
| CSP i headeri | Implementirano | CSP sa nonce-om, HSTS, nosniff, DENY frame, Referrer/Permissions/COOP/CORP (proxy + next.config) |
| Privatnost | Implementirano | Minimalizacija podataka, heš IP u auditu, audit neizmenjiv za app korisnika, retencija/anonimizacija, zahtevi lica |
| Tajne | Implementirano (dev) | `.env.local` ignorisan, `.env.example` bez tajni; produkcija zahteva secret manager/bezbednu distribuciju |

## 3. Zavisnosti (`npm audit`)

**Ukupno:** 31 ranjivost (9 umerene, 20 visokih, 2 kritične) – stanje nakon delimičnih nadogradnji (`drizzle-orm`, `nodemailer`, `csv-parse`, `zod`, `sharp`).

- **Kritične/visoke u dev toolchain-u:** `vitest` (2.1.9), `vite-node`, `tinypool`, `esbuild`, `vite` i povezani paketi. Nadogradnja na `vitest@^5.1.1` nije uspela zbog `ERESOLVE` konflikta sa `vite@8.3.8` (peer dependency). Ove zavisnosti utiču primarno na razvoj/test okruženje, ne na produkcijski runtime bundle, ali zahtevaju praćenje i planiranu migraciju.
- **Ostalo:** ranjivosti u tranzitivnim paketima (`picomatch`, `minimatch`, `flatted`, `brace-expansion`, `handlebars`, `js-yaml`, `undici`, `defu`, i dr.) – deo je vezan za dev/build alatke; preporučuje se periodično `npm audit` i kontrolisane nadogradnje uz regresiono testiranje.

**Preporuka:** zakazati odvojeni zadatak za usklađivanje test toolchain-a (Vitest/Vite) i ESLint/Next lint ekosistema, uz proveru kompatibilnosti.

## 4. Verifikacija

- `npm.cmd run typecheck` – prolazi
- `npm.cmd test` – 15/15 (loan rules, year transition, translit/sanitize)
- `npm.cmd run build` – prolazi (standalone output)
- Playwright E2E testovi su definisani (`tests/e2e/osnovno.spec.ts`), ali **nisu izvršeni** u ovom pregledu (zahtevaju okruženje sa browser binarnim fajlovima i pokrenutom aplikacijom/bazom).

## 5. Nalazi i preporuke

1. **Ranjivosti zavisnosti (visok prioritet za dev/CI, srednji za produkciju):** rešiti kroz planirane upgrade-ove i zaključavanje verzija; u CI dodati audit gate po dogovorenoj politici.
2. **Cron zaštita (visok):** obavezno postaviti jak `CRON_SECRET` i ograničiti pristup `/api/cron` na mrežnom nivou gde je moguće.
3. **Transport i tajne (visok):** u produkciji isključivo HTTPS, `DB_SSL=true` kada je primenjivo, tajne u vault/secret manageru, rotacija ključeva po proceduri.
4. **SMTP i integracije (srednji):** bez SMTP-a podsetnici se ne šalju korisnicima; pre produkcije konfigurisati i testirati isporuku i SPF/DKIM/DMARC.
5. **Backup/restore (srednji):** procedura je dokumentovana, ali zahteva redovno testiranje na kopiji okruženja.
6. **E2E i bezbednosno testiranje (srednji):** izvršiti Playwright suite i razmotriti eksterni pregled/penetracioni test pre šireg uvođenja.

## 6. Zaključak

Implementacija pruža solidnu osnovu u skladu sa traženim bezbednosnim i privatnosnim zahtevima za školski kontekst. Za produkciono puštanje potrebno je zatvoriti operativne stavke (tajne, TLS, SMTP, cron, testiran backup) i planirati sanaciju preostalih ranjivosti zavisnosti.

## 7. Ažuriranje nakon pregleda (2026-11-19)

Napred navedeni brojevi ranjivosti i status E2E odnose se na stanje od 2026-11-18. Naknadno je urađen kontrolisan major upgrade:

- **Framework:** `next` i `eslint-config-next` na `16.4.6`; build sada koristi Turbopack. `middleware.ts` je preimenovan u `proxy.ts` (Next 16 konvencija, Node.js runtime).
- **ESLint:** `eslint-config-next@16` donosi native flat config i stroža React Hooks pravila; uvod `useDeferredEffect` za fetch-on-mount obrasce. `npm run lint` je čist (0 grešaka/upozorenja).
- **Zavisnosti:** `uuid` je preko `overrides` podignut na `11.1.1` (exceljs koristi samo `v4`). `npm audit --omit=dev`: **0 ranjivosti**; ukupno 7 umerenih, isključivo dev/toolchain (`drizzle-kit`/`esbuild`/`glob`/`minimatch`). U CI je dodat audit gate.
- **Ručno upravljanje fondom (2026-11-19):** dodati su unos/izmena knjiga, dodavanje primeraka i promena statusa za admina i bibliotekara (`/bibliotekar/knjige`). Trajno brisanje jedne knjige (`DELETE /api/books/[id]/purge`) i celog fonda (`POST /api/admin/fond/purge`, potvrda `OBRIŠI SVE`) zahtevaju step-up. Audit zapisi `book.purged` / `fond.purged` su neizmenjivi. Jednokratna skripta `npm run db:purge-books -- --force` koristi istu servisnu logiku i odbija rad bez `--force`. Fond je na testnom okruženju ispražnjen, korisnici i audit su očuvani. `db:seed` više ne unosi demo knjige bez `SEED_DEMO_BOOKS=1`.
- **Kontrolisana promena ličnih podataka (2026-11-19):** učenici i nastavnici podnose zahtev za izmenu imena, prezimena, razreda i odeljenja (`POST /api/profile/change-request`, limit 5/15 min po korisniku). Podaci se ne menjaju pri podnošenju – izmenu primenjuje isključivo bibliotekar/administrator u transakciji (`PATCH /api/bibliotekar/profile-requests`) uz step-up potvrdu, uz zabranu samoodobrenja. `changes` (jsonb) se pri odobrenju ponovo proverava strožom `.strict()` Zod šemom, tako da email, članski broj i uloga ne mogu proći. Audit zapisi `profile_change_requested`, `profile_change.approved` i `profile_change.rejected` upisuju stare i nove vrednosti i heš IP. Dodata je tabela `profile_change_requests` i migracija `0002_clammy_victor_mancha.sql`.
- **Verifikacija:** `typecheck`, `lint`, 25 unit testova, `build` i Playwright **12/12** prolaze (uključujući `tests/e2e/fond.spec.ts`, `tests/e2e/clanska-kartica.spec.ts` i `tests/e2e/promena-podataka.spec.ts` koji pokriva ceo tok slanja, step-up odobrenja, promene podataka i vraćanja originalnih vrednosti). `npm audit --omit=dev`: 0 ranjivosti. CSP i dalje ima nonce, bez `'unsafe-inline'`; u server HTML-u nema `style` atributa. Na 360/390/1440 px nema horizontalnog skrola ni polomljenih slika, bez console/CSP grešaka.

Brojevi ranjivosti i E2E status u odeljcima 3 i 4 su istorijski; ispravljeni su u odeljku 7, a konačna provera izdanja 1.0 nalazi se u odeljku 8.

## 8. Finalna provera izdanja 1.0 (2026-11-29)

- `typecheck`, `lint` i `build` prolaze bez grešaka; ESLint ignoriše generisani izveštaj pokrivenosti.
- Unit testovi: **53/53**; pokrivenost: 59,06% iskaza, 46,97% grana, 50,34% funkcija, 60,40% linija (CI pragovi: 50/35/45/50).
- E2E: **19/19** (Playwright, 4 radnika), uključujući `axe-core` proveru WCAG 2.0/2.1 A/AA na javnim stranicama.
- `npm audit --omit=dev`: **0 ranjivosti** u produkciji. Informacioni audit svih zavisnosti: 7 umerenih, isključivo dev/toolchain.
- CSP koristi nonce, inline stilova nema, QR je na beloj pozadini, kolačići su `Secure` izvan `LAN_DEMO=1`.
- Produkcijske tajne nisu u gitu; audit je append-only sa redakcijom pre upisa i privilegovanim čišćenjem.
- LAN demo (`npm run start:lan`): `/api/health` i `/prijava` vraćaju `200` na `localhost` i na mrežnoj adresi (`192.168.0.25:3000` u ovoj proveri).
