# Priprema podataka za unos u biblioteku

Ovaj dokument opisuje kako se priprema fond knjiga i šta se očekuje pre prvog ozbiljnijeg uvoza.

## Šta je u gitu, a šta nije

Git repozitorijum sadrži **kod, migracije, šablon za uvoz i dokumentaciju**. Ne sadrži:

- `.env.local` sa lozinkama i tajnama (namerno je u `.gitignore`),
- sadržaj baze podataka (korisnike, pozajmice, audit log),
- rezervne kopije (`backups/`, `*.dump` su takođe ignorirani).

Osoba koja preuzme repozitorijum mora sama da:

1. inst PostgreSQL 17 i kreira bazu/role (`scripts/postgres-local-setup.sql`),
2. kopira `.env.example` u `.env.local` i popuni tajne,
3. pokrene `npm.cmd install`, `npm.cmd run db:migrate` i `npm.cmd run db:seed`,
4. unese ili uveze stvarni fond. `db:seed` kreira samo probne korisnike i podešavanja, ne prave knjige.

Dakle: **kloniranjem gita ne dobija se kompletna baza podataka**, već sve što je potrebno da se ona kreira i popuni na kontrolisan način.

## Pre uvoza

1. Napravite rezervnu kopiju:

   ```powershell
   npm.cmd run db:backup
   ```

   Kopija se upisuje u `backups/backup_YYYY-MM-DD.dump` (folder je ignoriran od gita). Provera čitljivosti:

   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" -l backups\backup_YYYY-MM-DD.dump
   ```

2. Pripremite CSV ili XLSX po šablonu `templates/import-knjiga.csv`.

3. Dogovorite sa bibliotekarom koja polja se unose. Lični podaci učenika se **ne** unose u šablon knjiga.

## Šablon i polja

| Zaglavlje u CSV-u | Značenje | Obavezno |
| --- | --- | --- |
| `naslov` | Naslov knjige | da |
| `autor` | Jedan ili više autora; odvojite tačkom-zarezom ili rečju `i` | da |
| `izdavac` | Izdavač | ne |
| `godina` | Godina izdanja | ne |
| `isbn` | ISBN-10/13 | ne |
| `signatura` | UDK/signatura | ne |
| `kategorija` | Kategorija (npr. `Lektira`, `Stručna literatura`) | ne |
| `stranica` | Broj stranica | ne |
| `opis` | Kratak opis | ne |
| `jezik` | `srpski`, `engleski`, ... (podrazumevano `srpski`) | ne |

Primer reda (ćelija sa autorskim imenima može sadržati tačku-zarezom):

```csv
naslov,autor,izdavac,godina,isbn,signatura,kategorija,stranica,opis,jezik
"Putokaz","Ivo Andrić; Meša Selimović","Prosveta",2024,"978-...","823.1","Lektira",214,"Kratak opis.","srpski"
```

Sistem prepoznaje i engleska zaglavlja (`title`, `authors`, `publisher`, `publishYear`, ...), a ćirilica i latinica se normalizuju u pretrazi.

## Tok uvoza

1. Prijavite se kao administrator ili bibliotekar.
2. Otvorite **Administracija → Uvoz i izvoz podataka** (`/admin/uvoz`).
3. Priložite fajl i pokrenite **Analizu** – sistem predlaže mapiranje kolona.
4. Pokrenite **Pregled** – proverite broj validnih redova i eventualne greške.
5. Potvrdite identitet (step-up) i izvršite **Uvoz**.
6. Nakon uvoza dodajte fizičke primerke (inventarni broj i barkod) preko stranice knjige i odštampajte nalepnice sa QR kodom.
7. Proverite katalog (`/katalog`) i nekoliko naslova nasumično.

Ako uvoz nije ispravan, koristite **Undo** iz istorije uvoza ili vraćanje iz rezervne kopije opisano u `docs/runbook-oporavak.md`.

## Napomene

- Uvoz štiti od CSV formula injection (ćelije koje počinju sa `=`, `+`, `-`, `@` dobijaju vodeći apostrof).
- `npm.cmd run db:seed` briše postojeće tabele – ne pokrećite ga na bazi sa stvarnim podacima.
- `npm.cmd run db:purge-books` prazni fond i zahteva `--force`; koristiti samo uz potvrdu bibliotekara.
- Stavke koje se tiču SMTP/Google OAuth podešavanja i bezbednosnog pregleda se u ovoj fazi ne diraju.
