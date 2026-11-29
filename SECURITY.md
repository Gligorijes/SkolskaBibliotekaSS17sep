# Bezbednosna politika

## Podržane verzije

| Verzija | Status |
| --- | --- |
| 1.0.x | Podržana – bezbednosne ispravke se objavljuju u najnovijem 1.0.x izdanju |
| < 1.0 | Nije podržana – ne koristiti u produkciji |

## Prijava ranjivosti

Molimo da ranjivosti ne prijavljujete kroz javne GitHub issue-ove.

- **Kontakt:** `skolalajkovac@gmail.com` (javni kontakt škole; u subjektu obavezno napisati „Bezbednost biblioteke“). Ako škola odredi namenski bezbednosni e-mail, on ima prioritet i unosi se u ovu politiku pre produkcijskog puštanja.
- **Šta poslati:** opis problema, korake za reprodukciju, zahvaćenu verziju, uticaj i (po mogućstvu) predlog ispravke. Nemojte slati lozinke, tokene ni lične podatke učenika.
- **Rokovi:** potvrda prijema u roku od 3 radna dana, procena u roku od 10 dana, ispravka ili ublažavanje u roku od 30 dana za potvrđene ranjivosti. Za kritične probleme rok je 72 sata za privremenu meru.
- **Objavljivanje:** koordinator obaveštava podnosioca kada je ispravka objavljena; javna objava detalja se usklađuje sa školom.

## Obim

Aplikacija (Next.js server i API), Docker kompozicija, skripte za migraciju/backup i javna dokumentacija u ovom repozitorijumu.

## Van obima

Socijalni inženjering zaposlenih, fizički pristup serveru/korisničkim uređajima, volumetric DoS i napadi na infrastrukturu koju obezbeđuje hosting provider.

## Napomene za produkciju

- Tajne se nikad ne čuvaju u repozitorijumu; koristi se `.env.local` / secret manager.
- `LAN_DEMO=1` se koristi **samo** za lokalni HTTP prikaz; u produkciji važe HTTPS i `Secure` kolačići.
- Audit zapisi su append-only; lični podaci se redaktuju pre upisa (`lib/audit.ts`).
