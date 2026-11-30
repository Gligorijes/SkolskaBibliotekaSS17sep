# Runbook – backup i oporavak sistema

Dokument opisuje postupke za rezervne kopije, proveru i oporavak aplikacije i baze podataka.

## 1. Šta se čuva

- **PostgreSQL baza** – jedini izvor istine (korisnici, katalog, pozajmice, audit, podešavanja). Prioritet br. 1.
- **Konfiguracija** – `.env` / tajne u secret manageru (nikad u gitu), reverse proxy/TLS konfiguracija.
- **Izvorni kod** – u Git repozitorijumu.
- **Otpremnjeni fajlovi** – ako se koriste lokalno (npr. korice), uključiti u backup direktorijuma; podrazumevano su korice spoljne URL reference.
- **Lista čestih lozinki** – `data/common-passwords.txt` deo je slike aplikacije (ne čuva se u backupu baze).

Postojeći administratorski i bibliotekarski nalozi se **nikada** ne menjaju seed skriptom, uvozom ni alatom za oporavak; izmene se rade samo kroz ovlašćeni tok uz step-up potvrdu i audit zapis.

## 2. Backup baze (PostgreSQL)

### Ručno (primer)

```bash
# Puna logička kopija (custom format, kompresovano)
pg_dump -Fc -h <host> -U sb_migrate -d biblioteka_dev -f backup_$(date +%F).dump

# SQL format (čitljiv, sporiji restore za velike baze)
pg_dump -h <host> -U sb_migrate -d biblioteka_dev > backup_$(date +%F).sql
```

