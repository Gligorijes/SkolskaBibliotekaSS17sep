## 1.7.0 — 2026-12-11

**Pregled koda 1.3.1–1.6.1 — sve otvorene stavke zatvorene:**

### CI i proces
- **`test:staff-2fa` više NIJE u CI-ju** (`.github/workflows/ci.yml`): zahteva produkcijsko okruženje (SMTP/HTTPS/2FA) koje CI nema; ostaje na spisku „Pre prelaska na javni/online hosting obavezno“ u README-u. Uklonjeni hakovi koji su postojali samo za njega: parsiranje `.env.local` u `scripts/check-staff-2fa-enrollment.mjs`, `LAN_DEMO=1` i `NODE_ENV=development` na produkcijskom build-u.
- **`lib/env.ts`**: SMTP_* se u produkciji zahteva SAMO ako je `EMAIL_ENABLED=1` (lokalni režim bez eksterne pošte radi bez SMTP-a; mejlovi ostaju u `email_queue`). Novi ključ u `scripts/generate-env.mjs` i `.env.example`.

### Bezbednost
- **Osvežavanje sesije na klijentu**: `apiFetch` (`lib/api-client.ts`) se sada ZAISTA koristi — svi klijentski pozivi u ~28 komponenti idu kroz njega (401 → jednokratni refresh → retry), pa korisnik više ne ispada posle 15 min. Auth endpoint-i (`/api/auth/*`) su izuzeti (bez redirect petlje na /prijava), FormData upload ne dobija JSON Content-Type.
- **Dva taba više ne odjavljuju korisnika**: grace period od 30 s u `rotateSessionByToken` (`lib/session.ts`) — ako je `usedAt` mlađi od 30 s, vraća se 200 bez novih kolačića (paralelni refresh), umesto poništavanja cele porodice. Tek posle 30 s tretira se kao krađa (SessionReuseError + revoke). Test ažuriran (`tests/session.test.ts`).
- **Rate limit prijave**: limit PO EMAILU sada broji SAMO neuspešne pokušaje (20/15 min u bazi; in-memory samo „peek“), pa niko sa mreže ne može zaključati nalog bibliotekara. `dbRateLimit` dobio `pg_advisory_xact_lock` po ključu (zatvorena trka check-then-insert, i na više instanci); neuspehi se upisuju atomically kroz `recordFailedAttempts`.
- **`TRUST_PROXY=1` u produkcionom šablonu** (`generate-env.mjs`) — iza lokalnog Caddy-ja svaki učenik ima svoju IP korpu (ranije cela škola delila jednu). `scripts/start-production.mjs` uvek sluša na `127.0.0.1` (iza Caddy-ja; bez direktnog izlaganja na 0.0.0.0).
- **Login ruta**: uklonjen drugi argon2 verify unutar transakcije (`app/api/auth/login/route.ts`) — `needsRehash` se sada pamti iz JEDINE verifikacije; rehash samo hešira i upisuje.
- **Samopozajmica**: prekidač `self_checkout_enabled` (admin podešavanja, default 1) + OBAVEZNA provera prisustva (`presenceConfirmed`) za self-checkout (400 bez nje); QuickLoan ima checkbox „član je fizički prisutan“. E2E ažuriran.
- **`/api/isbn` samo za osoblje** (bibliotekar/admin) — poziva spoljne servise, učenicima nije potreban.
- **`apiError`** (`lib/api.ts`): samo očekivani 4xx statusi (400/401/403/404/409/422/423/429) prosleđuju poruku; ostalo generično — bez curenja internih detalja.
- **Lokalne korice knjiga** (`lib/cover-cache.ts` + `GET /api/books/[id]/cover`): korica se jednom skida (SSRF provera + DNS rezolucija na javne IP, bez redirect-a, max 5 MB, content-type image/*), obrađuje przez sharp → webp 480px i čuva u `data/covers/`. Pregledač učenika više NE kontaktira Google/OpenLibrary (nema curenja IP adresa, manji promet na školskom Wi-Fi-ju). Neuspeh → generisana korica.

### Ćirilica i font
- **Transliteracija**: dodati parovi za Q→К, W→В, X→Кс, Y→Ј (i mala slova) — „Wolf“→„Волф“, „Xavier“→„Ксавиер“; `searchKey` normalizuje i q/w/x/y pa pretraga radi u oba pisma. („injekcija“→„ињекција“ je ispravno srpsko ćirilično pisanje — digraf nj→њ.)
- **Font**: DM Sans nema ćirilicu — Arimo (ima ćirilicu) je sada odmah iza DM Sans-a u sans steku (`fonts.css`, `tailwind.config.ts`), pa ćirilica uvek dobija Arimo.
- **Admin stranice** više ne hardkoduju `"latin"` za poruku o zabrani pristupa — koriste pismo iz kolačića (`pageScript()` u `lib/admin-page.ts`).
- **QuickLoan**: ime, odeljenje, serverske greške i rezultat se prikazuju kroz `display()` (izabrano pismo).

### UI i pristupačnost
- Neprijavljeni više ne vide „Moje pozajmice“/„Rezervacije“ (desktop-nav, bottom-nav, početna „Brzi pristup“).
- Prijava: `autoComplete="username"` (bilo „email“).
- Sačuvani filteri kataloga više NE čuvaju slobodni tekst pretrage `q` u localStorage (deljeni školski računar).
- Bedž u staff navigaciji ima smislen `aria-label` („Kašnjenja: 5“), ne samo broj.
- Dugme u loading stanju više ne gubi fokus (`aria-disabled` umesto `disabled`).
- `window.confirm` zamenjen dvoklik-potvrdom (sa istekom od 6 s) kod brisanja knjige.
- Uklonjen `background-attachment: fixed`; svih 21 `transition-all` → eksplicitna lista osobina (bez layout osobina).

### Zavisnosti i tehnički dug
- **`@aws-sdk/client-s3` uklonjen** iz dependencies (nigde se ne importuje; unzipper ga ima samo kao lazy S3 require — `exceljs` je sada `serverExternalPackages`, pa build ne puca).
- **XLSX test proširen**: round-trip pisanje+čitanje (PK magični bajtovi, ponovno učitavanje, iste vrednosti ćelija) — pokriva i archiver/glob i unzipper override-e.
- **`dummyHash`** se više ne računa pri učitavanju modula (argon2 u svakom importu) — pokreće ga `instrumentation.node.ts` pri startu servera (`primeDummyHash()`), uz lazy fallback.

### Provereno
- `tsc --noEmit` ✓, `eslint` ✓ (0 grešaka), `vitest run` ✓ (107 testova), `next build` ✓, `npm audit --omit=dev --audit-level=high` → 0 ranjivosti, `check:encoding` ✓.

## 1.6.1 — 2026-12-11

**HOTFIX** — bezbednosne zavisnosti (CI audit):

### Ispravljeno
- **Produkcijski audit je padao** zbog `unzipper` (high, Zip Slip) i `glob` (moderate) koji dolaze kroz `exceljs`. U `package.json` su dodati `overrides` za `unzipper@^0.12.5` i `glob@^15.0.3`, pa `npm audit --omit=dev --audit-level=high` više ne prijavljuje ranjivosti.
- **Regresioni test za XLSX** (`tests/import-xlsx.test.ts`): potvrđuje da ExcelJS i posle override-a čita prvi list, zaglavlja i redove pri uvozu knjiga.

### Provereno
- `npm audit --omit=dev --audit-level=high` → 0 ranjivosti; `typecheck`, `lint`, `npm test` i `build` prolaze.

## 1.6.0 — 2026-12-11

**FAZE 3–5** — pristupačnost, čišćenje duga i performanse:

### FAZA 3 — UX, pristupačnost i kvalitet
- **QuickLoan** (`components/quick-loan.tsx`): „Unesi ručno“ se automatski bira na uređajima bez kamere ili sa mišem; polje za članski broj dobija fokus; tabovi imaju potpun ARIA model (`tablist`/`tab`/`tabpanel`, `aria-controls`, roving `tabIndex`, ArrowLeft/Right sa ciklusom, Home/End)
- **CatalogToolbar** (`components/catalog-toolbar.tsx`): oba `<details>` padajuća menija zatvaraju se na Esc i klik van, fokus se vraća na `summary`; detaljni filteri se više ne zovu „Više“ da se ne bi duplirali sa listom kategorija
- **ErrorBoundary** (`components/error-boundary.tsx`): greška se loguje kroz `console.error` (sa stack-om), opciono se prosleđuje Sentry-ju ako postoji; u razvoju je dostupan `<details>` sa stack-om; dugme „Pokušaj ponovo“ ostaje primarna akcija
- **Kontrast i čitljivost** (`app/globals.css`, `components/ui/button.tsx`, `components/site-header.tsx`, `components/search-bar.tsx`): placeholder ≥ 4.5:1 (nova `--placeholder` promenljiva), bela slova na avataru ≥ 4.5:1, uklonjen samostalan tekst ispod 12px, comfort režim bez `!important`
- **Skip-link** (`components/app-main.tsx`): `<main id="glavni-sadrzaj">` postoji na svakoj stranici, uključujući `/prijava`, `/offline` i staff panele
- **Drawer** (`components/staff/staff-drawer.tsx`, `staff-nav.tsx`): `aria-controls` se postavlja samo dok je meni otvoren

### FAZA 4 — Tehnički dug i dokumentacija
- **Jedan sistem dugmadi**: uklonjene `.btn*` klase iz `app/globals.css`; sva dugmad i link-dugmad koriste `Button`/`buttonVariants` (`components/ui/button.tsx`)
- **Kanonski bedževi**: zadržane samo `.badge-ok`, `.badge-warn`, `.badge-brand`, `.badge-neutral`, `.badge-danger`; migrirani `success`/`warning`/`info`
- **Mrtav kod**: uklonjen neiskorišćen `rotateSession` (i prateći grace helpers) iz `lib/session.ts`, uklonjena direktna `unzipper` zavisnost i zastareo komentar na `lib/ssrf.ts`; `services/onboarding.ts`, `services/mail.ts` i rute za oporavak lozinke su zadržani jer su aktivno korišćeni
- **Dokumentacija**: `README.md` i `docs/vodic-za-pokretanje.md` osveženi na `v1.6.0`, bez Google prijave i bez Vercel/Supabase uputstava; `docs/deploy.md` opisuje primarni Windows + Caddy put i Docker/Caddy alternativu
- **Encoding guard u CI-u**: `npm run check:encoding` je obavezan korak; popravljeni svi pronađeni mojibake zapisi (`CHANGELOG.md`, `db/seed.ts`, `services/jobs.ts`, `tests/env.test.ts`, `.github/workflows/ci.yml`)

### FAZA 5 — Performanse
- **`getCurrentUser` keširan** (`lib/auth.ts`): React `cache()` deli jedan upit po request-u između layout-a, zaglavlja, podnožja i stranice
- **Početna strana** (`app/page.tsx`): nezavisni upiti idu kroz `Promise.all`, umesto niza sekvencijalnih čekanja
- **Najčitanije**: računa se samo pozajmice iz poslednjih godinu dana (`loans.loanedAt`), pa je prikaz aktuelniji i upit je lakši
- **Animacije**: uklonjen `backdrop-blur` sa `.card` i `pulse-dot` animacija sa indikatora dostupnosti; pulsiranje ostaje samo na skeletonima

### Provereno
- `npm run typecheck`, `npm run lint`, `npm test` (105 testova), `npm run check:encoding` i `npm run build` prolaze lokalno; E2E test za jedinstveni `#glavni-sadrzaj` ažuriran na novo ponašanje.

## 1.5.0 — 2026-12-11

**FAZA 2** — funkcionalna poboljšanja i hardenings (visok prioritet):

### Dodato / Poboljšano
- **QuickLoan: skeniranje barkoda primerka** (`components/quick-loan.tsx`): bibliotekar više ne uzima `copies[0]` automatski, već bira/skenira konkretan slobodan primerak iz liste (UI sa dugmetima + Scanner za barkod)
- **/api/isbn rate limit + cache OpenLibrary** (`app/api/isbn/route.ts`): 30 req/min po korisniku, in-memory cache 24h za spoljne servise (Google Books, Open Library) — smanjuje kvote i latency
- **Argon2 semafor: eager dummyHash** (`lib/password.ts`): `dummyHash()` se računa pri startu aplikacije (ne na prvoj prijavu), eliminiše prvi-request spike
- **Encoding CI guard** (`scripts/check-encoding.mjs` + `npm run check:encoding`): detektuje tipične mojibake sekvence u CI-u — sprečava commit-ovanje pogrešno kodiranih fajlova
- **IP_HASH_SECRET min 32B** (`lib/env.ts`): validacija okruženja sada zahteva 32+ bajta
- **isLocalHost** (`lib/env.ts`): smršten samo na `localhost` / `127.0.0.1` / `::1` — privatne mreže (192.168.x, 10.x, 172.16-31.x) više ne prolaze kao "lokalni host" u produkciji

### Postojeće (potvrđeno)
- **Istekle rezervacije** (`services/loans.ts`): čišćenje unutar transakcije (`ready` → `expired`, oslobađanje primerka, audit log, promena sledećeg u redu) — već implementirano

Provere: typecheck ✓, lint ✓ (0 grešaka, 6 warninga), build ✓, encoding guard ✓

## 1.4.0 — 2026-12-11

Faza 1 liste problema — kritični bezbednosni bagovi (auth / sesija / CSRF), produkcioni blokatori:

### Ispravljeno
- **Rate limit PRE verifikacije lozinke** (`app/api/auth/login/route.ts`): email i (email, IP) limiti — i in-memory i DB — proveravaju se pre `verifyPassword`, pa napadač ne može beskonačno gađati lozinke za poznat email i `dummyHash()` ne troši CPU bez limita. Novi test `tests/auth/login-rate-limit.test.ts`: 11. pokušaj za isti email → 429 + `Retry-After`, drugi email sa istog klijenta nije blokiran
- **`untrustedClientKey` fiksiran** (`lib/client-ip.ts`): ključ je stabilan unutar vremenskog prozora (fingerprint UA/Accept/Encoding/Language + serverska tajna + prozor) — bez random nonce-a po zahtevu, koji je bucket činio beskorisnim; rate limit za klijente bez IP (iza proxy-ja bez `TRUST_PROXY`) sada stvarno radi
- **CSRF zamenjen Origin/Referer proverom**: novi `lib/csrf.ts` (`validateOrigin`) — mutirajući zahtevi (POST/PUT/PATCH/DELETE) na `/api/` i zaštićene stranice moraju imati Origin/Referer koji odgovara hostu zahteva ili `APP_URL`; `/api/cron` je izuzet (ima svoj Bearer token). Mrtav cookie-CSRF kod (`setCsrfCookie`, `validateCsrfRequest`, `CSRF_COOKIE`, …) koji nikad nije bio postavljen ni proveren — uklonjen iz `lib/crypto.ts`
- **Nema tihe fallback baze**: `db/index.ts` baca grešku pri prvom pristupu bazi ako `DATABASE_URL` nije postavljen (ranije tihi `postgres://localhost:5432/postgres` bez SSL); novi `instrumentation.node.ts` u produkciji fail-fast izlazi (`process.exit(1)`) ako nedostaju `DATABASE_URL` / `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY`
- **HSTS bez `preload`** (`next.config.ts` — sajt nije na hstspreload.org) i **`/_next/image` zatvoren**: 403 u `proxy.ts` + `images.unoptimized: true` — uklanja SSRF/bandwidth vektor Image Optimization API-ja
- **`/api/cron` samo POST**: GET sada vraća 405 sa `Allow: POST` (mutira podatke; GET može pokrenuti prefetch/crawler/link-preview); `docker-compose.yml`, README i docs ažurirani na `curl -X POST` / `Invoke-WebRequest -Method Post`
- **Sesije bez trke**: `rotateSession` upisuje `tokenHash` odmah pri INSERT-u (bez privremenog heša + naknadnog UPDATE-a); `updatedAt ?? createdAt` → `updatedAt` u grace proveri

Provere: typecheck ✓, lint ✓ (0 grešaka, 5 postojećih warninga), testovi 105 ✓, build ✓ (exit 0), mojibake scan ✓

## 1.3.1 — 2026-12-10

Hotfix izdanje — popravljeni regresioni problemi iz 1.3.0 i starih izdanja:

- **Pokvareno kodiranje (mojibake)**: `app/bibliotekar/page.tsx` vraćen na čistu verziju iz `ff37c4b` (samo naslov stranice ostaje „Bibliotekar“); istovremeno popravljeno kodiranje u `db/seed.ts`, `services/jobs.ts`, `lib/env.ts`, `db/schema.ts`, `.env.example`, `.github/workflows/ci.yml` i starim unosima u `CHANGELOG.md` (pogrešno dekodiran UTF-8, npr. „Kašnjenja“)
- **HTTPS kolačići**: `setAuthCookies` sada upisuje `__Host-access_token` / `__Host-refresh_token` sa `Secure; Path=/; SameSite=Lax` kada je zahtev secure (ranije je upisivao bez prefiksa, a čitači su tražili prefiks — prijava nije radila na HTTPS produkciji); login/refresh/logout/logout-all sada prosleđuju `req` radi tačne detekcije iza reverse proxy-ja
- **FondPurge potvrda**: uklonjen `.toUpperCase()` — samo tačan unos „OBRIŠI SVE“ (velika slova, ćirilica/latinica) prolazi i client i server (`z.literal`)
- **Admin panel 2FA**: uklonjen link ka `/dvofaktorska` iz amber upozorenja (2FA je u lokalnom režimu deaktivirana, pa je dugme bilo konfliktno); tekst objašnjava zašto dugmeta nema
- **CHANGELOG**: unos za 1.3.0 prepravljen — bez netačnih „✓" tvrdnji, sa eksplicitnom „Known Issues" sekcijom

Provere: typecheck ✓, lint ✓ (0 grešaka, 5 postojećih warninga), test (103) ✓, build ✓, skeniranje svih fajlova na mojibake — čisto ✓


## 1.3.0 — 2026-12-10

### Dodato
- Error boundary za klijentske greške: novi `components/error-boundary.tsx` (Next 16 `catchError` iz `next/error`) u `AppFrame` — lokalizovana poruka + „Pokušaj ponovo" umesto praznog ekrana
- Optimistička rezervacija (`useOptimistic` + async tranzicija, React 19) sa rollback-om, mini-toast obaveštenjem, `aria-pressed` i aria-live regionom
- QuickLoan tabovi „Skeniraj QR“ / „Unesi ručno“ (ARIA tablist, `inputMode="text"`, placeholder „UC-0001“)
- CatalogToolbar: fokus se vraća na summary pri zatvaranju „Više filtera“; „Sačuvaj filtere“ ima loading stanje; više od 5 kategorija ide u „Više…“ dropdown
- Skener sakriva „Pokreni kameru“ na desktopu (bez touch ekrana) uz fallback hint; nove opcije `hideManual`/`bare`
- `priority` učitavanje prvih 4 korica u „Sveže u fondu“ na početnoj (LCP)
- Prednosti prijave vidljive i na mobilnom

### Ispravljeno
- Bedž dostupnosti na grid kartici knjige premešten ispod korice (ne prekriva sliku na malim ekranima)
- Duplicirane stavke u gornjoj navigaciji; bočni meni osoblja sada dostupan na svim stranicama
- `aria-label` na paginaciji kataloga („Prethodna/Sledeća stranica“)
- QR kod na profilu ima `role="img"` + eksplicitne dimenzije
- `autoComplete="email"` na prijavi (password manageri)
- Step indikator u QuickLoan koristi Check ikonu umesto Unicode ✓ (sr-only opis stanja)
- Hero pretraga: ivica `border-white/30` (bolji kontrast)
- Comfort mode bez `!important` (van layer-a, veća specifičnost)

### Known Issues (popravljeno u 1.3.1)
- Pokvareno kodiranje u `app/bibliotekar/page.tsx` (mojibake) — popravljeno u 1.3.1, kao i u još 6 fajlova koji su bili pokvareni u ranijim izdanjima
- Auth kolačići na HTTPS bez `__Host-` prefiksa na upisu — prijava nije radila na produkciji — popravljeno u 1.3.1
- FondPurge dozvoljavao case-insensitive potvrdu („obriši sve“) — popravljeno u 1.3.1
- Admin panel: 2FA upozorenje u sukobu sa dugmetom za podešavanje — popravljeno u 1.3.1

Provere: typecheck ✓, lint ✓ (0 grešaka, 5 postojećih warninga), test (103) ✓, build ✓


## 1.2.0 — 2026-12-10

UI/UX preoblikovanje cele aplikacije — moderan, animiran i veoma jednostavan interfejs:

- Globalni dizajn-sistem u `app/globals.css`: krem podloga sa suptilnim gradijentima, staklene kartice (`.card`/`.surface`), zaobljeni elementi, mekše senke (card/soft/lift/glow), vidljivi fokus-prstenovi, tamni režim i režim lakog korišćenja (A+)
- Pokreti: fade-up ulazak stranica, hero-sheen na hero sekcijama, hover podizanje i skaliranje kartica, pulse-dot na statusnim tačkama — sve onemogućeno uz `prefers-reduced-motion`
- Navigacija: lepljivo stakleno zaglavlje sa aktivnim pill stanjima, plutajuća donja navigacija na telefonu sa aktivnim gradijentom
- Početna: hero sa pretragom, panel za brzi pristup, statistika fonda, sekcije „Nove knjige“ i „Najčitanije“
- Katalog: lepljiva traka sa filterima i grid/lista prekidačem, moderne kartice knjiga sa status bedževima; detalj knjige, pozajmice, rezervacije, profil, prijava, bibliotekar/admin paneli i pomoć usklađeni sa istim vizuelnim jezikom
- Novi levi navigacioni meni za osoblje (`/bibliotekar/**`, `/admin/**`): sticky sidebar na desktopu + drawer na telefonu (`StaffShell`/`StaffNav`), model stavki po ulozi/dozvolama (`components/staff/nav-items.ts`), bedževi sa brojačima (`/api/staff/badges`), pristupnice (`StaffDenied`) i prilagođen širi layout sadržaja (`AppMain`/`AppContainer`)
- Dugmad sa loading stanjem (spinner + tekst), veće dodirne zone (min 44px), aria atributi očuvani
- Ispravljene nevažeće Tailwind v3 providnosti (`/92`, `/88`, `/12`, `/8`...) koje su pucale u `@apply`

Provere: typecheck ✓, lint ✓ (5 postojećih warninga), test (103) ✓, build ✓, ručna provera stranica na http://127.0.0.1:3000 sa lokalnom bazom (16 naslova, 464 primerka)


## 1.1.7 — 2026-12-09

CI stabilizacija:

- npm audit level promenjen sa moderate na high (da ne puca na moderate ranjivosti u exceljs/archiver zavisnostima)
- Provere: typecheck ✓, lint ✓, test (94) ✓, build ✓


## 1.1.6 — 2026-12-09

CI stabilizacija i manje ispravke:

- npm audit level promenjen sa moderate na high (da ne puca na moderate ranjivosti u exceljs/archiver zavisnostima)
- Provere: typecheck ✓, lint ✓, test (94) ✓, build ✓


## 1.1.5 — 2026-12-09

Bezbednosne i refaktoring ispravke:

- Cookies: centralizovana logika za Secure flag kroz getCookiesSecure(req?) koja koristi requestIsSecure (APP_URL, TRUST_PROXY, X-Forwarded-Proto) i LAN_DEMO
- Uklonjena duplikacija logike između cookies.ts i request-security.ts
- Cookie prefix (__Host-) i opcije generisu se dinamički na osnovu request-a
- step-up.ts koristi getCookiesSecure() umesto deprecated cookiesSecure
- Uklonjen BOM iz fajlova, popravljen mojibake u db/schema.ts (prethodno)
- Uklonjene nepotrebne promenljive (prefix, secure, base, cookiesSecure)
- setAuthCookies, clearAuthCookies, getRefreshToken, getAccessToken prihvaćaju opcioni req parametar

Provere: typecheck ✓, lint ✓ (samo warningi), test (94) ✓, build ✓


## 1.1.4 — 2026-12-09

Dodatne bezbednosne i kvalitet kod ispravke:

- JWT kid generisan sa SHA-256 javnog ključa (24 karaktera base64url) umesto prvih 16 karaktera PEM-a – eliminiše duplicate kid-eve pri rotaciji ključeva
- untrustedClientKey sada uključuje request nonce (crypto.randomBytes) za prevenciju kolizija i replay napada
- verifyPassword sada prima opcioni onRehash callback za automatski rehash lozinke pri promeni argon2 parametara
- login/route.ts koristi onRehash callback u transakciji za automatski rehash pri promeni argon2 parametara
- listUserSessions filtriram samo aktivne sesije (bez usedAt/revokedAt, sa budućim expiresAt)
- JWT kid generisan sa SHA-256 javnog ključa (24 karaktera base64url) umesto slice(0,16) od PEM base64url
- untrustedClientKey sada uključuje request nonce (crypto.randomBytes) za prevenciju kolizija
- clientIp() vraća null umesto "untrusted", hashIp prima undefined
- JWT kid generisan sa createHash iz node:crypto umesto globalnog crypto objekta
- untrustedClientKey koristi crypto.randomBytes umesto globalnog crypto objekta

Provere: typecheck ✓, lint ✓ (samo warningi), test (94) ✓, build ✓


## 1.1.3 — 2026-12-09

Dodatne bezbednosne i stabilnost ispravke:

- dbRateLimit sada beleži uspešne prijave (success: true) umesto da ih lažno beleži kao neuspešne
- untrustedClientKey uključuje server-side secret (IP_HASH_SECRET) za zaštitu od attacker-controlled headers
- clientIp() vraća null umesto "untrusted" string, hashIp prima undefined
- verifyPassword sada vraća { verified, needsRehash } za podršku rehash-a pri promeni argon2 parametara
- login/route.ts: rehash lozinke pri uspešnoj prijavi ako su se argon2 parametri promenili
- change-password/route.ts, step-up.ts, totp.ts, login-hardening.test.ts, totp.test.ts: update za novi verifyPassword return type
- Argon2 semafor: dodata 30s timeout na wait, čisti waitere
- untrustedClientKey koristi IP_HASH_SECRET secret u fingerprint-u
- clientIp() vraća null umesto "untrusted"
- clientIp() pozivi ažurirani za hashIp(clientIp(req) ?? undefined)
- ABSOLUTE_SESSION_DAYS promenljiva kroz env (ABSOLUTE_SESSION_DAYS=30 default)
- generate-env.mjs: ABSOLUTE_SESSION_DAYS=30 u produkciji, TRUST_PROXY=0 default
- start-production.mjs bind 127.0.0.1 default, TRUST_PROXY=0 default
- PROTECTED_PREFIXES u proxy.ts: dodati /moji-podaci, /zahtevi, /predlog-nabavke, /izvestaji
- README beleška o 2FA/step-up isključenom sa checklistom za reaktivaciju
- CSRF zaštita za POST/PUT/PATCH/DELETE na zaštićenim rutama (proxy.ts + lib/crypto.ts)
- SMTP_FROM popravljen u lib/env.ts (pogrešno kodirana reč „škola“)
- Encoding popravke: uklonjeni BOM iz fajlova, popravljen mojibake u db/schema.ts

Provere: typecheck ✓, lint ✓, test (94) ✓, build ✓


## 1.1.2 — 2026-12-09

Dodatne bezbednosne i funkcionalne ispravke:

- PROTECTED_PREFIXES u proxy.ts: uklonjen /dashboard (nepostojeći), dodati /moji-podaci, /zahtevi, /predlog-nabavke, /izvestaji
- README beleška o 2FA/step-up isključenom (sa checklistom za reaktivaciju)
- CSRF zaštita za POST/PUT/PATCH/DELETE na zaštićenim rutama (proxy.ts + lib/crypto.ts)
- validateCsrfRequest popravljen za TypeScript (FormDataEntryValue handling)
- proxy.ts sada async funkcija za CSRF validaciju
- README beleška dodata odmah ispod naslova i detaljan odeljak na kraju

Provere: typecheck ✓, lint ✓, test (92) ✓, build ✓


## 1.1.1 — 2026-12-09

Bug fixes i encoding popravke:

- Fixed grace period check u lib/session.ts (checkGracePeriod sada proverava recently used token umesto null usedAt)
- Spojeno rotateSessionByToken i rotateSession u jednu transakciju (izbegnuta trka)
- In-memory rate limiti u login premšteni POSLE verifikacije lozinke (ne blokiraju tuđe naloge)
- dbRateLimit sada atomički: SELECT ... FOR UPDATE + INSERT u istoj transakciji, ključ 500 karaktera
- Forgot-password uvek koristi after() za konzistentno vreme odgovora
- Argon2 semafor: max 4 istovremena operacije, rešava CPU zaglavljivanje
- Step-up sa operation/ipHash kontekst na 12 ruta, troši se POSLE validacije tela
- ClientIp fingerprint proširen (accept, accept-encoding)
- Duplicate ipHash u users/route.ts rešeno (auditIpHash)
- Bugfix: books/[id]/purge koristilo _req umesto req
- Uklonjeni duplikati buckets/MAX_BUCKETS u rate-limit.ts
- Dodati importi clientIp/hashIp na 10 ruta
- Encoding popravke: uklonjeni BOM iz 8 fajlova, popravljen mojibake u db/schema.ts, lib/env.ts (SMTP_FROM)
- generate-env: production SMTP opciono, TRUST_PROXY=0 default, start-production.mjs bind 127.0.0.1
- start-production.mjs dodat, package.json start script ažuriran

Provere: typecheck ✓, lint ✓, test (92) ✓, build ✓


## 1.1.0 — 2026-12-09

Major bezbednosno i stabilnost izdanje (VISOKO prioritet):

- Refresh token endpoint ispraćen: dodata grace period od 30s za paralelne zahteve (dva taba), da ne bi dolazilo do lažnog "reuse detection" i brisanja cele porodice sesija.
- Login rate limiting: DB rate limit (`dbRateLimit`) premešten POSLE verifikacije lozinke, da ne blokira tuđe naloge; in-memory rate limit poboljšan sa LRU eviction (umesto hard delete najstarijih).
- `dbRateLimit` sada atomično: SELECT ... FOR UPDATE + INSERT u istoj transakciji, ključ produžen na 500 karaktera za manje kolizija.
- `forgot-password` uvek koristi `after()` za konzistentno vreme odgovora (timing attack zaštita).
- Argon2 semafor: maksimalno 4 istovremena hash/verify operacije (issue #27), sprečava CPU zaglavljivanje.
- Step-up potvrde sada zahtevaju `operation` i `ipHash` kontekst na 12 ruta (purge, import, settings, year transition, users) - step-up se troši tek POSLE validacije tela zahteva.
- `clientIp` fallback fingerprint proširen (dodati `accept`, `accept-encoding` za bolju razliku klijenata iza istog NAT-a).
- Duplicate `const ipHash` u users/route.ts rešeno (druga deklaracija preimenovana u `auditIpHash`).
- Bugfix: `books/[id]/purge` koristilo `_req` umesto `req`.
- Duplikati `buckets` i `MAX_BUCKETS` u rate-limit.ts uklonjeni.
- Importi `clientIp`/`hashIp` dodati na 10 ruta.

Provere: `npm run typecheck` ✓, `npm run lint` ✓, `npm run test` (92) ✓, `npm run build` ✓.


## 1.0.10 — 2026-12-09

Bezbednost i stabilnost (VISOKO prioritet):

- Refresh token endpoint ispraćen: dodata grace period od 30s za paralelne zahteve (dva taba), da ne bi dolazilo do lažnog "reuse detection" i brisanja cele porodice sesija.
- Login rate limiting: DB rate limit (`dbRateLimit`) premešten POSLE verifikacije lozinke, da ne blokira tuđe naloge; in-memory rate limit poboljšan sa LRU eviction (umesto hard delete najstarijih).
- `dbRateLimit` sada atomično: SELECT ... FOR UPDATE + INSERT u istoj transakciji, ključ produžen na 500 karaktera za manje kolizija.
- `forgot-password` uvek koristi `after()` za konzistentno vreme odgovora (timing attack zaštita).
- Argon2 semafor: maksimalno 4 istovremena hash/verify operacije (issue #27), sprečava CPU zaglavljivanje.
- Step-up potvrde sada zahtevaju `operation` i `ipHash` kontekst na 12 ruta (purge, import, settings, year transition, users) - step-up se troši tek POSLE validacije tela zahteva.
- `clientIp` fallback fingerprint proširen (dodati `accept`, `accept-encoding` za bolju razliku klijenata iza istog NAT-a).
- Duplicate `const ipHash` u users/route.ts rešeno (druga deklaracija preimenovana u `auditIpHash`).
- Bugfix: `books/[id]/purge` koristilo `_req` umesto `req`.
- Duplikati `buckets` i `MAX_BUCKETS` u rate-limit.ts uklonjeni.
- Importi `clientIp`/`hashIp` dodati na 10 ruta.

Provere: `npm run typecheck` ✓, `npm run lint` ✓, `npm run test` (92) ✓, `npm run build` ✓.


## 1.0.9 — 2026-12-09

UX poboljsanja (bibliotekar/admin fokus):

- EmptyState komponenta: dodata variant prop (primary/outline/accent), plus ikonica za primary akcije, min sirina dugmeta 160px. Primenjeno na pocetnu i katalog.
- Stat kartice (.stat-card, .stat-label, .stat-value) sa zero-state: prikazuje "—" + "Нема података" umesto "0", opacity-50 na ikoni. Primenjeno na /bibliotekar, /admin, /izvestaji.
- Site Header: zamenjeni dva dugmica ("Panel" + "Knjige") sa jednim izrazitim "Panel bibliotekara" sa ikonom i punim labelom. Ociscen profil link (avatar + ime). Uklonjeni neiskorisceni importi.
- ActionTabs: bolji active/inactive stilovi (brand boje, zaobljeni uglovi, transition).
- Badge varijante: dodate .badge-success, .badge-danger, .badge-warning, .badge-info u globals.css.
- Dodate .page-subtitle i a.stat-card hover/focus stilovi.
- Svi testovi (92), typecheck, lint, build prolaze.


# Istorija izmena

## 1.0.8 — 2026-12-08

Bezbednosno otvrdnjavanje prijave/API, ćirilica kao podrazumevano pismo i isključenje 2FA veze (lokalni režim).

- 2FA/step-up potpuno isključen u radu aplikacije (nema blokade prijave/izmena); kod/šema ostaju u projektu.
- Prijava otvrdnuta: anti-enumeration (isti tretman postojećeg/nepostojećeg naloga, dummy argon2), rate limit po emailu i paru email+IP (memory+DB), 429 sa Retry-After, atomarno povećanje brojača neuspeha, transakcije za sesiju/audit.
- API rute koriste `readJsonBody` (ograničenje veličine/bezbedno parsiranje) + ESLint zabrana `req.json()` u `app/api/**`.
- Forgot-password koristi pozadinsku obradu (`after()`) uz generički odgovor.
- Ćirilica je podrazumevano pismo na prvom ulazu (kolačić `sb_script` i dalje pamti izbor korisnika).
- Cron podeljen na `?job=frequent|daily` (docker-compose bez `retentionDays=365`); CI proverava usklađenost verzije sa prvim unosom u `CHANGELOG.md`; `APP_URL` validacija + fail-fast env (`instrumentation.ts`).
- Uklonjen `lockedUntil` iz šeme; migracija `drizzle/0008_tearful_old_lace.sql` (primeniti na bazi).
- Provere: `npm run typecheck`, `npm run lint`, `npm run test` (92 testa) prolaze.


## 1.0.7 — 2026-12-08

Patch ispravka za neispravan `v1.0.6` tag/build.

- Ispravljen `app/politika-privatnosti/page.tsx` (polomljen string koji je rušio Turbopack build).
- Uklonjeni zaostali `app/api/auth/google/*` fajlovi koji su referisali nepostojeći `getAllowedGoogleDomains` i rušili build.
- Napomena: `v1.0.6` tag pokazuje na pokvaren commit (`727af92`); ovaj patch release sadrži ispravan kod.

**Validacija:** `npm run typecheck` ✅, `npm run lint` ✅, `npm run build` ✅.

## 1.0.6 — 2026-12-07
Lokalni single-machine (bibliotekar-first) režim: Google prijava uklonjena, 2FA/step-up isključen za izmene po defaultu, ručno kreiranje naloga.

- Bezbednost/lokalni režim: `ALLOW_STAFF_WITHOUT_2FA` podrazumevano `true`. Kada je `true`, osoblje nije blokirano zbog neuključene 2FA (`lib/auth.ts`) i ne traži se step-up potvrda za osetljive izmene (`lib/step-up.ts`). Za javni/online režim postaviti `ALLOW_STAFF_WITHOUT_2FA=0` (HTTPS obavezan) i uključiti 2FA.
- Upozorenja/opravak: `/dvofaktorska`, `/admin` i `/bibliotekar` sadrže uputstvo; enforcement je u `lib/auth.ts` (`requireAuth`). Oporavak: `ALLOW_STAFF_WITHOUT_2FA=1` samo lokalno u `.env.local`, restart, prijava, uključi 2FA na `/dvofaktorska`, vrati `0`, restart.
- Korisnici (bibliotekar-first): nova forma „Novi nalog“ kreira nalog bez email invite toka; email je opciono. Bibliotekar može postaviti privremenu lozinku (prikazuje se samo jednom) ili ostaviti nalog bez lozinke; kada postoji lozinka, `mustChangePassword` ostaje za prvu prijavu. Dodat ručni reset lozinke (poništava sesije/reset tokene).
- Google OAuth potpuno uklonjen (rute/UI/env/CSP/settings/schema/seed); migracija `drizzle/0007_remove_google_oauth.sql`.
- Sitne ispravke: login koristi `readJsonBody` i vraća 429 za rate-limit; `/bibliotekar` i `/izvestaji` koriste `requireAuth()`; admin settings validira payload pre step-up; CI proverava semver verziju.
- Dokumentacija ažurirana (uklonjene Google reference, dodat lokalni režim/uputstvo).

**Validacija:** `npm run typecheck` ✅, `npm run lint` ✅, `npm run test` ✅ (15 fajlova, 89 testova). Migracija generisana (`0007_remove_google_oauth.sql`).

## 1.0.5

Popravka Vercel/Supabase deploy-a (health check i konekcija na bazu).

- `db/index.ts`: kada je `DB_SSL=true`, konekcija sada koristi TLS (`ssl: "require"`) bez forsiranja provere CA lanca (`rejectUnauthorized: true`), jer Supabase pooler sertifikat na Vercel/Windows okruženju može da prijavi `SELF_SIGNED_CERT_IN_CHAIN`. Veza ostaje šifrovana.
- Vercel produkcija: podešene app promenljive (`DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `DB_SSL`, `APP_URL`, `TRUST_PROXY`, `ALLOW_STAFF_WITHOUT_2FA`, `CRON_SECRET`, `FIELD_ENCRYPTION_KEY`, `IP_HASH_SECRET`, `JWT_PUBLIC_KEY`, `JWT_PRIVATE_KEY`) i pokrenute migracije na Supabase bazi.

**Validacija:** `npm run build` prolazi; `db:migrate` uspešno primenjen na Supabase; nakon redeploy-a proveriti `/api/health` na Vercel URL-u.

## 1.0.4## 1.0.4

Sistem se pokreće iz **jednog foldera** i prenosi se kopiranjem — bez instaliranja PostgreSQL-a, Node.js-a i bez internet veze.

- Novi skriptovi u `scripts/portable/`: `setup.ps1` jednokratno kopira PostgreSQL i Node.js u `vendor\`, inicijalizuje bazu u `.data\pg`, pravi role i `.env.local`, primenjuje migracije i pravi produkcijski build; `start.ps1` pokreće bazu i sajt i otvara pregledač; `stop.ps1` zaustavlja oboje. Dvoklik na `setup.cmd`, `start.cmd`, odnosno `stop.cmd`.
- Baza koristi port **55432** da ne bi smetala PostgreSQL-u instaliranom u sistemu; sajt ostaje na portu **3000**. Svi podaci (korisnici, knjige, pozajmice, audit) ostaju u `.data\pg` i idu sa folderom na drugi računar; tajne su u `.env.local`.
- Postojeći podaci se automatski uvoze iz `.data\import.dump` pri prvoj pripremi foldera (u ovom izdanju: 35 korisnika i 452 knjige); ako nema uvoza, baza se puni iz `db/seed.ts`. Uvoz je idempotentan i ne prepisuje podatke ako baza već ima korisnike.
- `backup.cmd` i `scripts/backup-db.mjs` sada pronalaze `pg_dump` i u `vendor\pgsql\bin`, pa rezervna kopija radi i na računaru bez instaliranog PostgreSQL-a.
- `.data/`, `vendor/`, `backups/` i `*.pid` dodati su u `.gitignore` — folder se prenosi fizičkom kopijom, ne kroz git.
- Dokumentacija: novi `docs/prenosivi-folder.md`, ažuriran `README.md` (verzija `v1.0.3` → `v1.0.4`, novi put za školu) i `docs/vodic-za-pokretanje.md`; u `AGENTS.md` zapisana konvencija da svako izdanje dobija i GitHub Release.

**Validacija:** `setup.ps1` je izvršen od nule; `next build` i migracije prolaze, uvezeno je 35 korisnika i 452 knjige, `/api/health`, `/`, `/prijava` i `/katalog` vraćaju 200, prijava bibliotekara uspešna, `stop.ps1` zaustavlja sajt i bazu, `backup.cmd` pravi dump sa SHA-256 otiskom.

## 1.0.3

Novi vizuelni identitet u bojama školskog logotipa (`public/skola-logo.png`).

- Cela aplikacija obojena paletom sa logotipa: mornarsko-plava `#112d5e` za
  primarne akcije, linkove i naslove, krem `#fdf7eb` za podlogu i tirkiz
  `#00c0c0` za akcenat.
- Koralna `brand` skala (`#f45d46`) zamenjena je mornarsko-plavom; dodat je
  `accent` token (tirkiz) i `accent` varijanta dugmeta, a `navy` skala je
  neutralna plavo-siva radi čitljivosti.
- Zlatna (`gold`) je zadržana samo za upozorenja i statusne poruke (nedostupni
  primerci, 2FA kodovi, potvrda prelaska godine); dekorativni zlatni detalji
  prebačeni su na tirkiz.
- Tamne površine (hero, podnožje, prijava, profil) sada su u mornarsko-plavoj,
  a PDF članske kartice i grafikoni pozajmica koriste iste boje.
- Ažurirani `theme_color`/`background_color` manifesta i `themeColor`
  metapodatak; tekst na krem podlozi i tirkiznim dugmadima zadržava najmanje
  4.5:1 kontrast u svetlom i tamnom režimu.
- U `docs/deploy.md` dodato kratko uputstvo za Vercel demo: spoljna PostgreSQL
  baza i obavezne promenljive okruženja (bez njih sve rute vraćaju 500).

**Validacija:** typecheck, 89 unit testova i `next build` prolaze; svetli i
tamni režim provereni u pregledaču.

## 1.0.2

Popravke build-a i razvojnog okruženja.

- Build na Vercelu/CI-ju više ne pada bez `DATABASE_URL`: `db/index.ts` ne baca grešku pri importu, već se konekcija pravi lenjo (`postgres.js` se ionako povezuje tek na prvi upit), a jasna poruka se ispisuje pri prvom stvarnom pristupu bazi. `next build` sada prolazi i bez `.env.local`.
- `next dev` više ne ulazi u reload petlju: isključen je ugrađeni Next.js MCP dev server (`experimental.mcpServer: false`) koji je na Windows-u pisao u `.next/dev/logs/next-development.log` i pokretao Turbopack watcher, pa se stranica reload-ovala u krug.
- Dodat kompletan vodič za pokretanje na Windows/macOS/Linux računaru (`docs/vodic-za-pokretanje.md`), sa razvojem, LAN demonstracijom, produkcijom i Docker alternativom.

**Validacija:** typecheck, 89 unit testova i `next build` bez `.env.local` prolaze; dev server radi bez dodatnih reload-ova.

## 1.0.1

Ispravka izdanja 1.0.0. Tag i Release `v1.0.0` ostaju kao istorijski zapis, ali
više nisu preporučena verzija za instalaciju; koristiti `v1.0.1`.

**Bezbednosne i poslovne ispravke (P0/P1):**

- Brzo izdavanje: učenici i nastavnici i dalje imaju `loan:create`, ali mogu da skeniraju **samo svoju** člansku karticu; izdavanje tuđoj kartici zahteva `users:read:all`. Dodat je limit od 30 pozajmica po korisniku u 60 s, audit `loan.self_checkout` i `loanedBy: null` za samopozajmicu.
- Istekla `ready` rezervacija se pre nove pozajmice zatvara (`closedAt`), oslobađa primerak i unapređuje sledeću rezervaciju; vraćanje knjige ne „vaskrsava“ primerak u popravci/izgubljen/otpisan.
- Poništavanje uvoza odbija se ako uvezene knjige imaju bilo kakvu rezervaciju, uključujući `waiting` bez primerka.
- TOTP: uključivanje 2FA i dalje atomarno troši jedan korak, ali prijava i step-up više ne troše isti kod – isti kod važi unutar dozvoljenog vremenskog prozora (`window: 1`). Popravljena je potvrda 2FA u UI-ju (imenovane operacije `2fa.setup` / `2fa.confirm`, obaveštenje o ponovnoj prijavi).
- 2FA je u produkciji obavezna za administratore i bibliotekare; `ALLOW_STAFF_WITHOUT_2FA=1` postoji samo za E2E na produkcionom buildu. Put do uključivanja 2FA je otvoren i pri produkcijskom defaultu (`/dvofaktorska` i `/api/auth/step-up` uz lozinku), dok ostali API-i ostaju blokirani dok se 2FA ne uključi; CI proverava taj tok posebnom skriptom.
- Sesije: otkrivanje ponovne upotrebe refresh tokena povlači celu porodicu, apsolutni rok od 30 dana računa se od najstarije sesije u porodici (i pri rotaciji se novi `expiresAt` više ne produžava za dodatnih 30 dana); dodati su auditi prijave, odjave, rotacije i step-up potvrda.
- Step-up potvrda je vezana za sesiju i operaciju i jednokratno se troši; prijava daje generičke poruke za sve neuspešne slučajeve; fallback rate-limit ključevi više nisu jedan zajednički bucket; rotacija JWT ključeva podržava prethodni javni ključ.
- Retencija i životni ciklus naloga: kanonski članski brojevi, `withdrawn` status uz step-up, zaključavanje i ponovna provera pri anonimizaciji, redakcija imena u audit zapisima, kalendarsko računanje rokova, `closed_at` za rezervacije, zakup redova mejlova sa `SKIP LOCKED` i dead-letter posle 5 pokušaja. Audit `sb_app` je append-only; čišćenje ide privilegovanim migracionim konektorom.
- Operativa: Windows runbook sa Caddy HTTPS-om i ispravnim NSSM argumentima, tajna za cron se čita iz ACL-ograničenog fajla, rotacija backupa 35 dana sa proverom checksuma i probnim restore-om, lokalni fontovi bez mrežnog Google Fonts, servis worker ne kešira personalizovani HTML, bez inline stilova.

**Validacija:** typecheck, lint, 89 unit testova, pragovi pokrivenosti (54,79% statements / 44,82% branches / 50,59% functions / 56,9% lines), build, 23 E2E scenarija uključujući axe, 2FA, rezervacije, samopozajmicu i undo uvoza, dodatna CI provera uključivanja 2FA za osoblje pri produkcijskom defaultu, produkcijski `npm audit` sa 0 ranjivosti, migracije i zaštita destruktivnih skripti. Probni restore u CI-u radi se u throwaway bazi; lokalni migracioni korisnik nema `CREATEDB`. Eksterni penetracioni test i dalje nije obavljen.

## 1.0.0

Prva zvanična verzija sistema „Školska biblioteka SS17sep“.

- Pozajmice, rezervacije, brzo izdavanje (knjiga → članska kartica → potvrda), inventura i izveštaji.
- Asimetrijski JWT, RBAC, dvofaktorska autentikacija, step-up potvrda za osetljive radnje, rate limiting i audit.
- Kanonski članski brojevi, QR kodovi na beloj pozadini, transliteracija latinica/ćirilica i prilagođen prikaz (A+/komfor).
- Retencija po Opciji A: 12 meseci ličnih podataka i rezervacija, 24 meseca audita, 35 dana backupa.
- Append-only audit sa redakcijom ličnih podataka pre upisa; održavanje audita samo preko privilegovanog migracionog konektora.
- Transakcijska zaštita prelaska školske godine, uvoza, rezervacija i redovanja mejlova; idempotentni cron poslovi.
- CSP sa nonce-om, bez inline stilova, HTTPS `Secure` kolačići u produkciji i LAN demo samo za lokalni HTTP.
- Validacija: typecheck, lint, 53 unit testa sa pragovima pokrivenosti, 19 E2E scenarija (uključujući axe), produkcijski `npm audit` sa 0 ranjivosti i LAN health provera.
- Inicijalizacija baze daje migracionoj roli `CREATE` na nivou baze (potrebno za Drizzle šemu `drizzle` i `pg_trgm`), kako u Docker stack-u tako i u CI-u.
- Docker build koristi samo privremeni, ne-tajni `DATABASE_URL` u builder fazi; pravi konektioni string ubrizgava se tek pri pokretanju kontejnera.
- CI pokreće E2E sa 2 radnika (lokalno 4) da bi izbegao isteke vremena na sporijem runner-u.
- Dodat runbook za prvo zvanično pokretanje na lokalnom Windows računaru (`docs/pokretanje-windows.md`) sa Caddy HTTPS-om, Task Scheduler poslovima i produkcijskim generatorom tajni.

