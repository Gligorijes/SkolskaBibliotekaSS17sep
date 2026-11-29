# Klasifikacija podataka

| Klasa | Primeri | Čuvanje | Pristup |
|---|---|---|---|
| **Javno** | Podaci o knjigama (naslov, autor, opis), kontakt škole, politika privatnosti | Katalog, bez roka | Svako |
| **Interno** | Članski broj, razred, odeljenje, profil, statistika, inventarni broj | 12 meseci posle arhiviranja | Učenik (svoje), nastavnik, bibliotekar, administrator |
| **Poverljivo** | Ime i prezime, email, istorija pozajmica, TOTP tajna (šifrovana), heševi tokena, IP heš | 12 meseci, zatim anonimizacija | Samo lice i ovlašćeno osoblje uz audit |
| **Izuzeto (ne prikuplja se)** | JMBG, adresa prebivališta, telefon učenika/roditelja, podaci o roditeljima | — | — |

## Pravila obrade

- Najmanji obim podataka potreban za svrhu (član 5. ZZPL-a – minimalizacija).
- IP adresa se ne čuva: u audit log upisuje se samo HMAC-SHA256 heš sa tajnim ključem.
- TOTP tajna se čuva AES-256-GCM šifrovana; lozinke argon2id; tokeni se čuvaju samo kao heševi.
- Šifrovani su i prenos (HTTPS/HSTS) i baza (preporuka: TLS ka bazi, `DB_SSL=true`).
- Podaci se ne prosleđuju trećim licima, osim Google Sign-In (samo uz izričit pristanak i proveru domena) i SMTP provajdera (u svrhu obaveštaja).

## Retencija

| Podatak | Rok |
|---|---|
| Istorija pozajmica | 12 meseci, zatim anonimizacija identiteta |
| Audit log | 24 meseca, neizmenjiv; briše ga privilegovana rola |
| Rezervacije | 1 godina |
| Sesije i tokeni | 30 dana / 1 sat (reset lozinke) |
| Pokušaji prijave | 30 dana |
| Snapshot-i za undo | 24 sata |
| Red mejlova | 90 dana |

Anonimizacija zamenjuje ime, email, članski broj i uklanja tajne, a zadržava statistički anonimne redove pozajmica.
