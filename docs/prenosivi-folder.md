# Prenosivi folder — sve u jednom, bez instalacije

Ovaj režim je namenjen školi koja sistem koristi **lokalno na jednom računaru**.
Ceo sajt, baza, Node.js i PostgreSQL nalaze se u folderu projekta. Folder se
kopira na USB ili na drugi računar i tamo nastavi da radi — bez instaliranja
baze, Node.js-a i bez internet veze.

## Šta se nalazi gde

| Putanja | Sadržaj |
| --- | --- |
| `start.cmd` | pokreće bazu i sajt i otvara `http://localhost:3000` |
| `stop.cmd` | zaustavlja sajt i bazu (podaci ostaju sačuvani) |
| `setup.cmd` | jednokratna priprema foldera (kopira binarne fajlove, pravi bazu) |
| `backup.cmd` | pravi rezervnu kopiju baze u `backups\` |
| `.data\pg\` | **svi podaci biblioteke** (baza: učenici, knjige, pozajmice…) |
| `.data\logs\` | logovi PostgreSQL-a i pokretanja |
| `.data\import.dump` | jednokratni uvoz postojećih podataka (ako postoji) |
| `.env.local` | tajne (JWT ključevi, lozinke baze) — nikad u git |
| `vendor\pgsql\` | PostgreSQL 17 binarni fajlovi |
| `vendor\node\` | Node.js runtime |

`.data/`, `vendor/`, `backups/` i `.env.local` su u `.gitignore` i **ne idu u
git**. Folder se prenosi kopiranjem, ne kroz git.

## Prvi put (na računaru gde su već instalirani PostgreSQL 17 i Node.js 22+)

1. Dvoklik na `setup.cmd`.
2. Skripta jednokratno kopira PostgreSQL i Node.js u `vendor\` (~250 MB),
   pravi bazu u `.data\pg`, primenjuje migracije i pravi produkcijski build.
3. Ako postoji `.data\import.dump`, podaci se uvoze u novu bazu. Ako ne
   postoji, baza se puni početnim podacima iz `db/seed.ts`.

PostgreSQL u folderu sluša na portu **55432**, da ne smeta PostgreSQL-u koji je
već instaliran u sistemu (port 5432). Sajt sluša na portu **3000**.

## Svakodnevno korišćenje

- Dvoklik na `start.cmd` → sajt se sam otvara u pregledaču.
- Prozor koji se otvori **ostaje otvoren** dok se sajt koristi; zatvaranjem
  prozora (ili `Ctrl+C`) zaustavlja se sajt.
- `stop.cmd` zaustavlja i sajt i bazu ako je nešto ostalo da radi u pozadini.

Sajt je dostupan samo sa tog računara (`127.0.0.1`). Ako je potrebno da mu
pristupaju i drugi računari u školskoj mreži, koristi se `npm run start:lan`
(vidi `docs/deploy.md`).

## Prelazak na drugi računar

1. `stop.cmd` — baza mora biti zaustavljena da bi kopija bila ispravna.
2. Kopiraj **ceo folder** (uključujući `.data`, `vendor` i `.env.local`) na
   USB ili u mrežni direktorijum.
3. Na drugom računaru (Windows 10/11, 64-bit) dvoklik na `start.cmd`.

Ništa se ne instalira i ništa ne skida sa interneta. Ako je na novom računaru
folder u putanji sa razmacima ili na drugom disku (npr. `E:\Biblioteka`), radi
bez izmena — sve putanje su relativne u odnosu na folder.

> **Ne kopiraj folder dok sajt radi.** PostgreSQL drži otvorene fajlove baze;
> kopija napravljena u toku rada može biti neispravna. Uvek prvo `stop.cmd`.

## Rezervna kopija i oporavak

- `backup.cmd` pravi `backups\backup_YYYY-MM-DD.dump` i `.sha256` otisak.
  Kopije se čuvaju 35 dana, zatim se rotiraju.
- Oporavak je opisan u `docs/runbook-oporavak.md`; za prenosivi folder dovoljno
  je vratiti ceo folder iz kopije (napravljene dok je sajt zaustavljen) ili
  uvesti `.dump` u bazu iz `.data\pg`.
- Za duže čuvanje preporučuje se kopija celog foldera na eksterni disk jednom
  mesečno, pored `backup.cmd`.

## Ažuriranje koda u prenosivom folderu

1. `stop.cmd`.
2. Zameni izvorni kod (osim `.env.local`, `.data`, `vendor`, `backups`).
3. `npm.cmd install` ako su se promenile zavisnosti.
4. `start.cmd -Rebuild` (ili `setup.cmd`) da se napravi novi build, pa
   `start.cmd`.

Migracije baze se primenjuju pokretanjem `setup.cmd` (on preskače uvoz i seed
ako baza već ima korisnike).

## Ograničenja

- Namenjeno **Windows 10/11 64-bit**. PostgreSQL i Node.js binarni fajlovi su
  vezani za arhitekturu i operativni sistem.
- Baza nije šifrovana na nivou fajla; zaštita je nalog Windows-a i fizički
  pristup računaru. Za osetljive podatke uključi BitLocker.
- Ako se folder koristi na računaru gde je port 3000 zauzet, sajt neće moći da
  se pokrene — `start.cmd` ispisuje koji proces drži port.
