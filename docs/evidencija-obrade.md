# Evidencija aktivnosti obrade (član 29. ZZPL-a)

Nacrt evidencije za sistem „Školska biblioteka – Srednja škola 17. septembar, Lajkovac“. Pre uvođenja u redovnu upotrebu dokument treba da pregleda i potvrdi rukovalac/ovlašćeno lice škole.

> **Pre produkcije popuniti:** lice za zaštitu podataka (DPO) ili kontakt
> odgovornog lica, odgovorno lice za evidenciju i procenu prenosa van RS/EU
> (odeljak o prenosu). Do tada su ta polja označena kao placeholder.

## 1. Rukovalac

- **Naziv:** Srednja škola „17. septembar“, Lajkovac
- **Adresa:** Vuka Karadžića 19, 14224 Lajkovac
- **Kontakt:** +381 (14) 3431-145, skolalajkovac@gmail.com, https://tehnika.edu.rs/
- **Lice za zaštitu podataka (DPO):** *[popuniti ako je imenovan; inače navesti kontakt odgovornog lica]*

## 2. Svrhe obrade

| Aktivnost | Svrha i pravni osnov |
|---|---|
| Vođenje evidencije članova | Izvršenje zadataka u javnom interesu / ovlašćenju škole (član 12. ZZPL); vođenje školske biblioteke |
| Pozajmice i rezervacije | Realizacija usluge pozajmice i praćenje zaduženja primeraka |
| Obaveštenja (email, podsetnici) | Izvršenje usluge; saglasnost gde je primenjivo (npr. obaveštenja o novim knjigama) |
| Autentikacija i bezbednost | Legitiman interes / obaveza obezbeđenja bezbednosti obrade (pristup, 2FA, audit) |
| Izveštaji i statistika | Interno planiranje rada biblioteke (agregirani/anonymizovani podaci gde je moguće) |
| Ostvarivanje prava lica | Zakonska obaveza rukovaoca (zahtevi za pristup, ispravku, brisanje, ograničenje, prigovor) |

## 3. Kategorije lica i podataka

- **Lica:** učenici, nastavnici, bibliotekari, administratori.
- **Obični podaci:** ime i prezime, školska email adresa, uloga, razred/odeljenje/obrazovni profil (za učenike), članski broj, istorija pozajmica i rezervacija, podešavanja obaveštenja.
- **Bezbednosni podaci:** heš lozinke (argon2id), šifrovana TOTP tajna i heševi rezervnih kodova, heševi tokena/sesija, heš IP adrese u audit logu.
- **Ne obrađuju se:** JMBG, adresa, telefon učenika/roditelja, podaci o roditeljima, posebne kategorije podataka.

## 4. Primaoci i prenosi

- **Interni:** ovlašćeno bibliotekarsko i administrativno osoblje škole, u skladu sa RBAC ulogama.
- **Obrađivači/treća lica (kada je konfigurisano):**
  - SMTP provajder – slanje sistemskih obaveštenja (samo neophodni podaci: adresa primaoca, predmet, sadržaj poruke).
  - Google (OAuth Sign-In) – samo autentikacija postojećih naloga sa dozvoljenih domena; ne vrši se automatsko kreiranje naloga.
  - Google Books API – preuzimanje javnih metapodataka o knjigama po ISBN-u (bez slanja ličnih podataka korisnika).
- **Prenos van RS/EU:** moguć ako ga koristi izabrani SMTP/hosting provajder; obezbediti odgovarajuće ugovorne/pravne mehanizme pre produkcije. *[procena zavisi od odabranog provajdera]*

## 5. Rokovi čuvanja

| Kategorija | Rok | Napomena |
|---|---|---|
| Članovi i istorija pozajmica | 5 godina od poslednje aktivnosti | Zatim anonimizacija identiteta |
| Audit log | 5 godina | Nepromenjiv zapis |
| Rezervacije | 1 godina | |
| Sesije/refresh tokeni | Do 30 dana | Revokacija pri odjavi/reuse detekciji |
| Tokeni za reset lozinke | 1 sat | |
| Pokušaji prijave (rate-limit evidencija) | 30 dana | |
| Snapshot-i za undo prelaska godine | 24 sata | |
| Red mejlova | 90 dana | |

## 6. Mere bezbednosti (sažetak)

- Pseudonimizacija/hešovanje gde je moguće (IP), šifrovanje osetljivih polja (TOTP) i tajni u env promenljivim.
- Kontrola pristupa po ulogama na serveru, obavezna promena lozinke, 2FA za privilegovane uloge, step-up za kritične operacije.
- HTTPS/HSTS, CSP sa nonce-om, bezbednosni headeri, zaštita od SSRF/CSV injection, validacija ulaza.
- Nepromenjiv audit log (bez UPDATE/DELETE za aplikacionog DB korisnika), backup i procedura oporavka.
- Ažuriranja zavisnosti i periodični bezbednosni pregled (videti `docs/izvestaj-bezbednosnog-pregleda.md`).

## 7. Ostvarivanje prava lica

Zahtevi se podnose kroz funkcionalnost „Moji podaci/Zahtevi“ ili putem kontakta škole. Rok za odgovor: **30 dana** od prijema zahteva. Evidencija zahteva i statusa vodi se u sistemu (`/admin/zahtevi`).

## 8. Revizija

- **Datum izrade nacrta:** 2026-11-18
- **Odgovorno lice:** *[popuniti]*
- **Period revizije:** najmanje jednom godišnje ili pri značajnoj promeni obrade/sistema.
