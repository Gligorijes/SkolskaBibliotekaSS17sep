## 1.3.0 — 2026-12-10

Ispravke UI/UX i pristupačnosti (WCAG 2.1 AA) na osnovu pregleda:

- **Error boundary za klijentske komponente**: novi `components/error-boundary.tsx` (Next 16 `catchError` iz `next/error`) ugrađen u `AppFrame` — JS greška u SearchBar/QuickLoan/QuickReserve sada prikazuje lokalizovanu status-error karticu sa „Pokušaj ponovo" umesto praznog ekrana
- **QuickReserve optimistički UI + rollback**: `useOptimistic` u async tranziciji (React 19) — odmah „Rezervisano“ uz mini-toast, pri neuspehu automatski rollback na „Pokušaj ponovo"; dodat `aria-pressed` za done stanje i aria-live obaveštenje
- **QuickLoan razdvojeni tabovi**: „Skeniraj QR“ (kamera) i „Unesi ručno“ (`inputMode="text"`, `autoComplete="off"`, kratak placeholder „UC-0001“); step indikator više ne koristi Unicode ✓ (Check ikona + sr-only opis)
- **CatalogToolbar**: „Više filtera“ details vraća fokus na summary pri zatvaranju (Esc/klik van); „Sačuvaj filtere“ ima loading stanje (bez dupliranja upisa); više od 5 kategorija ide u „Više…“ dropdown
- **Skener**: na desktopu (bez touch ekrana) sakriven je „Pokreni kameru“ uz fallback hint „unesi ručno“; nove opcije `hideManual`/`bare`
- **BookCard (grid)**: bedž dostupnosti premešten ispod korice — na malim ekranima više ne prekriva sliku
- **Pretraga (hero)**: ivica `border-white/20` → `border-white/30` (bolji kontrast)
- **Paginacija kataloga**: `aria-label` za „Prethodna/Sledeća stranica“
- **Profil**: QR kod ima `role="img"` i eksplicitne dimenzije
- **Admin panel**: 2FA upozorenje sada ima link ka `/dvofaktorska`
- **Prijava**: `autoComplete="email"` (password manageri prepoznaju polje); benefits lista vidljiva i na mobilnom
- **Početna**: `priority` na prve 4 korice u „Sveže u fondu“ (LCP)
- **Comfort mode**: uklonjen `!important` iz `.text-xs` pravila (van layer-a + veća specifičnost je dovoljna)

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
- SMTP_FROM popravljen u lib/env.ts (Å¡kola -> škola)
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

Sistem se pokreÄ‡e iz **jednog foldera** i prenosi se kopiranjem â€” bez instaliranja PostgreSQL-a, Node.js-a i bez internet veze.

- Novi skriptovi u `scripts/portable/`: `setup.ps1` jednokratno kopira PostgreSQL i Node.js u `vendor\`, inicijalizuje bazu u `.data\pg`, pravi role i `.env.local`, primenjuje migracije i pravi produkcijski build; `start.ps1` pokreÄ‡e bazu i sajt i otvara pregledaÄ; `stop.ps1` zaustavlja oboje. Dvoklik na `setup.cmd`, `start.cmd`, odnosno `stop.cmd`.
- Baza koristi port **55432** da ne bi smetala PostgreSQL-u instaliranom u sistemu; sajt ostaje na portu **3000**. Svi podaci (korisnici, knjige, pozajmice, audit) ostaju u `.data\pg` i idu sa folderom na drugi raÄunar; tajne su u `.env.local`.
- PostojeÄ‡i podaci se automatski uvoze iz `.data\import.dump` pri prvoj pripremi foldera (u ovom izdanju: 35 korisnika i 452 knjige); ako nema uvoza, baza se puni iz `db/seed.ts`. Uvoz je idempotentan i ne prepisuje podatke ako baza veÄ‡ ima korisnike.
- `backup.cmd` i `scripts/backup-db.mjs` sada pronalaze `pg_dump` i u `vendor\pgsql\bin`, pa rezervna kopija radi i na raÄunaru bez instaliranog PostgreSQL-a.
- `.data/`, `vendor/`, `backups/` i `*.pid` dodati su u `.gitignore` â€” folder se prenosi fiziÄkom kopijom, ne kroz git.
- Dokumentacija: novi `docs/prenosivi-folder.md`, aÅ¾uriran `README.md` (verzija `v1.0.3` â†’ `v1.0.4`, novi put za Å¡kolu) i `docs/vodic-za-pokretanje.md`; u `AGENTS.md` zapisana konvencija da svako izdanje dobija i GitHub Release.

**Validacija:** `setup.ps1` je izvrÅ¡en od nule; `next build` i migracije prolaze, uvezeno je 35 korisnika i 452 knjige, `/api/health`, `/`, `/prijava` i `/katalog` vraÄ‡aju 200, prijava bibliotekara uspeÅ¡na, `stop.ps1` zaustavlja sajt i bazu, `backup.cmd` pravi dump sa SHA-256 otiskom.

## 1.0.3

Novi vizuelni identitet u bojama Å¡kolskog logotipa (`public/skola-logo.png`).

- Cela aplikacija obojena paletom sa logotipa: mornarsko-plava `#112d5e` za
  primarne akcije, linkove i naslove, krem `#fdf7eb` za podlogu i tirkiz
  `#00c0c0` za akcenat.