Na Windows-u koristiti `pg_dump.exe` iz `C:\Program Files\PostgreSQL\17\bin\`.

### Preporuke
- **Učestalost:** najmanje dnevno; za intenzivnu upotrebu razmotriti češće + WAL arhiviranje/PITR.
- **Čuvanje:** najmanje 2 kopije na odvojenim lokacijama; šifrovati kopije u mirovanju.
- **Retencija backup-a:** 35 dana (`BACKUP_RETENTION_DAYS`) za sve kopije (dnevne i mesečne), u skladu sa politikom Opcija A.
- **Windows skripta:** `npm.cmd run db:backup` piše predvidiv naziv `backups\backup_YYYY-MM-DD.dump` (uz `-HHMMSS[-N]` ako fajl već postoji), proverava ga `pg_restore --list`, upisuje `.sha256` i rotira samo svoje `backup_*.dump` i `.sha256` fajlove starije od retencije. Nikad ne prepisuje postojeću kopiju.
- **Docker skripta:** `deploy/backup.sh` koristi `backups/daily` i `backups/monthly`, piše otisak `.sha256` i heartbeat `backup.ok`; rotacija briše i dump i prateći otisak.
- **Provera:** mesečno raditi test restore na odvojenom okruženju; obavezno zabeležiti datum, izvršioca i rezultat kao dokaz za go-live.

### Automatska provera u CI-u
CI ne zadovoljava se samo proverom kontrolnog zbira: pokreće `deploy/backup.sh once`, proverava da je stari veštački fajl rotiran, zatim pravi throwaway bazu `biblioteka_restore_ci`, restoruje dump sa `pg_restore --exit-on-error` i proverava da postoje korisnici i knjige i da `sb_app` i dalje nema `UPDATE/DELETE` nad `audit_logs`. Baza se posle provere briše. Detalj koraka nalazi se u `.github/workflows/ci.yml`.

## 3. Oporavak baze

1. **Zaustaviti aplikaciju** (sprečiti nove upise i delimično stanje):
   ```bash
   docker compose stop app cron
   ```
2. **Kreirati praznu bazu** (ili koristiti postojeću po proceduri):
   ```bash
   createdb -h <host> -U postgres biblioteka_restore
   ```
3. **Restore:**
   ```bash
   pg_restore -h <host> -U sb_migrate -d biblioteka_restore --clean --if-exists backup_YYYY-MM-DD.dump
   ```
   Za SQL: `psql -h <host> -U sb_migrate -d biblioteka_restore -f backup.sql`
4. **Provera integriteta:** prijava, pretraga kataloga, prikaz pozajmica, pregled audit loga. Proveriti i statuse naloga (`active`, `graduate`, `archived`, `anonymized`, `withdrawn`) i da nalozi osoblja nisu anonimizirani.
5. **Prebacivanje:** ažurirati `DATABASE_URL` na obnovljenu bazu i ponovo pokrenuti aplikaciju.
6. **Posle restore-a:** pokrenuti `/api/cron` ručno, sa tokenom pročitanim iz ACL-ograničenog fajla (`docs/pokretanje-windows.md` §8), da se obrade zaostali poslovi po potrebi. Token se ne upisuje u komandu ni u evidenciju zadatka.

## 4. Oporavak aplikacije

- Ponovna instalacija iz gita: `git checkout <tag/commit> && npm ci && npm run build && npm start` (ili redeploy Docker image-a).
- Proveriti da `.env` sadrži ispravne ključeve (JWT ključevi moraju odgovarati postojećim tokenima/sesijama; rotacija ključeva zahteva ponovnu prijavu korisnika).
- Pokrenuti migracije ako je verzija šeme novija: `npm run db:migrate`. Migracije `0003`–`0006` dodaju status naloga, `last_totp_step`, oznake za mature/odjavljene korisnike, parcijalne jedinstvene indekse, FTS indeks `books_search_fts_idx`, kanonski članski broj, atomarno preuzimanje redova mejlova, `withdrawn` status, `reservations.closed_at` i retencione indekse.
- Ne pokretati `db:seed` nad obnovljenom bazom sa stvarnim podacima: seed zahteva `ALLOW_DESTRUCTIVE_SEED=1` i `SEED_PASSWORD` od najmanje 12 znakova i briše postojeće tabele (`mustChangePassword` je podrazumevano uključen; CI koristi `SEED_MUST_CHANGE_PASSWORD=0`).

## 5. Incidenti i bezbednosni događaji

- U slučaju sumnje na kompromitaciju: **odmah** rotirati JWT ključeve, `FIELD_ENCRYPTION_KEY` (uz plan migracije šifrovanih podataka), `CRON_SECRET`, lozinke baze i SMTP/Google tajne; poništiti sve sesije (brisanje/rotacija refresh tokena). Heševi za IP/token/stepup/csrf izvode se iz iste tajne uz domensku separaciju; legacy heševi ostaju čitljivi, pa rotaciju planirati postepeno.
- Step-up potvrde su jednokratne i troše se pri prvoj upotrebi (uvoz, undo, purge, retencija, podešavanja, prelazak godine, odluke o zahtevima za izmenu podataka, isključivanje 2FA); posle incidenta ih za osetljive radnje tražiti ponovo. Revokacija sesije proverava se pri svakom zahtevu, a neuspešne prijave se ograničavaju po IP adresi, korisniku i njihovoj kombinaciji, uz upozorenja.
- Evidentirati incident u registru (`/admin/incidenti`) i proceniti obavezu obaveštavanja prema ZZPL-u (čl. 33-34).
- Sačuvati logove i kopiju baze za forenzičku analizu pre većih izmena.
- **Pražnjenje celog fonda** (`/admin/fond/purge` ili `db:purge-books`) je administratorima dostupno samo uz `ALLOW_DESTRUCTIVE_PURGE=1`. Pre uključivanja: napraviti i proveriti rezervnu kopiju, dobiti odobrenje škole i zabeležiti datum/učesnike. Posle operacije prekidač ponovo isključiti.

## 6. Checklista posle oporavka

- [ ] Aplikacija se podiže bez grešaka, HTTPS radi
- [ ] Prijava, 2FA i osnovni tokovi (katalog, pozajmica, razduženje) rade
- [ ] Cron endpoint vraća `ok: true` sa validnim tajnim tokenom
- [ ] Poslednji backup je potvrđen i dokumentovan (datum, lokacija, ko je radio)
- [ ] Statusi naloga i retencija su u skladu sa politikom; maturanti su arhivirani posle 90 dana bez otvorenih pozajmica, osoblje nije anonimizirano
- [ ] Administratorski i bibliotekarski nalozi nisu izmenjeni; step-up potvrde za osetljive radnje traže se ponovo
- [ ] Korisnici su obavešteni ako je došlo do prekida ili incidenta
