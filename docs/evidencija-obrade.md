# Evidencija aktivnosti obrade (član 29. ZZPL-a)

Evidencija za sistem „Školska biblioteka – Srednja škola 17. septembar, Lajkovac“, verzija 1.0. Pre go-live dokument pregleda i potvrđuje ovlašćeno lice škole.

> **Pre go-live:** ovlašćeno lice škole potvrđuje kontakt iz odeljka 1, odgovorno
> lice za evidenciju i procenu prenosa van RS/EU (odeljak 4). Ažuriranja se unose
> u interni dosije sistema, uz verziju dokumenta.

## 1. Rukovalac

- **Naziv:** Srednja škola „17. septembar“, Lajkovac
- **Adresa:** Vuka Karadžića 19, 14224 Lajkovac
- **Kontakt:** +381 (14) 3431-145, skolalajkovac@gmail.com, https://tehnika.edu.rs/
- **Lice za zaštitu podataka (DPO):** ako je imenovan, upisuje se ovde; inače se koristi kontakt odgovornog lica škole.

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
- **Prenos van RS/EU:** ne koristi se; ako se izabrani provajder menja, pre go-live proveriti ugovorne/pravne mehanizme i dopuniti ovaj odeljak.

## 5. Rokovi čuvanja

| Kategorija | Rok | Napomena |
|---|---|---|
| Članovi i istorija pozajmica | 12 meseci od arhiviranja | Zatim anonimizacija identiteta |
| Audit log | 24 meseca | Nepromenjiv zapis; briše ga privilegovana rola |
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

- **Datum izrade:** 2026-11-18; **verzija 1.0:** 2026-11-29
- **Odgovorno lice:** ovlašćeno lice škole (interni dosije sistema).
- **Period revizije:** najmanje jednom godišnje ili pri značajnoj promeni obrade/sistema.