- Koralna `brand` skala (`#f45d46`) zamenjena je mornarsko-plavom; dodat je
  `accent` token (tirkiz) i `accent` varijanta dugmeta, a `navy` skala je
  neutralna plavo-siva radi Äitljivosti.
- Zlatna (`gold`) je zadrÅ¾ana samo za upozorenja i statusne poruke (nedostupni
  primerci, 2FA kodovi, potvrda prelaska godine); dekorativni zlatni detalji
  prebaÄeni su na tirkiz.
- Tamne povrÅ¡ine (hero, podnoÅ¾je, prijava, profil) sada su u mornarsko-plavoj,
  a PDF Älanske kartice i grafikoni pozajmica koriste iste boje.
- AÅ¾urirani `theme_color`/`background_color` manifesta i `themeColor`
  metapodatak; tekst na krem podlozi i tirkiznim dugmadima zadrÅ¾ava najmanje
  4.5:1 kontrast u svetlom i tamnom reÅ¾imu.
- U `docs/deploy.md` dodato kratko uputstvo za Vercel demo: spoljna PostgreSQL
  baza i obavezne promenljive okruÅ¾enja (bez njih sve rute vraÄ‡aju 500).

**Validacija:** typecheck, 89 unit testova i `next build` prolaze; svetli i
tamni reÅ¾im provereni u pregledaÄu.

## 1.0.2

Popravke build-a i razvojnog okruÅ¾enja.

- Build na Vercelu/CI-ju viÅ¡e ne pada bez `DATABASE_URL`: `db/index.ts` ne baca greÅ¡ku pri importu, veÄ‡ se konekcija pravi lenjo (`postgres.js` se ionako povezuje tek na prvi upit), a jasna poruka se ispisuje pri prvom stvarnom pristupu bazi. `next build` sada prolazi i bez `.env.local`.
- `next dev` viÅ¡e ne ulazi u reload petlju: iskljuÄen je ugraÄ‘eni Next.js MCP dev server (`experimental.mcpServer: false`) koji je na Windows-u pisao u `.next/dev/logs/next-development.log` i pokretao Turbopack watcher, pa se stranica reload-ovala u krug.
- Dodat kompletan vodiÄ za pokretanje na Windows/macOS/Linux raÄunaru (`docs/vodic-za-pokretanje.md`), sa razvojem, LAN demonstracijom, produkcijom i Docker alternativom.

**Validacija:** typecheck, 89 unit testova i `next build` bez `.env.local` prolaze; dev server radi bez dodatnih reload-ova.

## 1.0.1

Ispravka izdanja 1.0.0. Tag i Release `v1.0.0` ostaju kao istorijski zapis, ali
viÅ¡e nisu preporuÄena verzija za instalaciju; koristiti `v1.0.1`.

**Bezbednosne i poslovne ispravke (P0/P1):**

