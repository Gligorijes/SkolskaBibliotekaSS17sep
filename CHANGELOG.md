# Istorija izmena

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
