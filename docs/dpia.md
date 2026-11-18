# Procena uticaja na zaštitu podataka (DPIA) – nacrt

**Sistem:** Školska biblioteka – Srednja škola „17. septembar“, Lajkovac  
**Datum:** 2026-11-18  
**Status:** nacrt za internu proveru pre produkcionog uvođenja

> **Pre produkcije popuniti:** ime/funkciju/potpis odgovornog lica (odeljak 5),
> imenovanog DPO-a ako postoji, i potvrditi izabranog hosting/SMTP provajdera
> (prenos van RS/EU). Do tada su ta polja namerno označena kao placeholder.

## 1. Opis obrade

Sistem obrađuje podatke o članovima biblioteke (učenici, nastavnici, osoblje) radi vođenja kataloga, pozajmica, rezervacija, podsetnika i izveštavanja. Pristup je zaštićen nalozima, ulogama i (za privilegovane korisnike) dvofaktorskom autentikacijom. Evidencija osetljivih radnji vodi se u audit logu.

## 2. Neophodnost i proporcionalnost

- **Svrha je ograničena i legitimna:** rad školske biblioteke i praćenje zaduženja.
- **Minimalizacija:** ne prikupljaju se JMBG, adresa, telefoni učenika/roditelja niti posebne kategorije podataka. Čuvaju se samo podaci potrebni za identifikaciju člana i evidenciju pozajmice.
- **Ograničenje čuvanja:** definisani rokovi retencije i anonimizacija istorije posle 5 godina.
- **Transparentnost:** obaveštenje o obradi i politika privatnosti dostupni korisnicima; mogućnost pregleda sopstvenih podataka („Moji podaci“).

## 3. Identifikovani rizici i mere ublažavanja

| Rizik | Verovatnoća | Uticaj | Mere ublažavanja | Preostali rizik |
|---|---|---|---|---|
| Neovlašćen pristup tuđim nalozima/podacima | srednja | visok | RBAC na serveru, argon2id lozinke, 2FA za admin/bibliotekar, rate limiting, rotacija/revokacija sesija, obavezna promena lozinke | nizak–srednji |
| Curenje podataka usled ranjivosti aplikacije | srednja | visok | CSP nonce, sigurni headeri, validacija (Zod), parametrizovani upiti (Drizzle), SSRF/CSV injection zaštita, ažuriranje zavisnosti, bezbednosni pregled | srednji (zavisi od održavanja) |
| Zloupotreba privilegija od strane osoblja | niska–srednja | srednji | najmanje privilegije, step-up za kritične radnje, neizmenjiv audit log, pregled pretraga tuđih profila | nizak–srednji |
| Gubitak podataka (kvar/greška) | srednja | visok | PostgreSQL backup, dokumentovana procedura oporavka (runbook), transakcioni pristup kritičnim operacijama | srednji bez redovnog testiranja backup-a |
| Neosnovano dugo čuvanje podataka | niska | srednji | definisana retencija, cron/alat za anonimizaciju i čišćenje isteklih zapisa | nizak |
| Incidenti vezani za email/treće strane | niska–srednji | srednji | minimalni podaci u porukama, TLS ka SMTP-u, mogućnost rada bez Google prijave, evidencija incidenata | srednji (zavisi od provajdera) |
| Neispravna konfiguracija (izložene tajne, otvoren cron) | srednja | visok | `.env` izvan gita, `.env.example` bez tajni, `CRON_SECRET`, hardening uputstva, provera pre produkcije | nizak–srednji |

## 4. Prava lica

Podržani su pristup sopstvenim podacima, izvoz, podnošenje zahteva (pristup, ispravka, brisanje, ograničenje, prigovor) i evidencija obrade zahteva sa rokom od 30 dana. Brisanje se usklađuje sa obavezom čuvanja evidencije pozajmica (anonimizacija nakon roka).

## 5. Konsultacije i odobrenje

- **Prethodna konsultacija sa Poverenikom:** nije procenjena kao obavezna u ovoj fazi, uz primenu navedenih mera; ponovo proceniti ako se obim obrade značajno proširi.
- **Odobravanje rukovaoca:** *[ime, funkcija, potpis, datum]*

## 6. Plan revizije

DPIA se revidira pre produkcije, posle značajnih izmena (nove integracije, širenje kategorija podataka, novi moduli) i najmanje jednom godišnje. Otvorene stavke iz izveštaja o bezbednosti i liste rizika moraju biti razmotrene pri svakoj reviziji.
