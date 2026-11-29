# Istorija izmena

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
