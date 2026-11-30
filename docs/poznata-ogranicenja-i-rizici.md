# Poznata ograničenja i preostali rizici

## Ograničenja

- **SMTP nije konfigurisan:** podsetnici i sistemski mejlovi neće biti dostavljeni korisnicima dok se ne podese `SMTP_*` promenljive i ne proveri slanje. U developmentu se poruke samo evidentiraju/loguju. Opciono za 1.0; potvrđuje se pre go-live.
- **Google Sign-In nije konfigurisan:** prijava školskim Google nalogom je dostupna tek uz `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` i podešene dozvoljene domene u admin podešavanjima. Sistem ne kreira naloge automatski. Opciono za 1.0; potvrđuje se pre go-live.
- **Eksterni penetracioni test nije urađen:** bezbednosni pregled je interni; nezavisni test i formalna sertifikacija su preporučeni pre šire produkcije. Opciono za 1.0; potvrđuje se pre go-live.
- **Hosting je potvrđen:** primarni put je lokalni Windows računar u školi (Node + PostgreSQL + Caddy). Docker/Compose na VPS-u u Srbiji/EU je alternativa, ne pretpostavka za 1.0. Vidi `docs/deploy.md`.
- **PWA offline režim je ograničen:** service worker kešira hashiranu statiku i PWA resurse; HTML navigacije uvek idu na mrežu, a `/api/*` i lične rute se ne keširaju. Potpuni offline rad sa podacima korisnika nije predviđen.
- **Pretraga tuđih profila:** funkcionalnost zavisi od postojeće UI/API podrške po ulozi; svaka takva pretraga mora ostati auditovana u skladu sa zahtevima.
- **Lokalizacija/prevod podataka iz baze:** naziv knjiga i korisnički unet sadržaj se prikazuju uz transliteraciju gde je primenjivo, ali semantički prevod tuđeg sadržaja nije moguć.
- **Docker cron:** u `docker-compose.yml` cron radi u petlji (15 min) i dnevnoj retenciji; za strogo tačan raspored koristiti sistemski cron/Task Scheduler.
- **QA na stvarnom telefonu nije obavljen:** E2E i emulirani viewporti (360/390/1440 px) prolaze, ali prijavu, 2FA i skeniranje QR koda treba proveriti na uređaju koji će se koristiti u školi.

## Preostali rizici

| Rizik | Opis | Mitigacija / sledeći korak |
|---|---|---|
| Ranjivosti u zavisnostima | Nakon prelaska na `next@16.4.6` i `uuid@11.1.1`, `npm audit --omit=dev` prijavljuje **0 ranjivosti** u produkciji. Ukupno ostaje 7 umerenih, isključivo u dev/toolchain lancu (`drizzle-kit`/`esbuild`/`glob`/`minimatch`) | CI gate (`npm audit --omit=dev --audit-level=moderate`) čuva produkciono stanje; dev lanac pratiti i nadograđivati po rasporedu uz regresione testove |
| Operativna konfiguracija | Slabe ili nepostavljene tajne, izostanak HTTPS-a, otvoren `/api/cron` bez mrežnih ograničenja | Obavezna provera pre go-live (`docs/deploy.md`), secret manager, jak `CRON_SECRET`, TLS, reverse proxy; prijava ranjivosti u `SECURITY.md` |
| Isporuka email poruka | Bounce/spam, zavisnost od provajdera | Konfigurisati pouzdan SMTP, SPF/DKIM/DMARC, pratiti red mejlova |
| Backup i oporavak | Nepoštovanje procedure ili netestirani backup dovodi do gubitka podataka | Automatski `pg_dump` sa rotacijom i mesečni probni restore (`docs/runbook-oporavak.md`) |
| Ljudski faktor | Greške pri unosu, deljenje naloga, nepažnja sa rezervnim kodovima | Obuka bibliotekara, 2FA, najmanje privilegije, audit pregled |
| Nepokriveni bezbednosni scenariji | Nema eksternog penetracionog testa i formalne sertifikacije | Pre šire produkcije sprovesti nezavisni bezbednosni pregled |

## Pretpostavke

- Aplikacija se pokreće iza TLS reverse proxy-ja u produkciji (Caddy u priloženom stack-u).
- PostgreSQL je adekvatno zaštićen mrežno i pristup mu imaju samo ovlašćeni servisi/administratori.
- Škola obezbeđuje organizacione mere (odgovorna lica, obuka, procedura za incidente) kao dopunu tehničkim kontrolama.
- Podaci o učenicima ostaju u Srbiji/EU; cloud van EU se ne koristi.
