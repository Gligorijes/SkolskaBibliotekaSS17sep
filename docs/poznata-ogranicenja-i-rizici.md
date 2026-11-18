# Poznata ograničenja i preostali rizici

## Ograničenja

- **SMTP nije konfigurisan:** podsetnici i sistemski mejlovi neće biti dostavljeni korisnicima dok se ne podese `SMTP_*` promenljive i ne proveri slanje. U developmentu se poruke samo evidentiraju/loguju.
- **Google Sign-In nije konfigurisan:** prijava školskim Google nalogom je dostupna tek uz `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` i podešene dozvoljene domene u admin podešavanjima. Sistem ne kreira naloge automatski.
- **E2E testovi nisu izvršeni:** Playwright scenariji postoje, ali zahtevaju instalirane browser-e i pokrenuto okruženje (app + baza + seed podaci) za pouzdano pokretanje.
- **PWA offline režim je ograničen:** obezbeđeni su manifest i ikone; potpuno offline ponašanje i keširanje zavise od dodatne service worker strategije koja nije potpuno implementirana.
- **Pretraga tuđih profila:** funkcionalnost zavisi od postojeće UI/API podrške po ulozi; svaka takva pretraga mora ostati auditovana u skladu sa zahtevima.
- **Lokalizacija/prevod podataka iz baze:** naziv knjiga i korisnički unet sadržaj se prikazuju uz transliteraciju gde je primenjivo, ali semantički prevod tuđeg sadržaja nije moguć.
- **Docker cron servis:** u priloženom `docker-compose.yml` cron radi u jednostavnoj petlji (dnevno); za precizniji raspored (npr. svakih 15 min) koristiti sistemski cron/Task Scheduler ili prilagoditi servis.

## Preostali rizici

| Rizik | Opis | Mitigacija / sledeći korak |
|---|---|---|
| Ranjivosti u dev zavisnostima | `npm audit` prijavljuje 31 ranjivost (9 moderate, 20 high, 2 critical), uključujući `vitest`/`tinypool`/`vite` lanac; `vitest@^5.1.1` blokiran peer konfliktom | Planirati migraciju test toolchain-a, redovan audit i CI kontrola; proceniti uticaj kao primarno dev/CI |
| Operativna konfiguracija | Slabe ili nepostavljene tajne, izostanak HTTPS-a, otvoren `/api/cron` bez mrežnih ograničenja | Obavezna provera pre produkcije (checklist), secret manager, jak `CRON_SECRET`, TLS, reverse proxy |
| Isporuka email poruka | Bounce/spam, zavisnost od provajdera | Konfigurisati pouzdan SMTP, SPF/DKIM/DMARC, pratiti red mejlova |
| Backup i oporavak | Nepoštovanje procedure ili netestirani backup dovodi do gubitka podataka | Redovne automatske kopije i periodični test restore (videti runbook) |
| Ljudski faktor | Greške pri unosu, deljenje naloga, nepažnja sa rezervnim kodovima | Obuka bibliotekara, 2FA, najmanje privilegije, audit pregled |
| Nepokriveni bezbednosni scenariji | Nema eksternog penetracionog testa i formalne sertifikacije | Pre šire produkcije sprovesti nezavisni bezbednosni pregled |

## Pretpostavke

- Aplikacija se pokreće iza TLS reverse proxy-ja u produkciji.
- PostgreSQL je adekvatno zaštićen mrežno i pristup mu imaju samo ovlašćeni servisi/administratori.
- Škola obezbeđuje organizacione mere (odgovorna lica, obuka, procedura za incidente) kao dopunu tehničkim kontrolama.