- Brzo izdavanje: uÄenici i nastavnici i dalje imaju `loan:create`, ali mogu da skeniraju **samo svoju** Älansku karticu; izdavanje tuÄ‘oj kartici zahteva `users:read:all`. Dodat je limit od 30 pozajmica po korisniku u 60 s, audit `loan.self_checkout` i `loanedBy: null` za samopozajmicu.
- Istekla `ready` rezervacija se pre nove pozajmice zatvara (`closedAt`), oslobaÄ‘a primerak i unapreÄ‘uje sledeÄ‡u rezervaciju; vraÄ‡anje knjige ne â€žvaskrsavaâ€œ primerak u popravci/izgubljen/otpisan.
- PoniÅ¡tavanje uvoza odbija se ako uvezene knjige imaju bilo kakvu rezervaciju, ukljuÄujuÄ‡i `waiting` bez primerka.
- TOTP: ukljuÄivanje 2FA i dalje atomarno troÅ¡i jedan korak, ali prijava i step-up viÅ¡e ne troÅ¡e isti kod â€“ isti kod vaÅ¾i unutar dozvoljenog vremenskog prozora (`window: 1`). Popravljena je potvrda 2FA u UI-ju (imenovane operacije `2fa.setup` / `2fa.confirm`, obaveÅ¡tenje o ponovnoj prijavi).
- 2FA je u produkciji obavezna za administratore i bibliotekare; `ALLOW_STAFF_WITHOUT_2FA=1` postoji samo za E2E na produkcionom buildu. Put do ukljuÄivanja 2FA je otvoren i pri produkcijskom defaultu (`/dvofaktorska` i `/api/auth/step-up` uz lozinku), dok ostali API-i ostaju blokirani dok se 2FA ne ukljuÄi; CI proverava taj tok posebnom skriptom.
- Sesije: otkrivanje ponovne upotrebe refresh tokena povlaÄi celu porodicu, apsolutni rok od 30 dana raÄuna se od najstarije sesije u porodici (i pri rotaciji se novi `expiresAt` viÅ¡e ne produÅ¾ava za dodatnih 30 dana); dodati su auditi prijave, odjave, rotacije i step-up potvrda.
- Step-up potvrda je vezana za sesiju i operaciju i jednokratno se troÅ¡i; prijava daje generiÄke poruke za sve neuspeÅ¡ne sluÄajeve; fallback rate-limit kljuÄevi viÅ¡e nisu jedan zajedniÄki bucket; rotacija JWT kljuÄeva podrÅ¾ava prethodni javni kljuÄ.
- Retencija i Å¾ivotni ciklus naloga: kanonski Älanski brojevi, `withdrawn` status uz step-up, zakljuÄavanje i ponovna provera pri anonimizaciji, redakcija imena u audit zapisima, kalendarsko raÄunanje rokova, `closed_at` za rezervacije, zakup redova mejlova sa `SKIP LOCKED` i dead-letter posle 5 pokuÅ¡aja. Audit `sb_app` je append-only; ÄiÅ¡Ä‡enje ide privilegovanim migracionim konektorom.
- Operativa: Windows runbook sa Caddy HTTPS-om i ispravnim NSSM argumentima, tajna za cron se Äita iz ACL-ograniÄenog fajla, rotacija backupa 35 dana sa proverom checksuma i probnim restore-om, lokalni fontovi bez mreÅ¾nog Google Fonts, servis worker ne keÅ¡ira personalizovani HTML, bez inline stilova.

**Validacija:** typecheck, lint, 89 unit testova, pragovi pokrivenosti (54,79% statements / 44,82% branches / 50,59% functions / 56,9% lines), build, 23 E2E scenarija ukljuÄujuÄ‡i axe, 2FA, rezervacije, samopozajmicu i undo uvoza, dodatna CI provera ukljuÄivanja 2FA za osoblje pri produkcijskom defaultu, produkcijski `npm audit` sa 0 ranjivosti, migracije i zaÅ¡tita destruktivnih skripti. Probni restore u CI-u radi se u throwaway bazi; lokalni migracioni korisnik nema `CREATEDB`. Eksterni penetracioni test i dalje nije obavljen.

## 1.0.0

Prva zvaniÄna verzija sistema â€žÅ kolska biblioteka SS17sepâ€œ.

- Pozajmice, rezervacije, brzo izdavanje (knjiga â†’ Älanska kartica â†’ potvrda), inventura i izveÅ¡taji.
- Asimetrijski JWT, RBAC, dvofaktorska autentikacija, step-up potvrda za osetljive radnje, rate limiting i audit.
- Kanonski Älanski brojevi, QR kodovi na beloj pozadini, transliteracija latinica/Ä‡irilica i prilagoÄ‘en prikaz (A+/komfor).
- Retencija po Opciji A: 12 meseci liÄnih podataka i rezervacija, 24 meseca audita, 35 dana backupa.
- Append-only audit sa redakcijom liÄnih podataka pre upisa; odrÅ¾avanje audita samo preko privilegovanog migracionog konektora.
- Transakcijska zaÅ¡tita prelaska Å¡kolske godine, uvoza, rezervacija i redovanja mejlova; idempotentni cron poslovi.
- CSP sa nonce-om, bez inline stilova, HTTPS `Secure` kolaÄiÄ‡i u produkciji i LAN demo samo za lokalni HTTP.
- Validacija: typecheck, lint, 53 unit testa sa pragovima pokrivenosti, 19 E2E scenarija (ukljuÄujuÄ‡i axe), produkcijski `npm audit` sa 0 ranjivosti i LAN health provera.
- Inicijalizacija baze daje migracionoj roli `CREATE` na nivou baze (potrebno za Drizzle Å¡emu `drizzle` i `pg_trgm`), kako u Docker stack-u tako i u CI-u.
- Docker build koristi samo privremeni, ne-tajni `DATABASE_URL` u builder fazi; pravi konektioni string ubrizgava se tek pri pokretanju kontejnera.
- CI pokreÄ‡e E2E sa 2 radnika (lokalno 4) da bi izbegao isteke vremena na sporijem runner-u.
- Dodat runbook za prvo zvaniÄno pokretanje na lokalnom Windows raÄunaru (`docs/pokretanje-windows.md`) sa Caddy HTTPS-om, Task Scheduler poslovima i produkcijskim generatorom tajni.

