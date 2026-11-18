# Runbook – backup i oporavak sistema

Dokument opisuje postupke za rezervne kopije, proveru i oporavak aplikacije i baze podataka.

## 1. Šta se čuva

- **PostgreSQL baza** – jedini izvor istine (korisnici, katalog, pozajmice, audit, podešavanja). Prioritet br. 1.
- **Konfiguracija** – `.env` / tajne u secret manageru (nikad u gitu), reverse proxy/TLS konfiguracija.
- **Izvorni kod** – u Git repozitorijumu.
- **Otpremnjeni fajlovi** – ako se koriste lokalno (npr. korice), uključiti u backup direktorijuma; podrazumevano su korice spoljne URL reference.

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
- **Retencija backup-a:** uskladiti sa internom politikom (npr. 30 dnevnih + 12 mesečnih).
- **Provera:** mesečno raditi test restore na odvojenom okruženju.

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
4. **Provera integriteta:** prijava, pretraga kataloga, prikaz pozajmica, pregled audit loga.
5. **Prebacivanje:** ažurirati `DATABASE_URL` na obnovljenu bazu i ponovo pokrenuti aplikaciju.
6. **Posle restore-a:** pokrenuti `/api/cron` ručno (sa `CRON_SECRET`) da se obrade zaostali poslovi po potrebi.

## 4. Oporavak aplikacije

- Ponovna instalacija iz gita: `git checkout <tag/commit> && npm ci && npm run build && npm start` (ili redeploy Docker image-a).
- Proveriti da `.env` sadrži ispravne ključeve (JWT ključevi moraju odgovarati postojećim tokenima/sesijama; rotacija ključeva zahteva ponovnu prijavu korisnika).
- Pokrenuti migracije ako je verzija šeme novija: `npm run db:migrate`.

## 5. Incidenti i bezbednosni događaji

- U slučaju sumnje na kompromitaciju: **odmah** rotirati JWT ključeve, `FIELD_ENCRYPTION_KEY` (uz plan migracije šifrovanih podataka), `CRON_SECRET`, lozinke baze i SMTP/Google tajne; poništiti sve sesije (brisanje/rotacija refresh tokena).
- Evidentirati incident u registru (`/admin/incidenti`) i proceniti obavezu obaveštavanja prema ZZPL-u (čl. 33-34).
- Sačuvati logove i kopiju baze za forenzičku analizu pre većih izmena.

## 6. Checklista posle oporavka

- [ ] Aplikacija se podiže bez grešaka, HTTPS radi
- [ ] Prijava, 2FA i osnovni tokovi (katalog, pozajmica, razduženje) rade
- [ ] Cron endpoint vraća `ok: true` sa validnim tajnim tokenom
- [ ] Poslednji backup je potvrđen i dokumentovan (datum, lokacija, ko je radio)
- [ ] Korisnici su obavešteni ako je došlo do prekida ili incidenta
