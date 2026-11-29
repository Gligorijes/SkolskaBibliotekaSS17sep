# Predlozi za unapređenje

## Kratkoročno

- ~~**E2E automatizacija:** uključiti Playwright testove u CI~~ — **urađeno:** `.github/workflows/ci.yml` pokreće typecheck, lint, unit testove, migracije/seed, build i E2E na Postgresu.
- ~~**ESLint:** `npm run lint` nije imao konfiguraciju~~ — **urađeno:** `eslint.config.mjs` (ESLint 9 flat config) i `eslint .` u skriptama; lint je čist.
- ~~**Rešavanje ranjivosti zavisnosti:** migrirati Vitest/Vite toolchain na kompatibilne verzije, ažurirati ESLint/Next lint ekosistem i uvesti CI politiku za `npm audit`~~ — **urađeno:** `next`/`eslint-config-next` 16.4.6, native ESLint flat config, `uuid` override na 11.1.1 i `npm audit --omit=dev` u CI. Produkcijski audit: 0 ranjivosti; preostalo je 7 umerenih samo u dev/toolchain lancu (`drizzle-kit`/`esbuild`/`glob`/`minimatch`).
- ~~**Proširenje E2E pokrića na fond:**~~ — **urađeno:** `tests/e2e/fond.spec.ts` pokriva ručni unos, izmenu i dodavanje primerka; testovi sami kreiraju/uklanjaju podatke, rade na praznom fondu i proveravaju vidljivost ulaza za obe uloge.
- ~~**Kontrolisana promena ličnih podataka uz odobrenje bibliotekara:**~~ — **urađeno:** zahtev sa strane učenika/nastavnika, evidencija u bazi, odluka uz step-up i audit, uz zabranu samoodobrenja i strogu listu polja. E2E tok je u `tests/e2e/promena-podataka.spec.ts`, unit testovi u `tests/profile-change.test.ts` (**53 unit / 19 E2E** ukupno).
- ~~**Proširenje E2E pokrića na pozajmice/razduženje:**~~ — **urađeno:** `tests/e2e/izdavanje.spec.ts` pokriva izbor knjige, skeniranje QR članske karte sa prefiksom `SB17SEP:`, potvrdu i vraćanje; jedinica za normalizaciju je u `tests/member-code.test.ts`. Preostaje E2E za rezervacije, admin tokove i 2FA.
- ~~**Cron raspored:** podsetnici/isteke svakih 15 minuta i retencija dnevno~~ — **urađeno** u `docker-compose.yml`; minutačno precizno zakazivanje i dalje zahteva sistemski cron/Task Scheduler.
- **Produkcioni hardening:** provera TLS konfiguracije, `DB_SSL`, security headera na proxy nivou, rotacija tajni i ograničenje mrežnog pristupa `/api/cron` i bazi.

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
