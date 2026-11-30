# Predlozi za unapređenje

## Kratkoročno

- ~~**E2E automatizacija:** uključiti Playwright testove u CI~~ — **urađeno:** `.github/workflows/ci.yml` pokreće typecheck, lint, unit testove, migracije/seed, build i E2E na Postgresu.
- ~~**ESLint:** `npm run lint` nije imao konfiguraciju~~ — **urađeno:** `eslint.config.mjs` (ESLint 9 flat config) i `eslint .` u skriptama; lint je čist.
- ~~**Rešavanje ranjivosti zavisnosti:** migrirati Vitest/Vite toolchain na kompatibilne verzije, ažurirati ESLint/Next lint ekosistem i uvesti CI politiku za `npm audit`~~ — **urađeno:** `next`/`eslint-config-next` 16.4.6, native ESLint flat config, `uuid` override na 11.1.1 i `npm audit --omit=dev` u CI. Produkcijski audit: 0 ranjivosti; preostalo je 7 umerenih samo u dev/toolchain lancu (`drizzle-kit`/`esbuild`/`glob`/`minimatch`).
- ~~**Proširenje E2E pokrića na fond:**~~ — **urađeno:** `tests/e2e/fond.spec.ts` pokriva ručni unos, izmenu i dodavanje primerka; testovi sami kreiraju/uklanjaju podatke, rade na praznom fondu i proveravaju vidljivost ulaza za obe uloge.
- ~~**Kontrolisana promena ličnih podataka uz odobrenje bibliotekara:**~~ — **urađeno:** zahtev sa strane učenika/nastavnika, evidencija u bazi, odluka uz step-up i audit, uz zabranu samoodobrenja i strogu listu polja. E2E tok je u `tests/e2e/promena-podataka.spec.ts`, unit testovi u `tests/profile-change.test.ts`. Tačan broj testova vidi se u poslednjem CI izveštaju; brojevi iz starijih izveštaja nisu fiksna obaveza.
- ~~**Proširenje E2E pokrića na pozajmice/razduženje:**~~ — **urađeno:** `tests/e2e/izdavanje.spec.ts` pokriva izbor knjige, skeniranje QR članske karte sa prefiksom `SB17SEP:`, potvrdu i vraćanje; jedinica za normalizaciju je u `tests/member-code.test.ts`. Ispravka brzog izdavanja (RBAC/self-checkout), isteklih rezervacija i zaštita undo-a uvoza imaju unit i E2E pokriće (`tests/e2e/samopozajmica.spec.ts`, `tests/e2e/rezervacije.spec.ts`, `tests/e2e/uvoz-undo.spec.ts`). E2E za sve admin tokove još nije potpun.
- ~~**2FA i sesije:**~~ — **urađeno:** unit testovi (`tests/totp.test.ts`, `tests/session.test.ts`), E2E prijave sa 2FA, ponovne prijave i odbijanja replay-a (`tests/e2e/dvofaktorska.spec.ts`) i CI provera da osoblje bez 2FA može da pokrene uključivanje pri produkcijskom defaultu (`npm run test:staff-2fa`). Popravljen je UI step-up tok sa imenovanim operacijama (`2fa.setup` / `2fa.confirm`) i porukom o ponovnoj prijavi; `verifyTwoFactor()` ne troši TOTP korak, rotacija sesije poštuje apsolutni rok od 30 dana, a `/dvofaktorska` i `/api/auth/step-up` ostaju dostupni pre uključivanja 2FA. Route-level integraciono pokriće ostalih auth/session ruta i dalje je ograničeno.
- ~~**Rate limiting prijave:**~~ — **urađeno:** uklonjen je jedan zajednički fallback bucket za neuspešne prijave; ključevi su po IP adresi, korisniku i paru korisnik/IP, uz viši prag za nepouzdane UA/jezik otiske.
- ~~**Cron raspored:** podsetnici/isteke svakih 15 minuta i retencija dnevno~~ — **urađeno** u `docker-compose.yml` i Task Scheduler/cron primerima; minutačno precizno zakazivanje i dalje zahteva sistemski cron/Task Scheduler. Tajna se čita iz ACL-ograničenog fajla, ne iz definicije zadatka.
- **Produkcioni hardening:** provera TLS konfiguracije, `DB_SSL`, security headera na proxy nivou, rotacija tajni i ograničenje mrežnog pristupa `/api/cron` i bazi.
- **QA na stvarnim uređajima:** emulirani viewporti (360/390/1440 px) su provereni; pre go-live obaviti prijavu, skeniranje QR-a i čitanje na stvarnom telefonu koji će se koristiti u školi.
- **Eksterni bezbednosni pregled:** **još nije obavljen**; zakazati nezavisni penetracioni test pre šire produkcije. Interni pregled nije zamena za njega.

## Srednjoročno

- **Service worker i offline iskustvo:** strategija keširanja za katalog i ključne statičke resurse, uz jasne granice za podatke u realnom vremenu.
- **Napredniji uvoz:** mapiranje kolona u UI-ju, podrška za ažuriranje postojećih zapisa, detaljniji izveštaj o greškama i rollback/preview sesije.
- **Upravljanje nalozima:** samouslužna registracija samo ako škola to odobri (uz strogu proveru domena i odobrenje), masovno kreiranje naloga sa sigurnom distribucijom privremenih lozinki.
- **Obaveštavanja:** in-app notifikacije pored email-a, podešavanje preferencija po tipu događaja.

## Dugoročno

- **Integracije:** povezivanje sa školskim informacijskim sistemom (ako postoji) za sinhronizaciju odeljenja/profila uz DPIA i ugovore o obradi.
- **Napredna analitika:** anonimne/statističke dashboard-e za fond i čitanost, uz strogo poštovanje minimalizacije.
- **Višejezičnost interfejsa:** pored pisma (ćirilica/latinica), opcioni prevodi UI labela za strane korisnike, bez promene obrade ličnih podataka.
- **Formalna bezbednosna provera:** periodični eksterni penetracioni testovi i ažuriranje dokumentacije usklađenosti (ZZPL, interne politike škole).
