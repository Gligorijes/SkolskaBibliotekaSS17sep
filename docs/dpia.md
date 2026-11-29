# Procena uticaja na zaštitu podataka (DPIA) – verzija 1.0

**Sistem:** Školska biblioteka – Srednja škola „17. septembar“, Lajkovac  
**Datum:** 2026-11-18 (ažurirano 2026-11-25)  
**Status:** verzija 1.0 – tehnička kontrola završena; organizaciono odobrenje rukovaoca pre go-live

> **Pre go-live:** ovlašćeno lice škole potpisuje odobrenje (odeljak 5) i potvrđuje
> izabranog hosting/SMTP provajdera. Podaci ostaju u Srbiji/EU; ako se provajder
> menja, procena prenosa se dopunjuje u dokumentu evidencije obrade.

## 1. Opis obrade

Sistem obrađuje podatke o članovima biblioteke (učenici, nastavnici, osoblje) radi vođenja kataloga, pozajmica, rezervacija, podsetnika i izveštavanja. Pristup je zaštićen nalozima, ulogama i (za privilegovane korisnike) dvofaktorskom autentikacijom. Evidencija osetljivih radnji vodi se u audit logu.

Životni ciklus naloga je izričit: `active` → `graduate` → `archived` → `anonymized`, uz dodatni status `withdrawn`. Maturanti zadržavaju pristup radi razduženja, ali ne pozajmljuju nove knjige; arhiviraju se nakon 90 dana ako nemaju otvorenih pozajmica. Podaci osoblja se ne anonimiziraju.

## 2. Neophodnost i proporcionalnost

- **Svrha je ograničena i legitimna:** rad školske biblioteke i praćenje zaduženja.
- **Minimalizacija:** ne prikupljaju se JMBG, adresa, telefoni učenika/roditelja niti posebne kategorije podataka. Čuvaju se samo podaci potrebni za identifikaciju člana i evidenciju pozajmice.
- **Ograničenje čuvanja:** jedan režim – lični podaci se anonimizuju 12 meseci posle arhiviranja (`retentionDays=365`), zatvorene rezervacije se brišu posle 12 meseci, audit posle 24 meseca (privilegovanom rolom), backupi posle 35 dana. Arhiviranje maturanata predviđeno je posle 90 dana bez otvorenih pozajmica, uz izuzetak za osoblje.
- **Transparentnost:** obaveštenje o obradi i politika privatnosti dostupni korisnicima; mogućnost pregleda sopstvenih podataka („Moji podaci“).

## 3. Identifikovani rizici i mere ublažavanja

| Rizik | Verovatnoća | Uticaj | Mere ublažavanja | Preostali rizik |
|---|---|---|---|---|
| Neovlašćen pristup tuđim nalozima/podacima | srednja | visok | RBAC na serveru, argon2id lozinke, 2FA za admin/bibliotekar, domenski razdvojeni heševi tokena (`ip`/`token`/`stepup`/`csrf`), rotacija refresh tokena u transakciji i provera revokacije sesije pri svakom zahtevu, obavezna promena lozinke, ograničenja po IP adresi/korisniku/paru uz upozorenja (bez zaključavanja naloga zbog predvidivih email adresa) | nizak–srednji |
| Curenje podataka usled ranjivosti aplikacije | srednja | visok | CSP nonce, sigurni headeri, validacija (Zod), parametrizovani upiti (Drizzle), SSRF/CSV injection zaštita, ažuriranje zavisnosti, bezbednosni pregled | srednji (zavisi od održavanja) |
| Zloupotreba privilegija od strane osoblja | niska–srednja | srednji | najmanje privilegije, jednokratni step-up za kritične radnje, zaštita TOTP koraka od ponovne upotrebe (`last_totp_step`), atomičko trošenje rezervnih kodova, neizmenjiv audit log, pregled pretraga tuđih profila | nizak–srednji |
| Gubitak podataka (kvar/greška) | srednja | visok | PostgreSQL backup, dokumentovana procedura oporavka (runbook), transakcioni pristup kritičnim operacijama | srednji bez redovnog testiranja backup-a |
| Neosnovano dugo čuvanje podataka | niska | srednji | statusi `graduate`/`archived`/`anonymized`/`withdrawn`, arhiviranje posle 90 dana bez otvorenih pozajmica, retencija preko `retentionDays`, anonimizacija istorije uz izuzetak za osoblje | nizak |
| Prijava Google nalogom van odobrenog domena | niska | srednji | dozvoljeni domeni podesivi u administraciji (`allowed_email_domains`, `allowed_google_domains`), podrazumevano `ss17sep.edu.rs`; CSRF state, provera domena, nema automatskog kreiranja naloga, nema zaobilaska 2FA | nizak |
| Incidenti vezani za email/treće strane | niska–srednji | srednji | minimalni podaci u porukama, TLS ka SMTP-u, mogućnost rada bez Google prijave, evidencija incidenata | srednji (zavisi od provajdera) |
| Neispravna konfiguracija (izložene tajne, otvoren cron) | srednja | visok | `.env` izvan gita, `.env.example` bez tajni, `CRON_SECRET`, hardening uputstva, provera pre produkcije | nizak–srednji |

### Sažetak bezbednosnog hardenovanja (2026-11-25)

- Step-up potvrda (`lib/step-up.ts`) koristi se jednokratno na osetljivim rutama: upis uvoza, undo, purge, retencija, izmena podešavanja, prelazak školske godine, odluke o zahtevima za izmenu podataka i isključivanje 2FA. Potvrda važi kratko (5 minuta) i troši se pri prvoj upotrebi.
- Token heševi su domenski razdvojeni (`ip`, `token`, `stepup`, `csrf`) iz iste tajne; legacy heševi ostaju čitljivi, pa je moguća postepena rotacija. Refresh token se rotira u transakciji sa novim ID sesije, a revokacija se proverava pri svakom zahtevu.
- Google OAuth tok koristi promenljivi `NextResponse` redirect, odvojena `Set-Cookie` zaglavlja, CSRF state i proveru domena. Korisnici sa 2FA ne mogu prijavom preko Google-a zaobići 2FA, a novi nalozi se tom prilikom ne kreiraju.
- Umesto zaključavanja naloga na osnovu predvidivih email adresa uvedena su ograničenja po IP adresi, po korisniku i po kombinaciji IP/korisnik, uz upozorenja administratore.
- TOTP ponovna upotreba sprečava se preko `users.last_totp_step`; rezervni kodovi se troše atomički. Lista čestih lozinki nalazi se u `data/common-passwords.txt` i kopira se u Docker sliku.
- Migracije `0003`–`0005` uvode status naloga, `last_totp_step`, oznake za mature/odjavljene korisnike, parcijalne jedinstvene indekse, FTS indeks `books_search_fts_idx` (uz `pg_trgm` pad), kanonski članski broj i atomarno preuzimanje redova mejlova. Transakcioni upisi pozajmica i rezervacija sa zaključavanjem redova i jedinstvenom aktivnom pozajmicom po primerku smanjuju rizik od neusaglašenog stanja fonda.
- Podaci ostaju u Srbiji/EU; produkcija koristi HTTPS i `Secure` kolačiće, dok je `LAN_DEMO=1` isključivo za lokalnu HTTP demonstraciju. CSP sa nonce-om, bez inline stilova, QR kod na beloj podlozi i miran institucionalan dizajn deo su zaštitnog okvira.

## 4. Prava lica

Podržani su pristup sopstvenim podacima, izvoz, podnošenje zahteva (pristup, ispravka, brisanje, ograničenje, prigovor) i evidencija obrade zahteva sa rokom od 30 dana. Brisanje se usklađuje sa obavezom čuvanja evidencije pozajmica (anonimizacija nakon roka). Prelazak u status `withdrawn`, arhiviranje i anonimizacija ne brišu evidenciju pozajmica; postojeći administratorski i bibliotekarski nalozi se ne menjaju uvozom, seed skriptom ni alatom za oporavak.

## 5. Konsultacije i odobrenje

- **Prethodna konsultacija sa Poverenikom:** nije procenjena kao obavezna u ovoj fazi, uz primenu navedenih mera; ponovo proceniti ako se obim obrade značajno proširi.
- **Odobravanje rukovaoca:** ovlašćeno lice škole pre go-live; potpis se arhivira u internom dosijeu sistema (vidi `docs/deploy.md`, odeljak 8).

## 6. Plan revizije

DPIA se revidira pre go-live, posle značajnih izmena (nove integracije, širenje kategorija podataka, novi moduli) i najmanje jednom godišnje. Otvorene stavke iz izveštaja o bezbednosti i liste rizika moraju biti razmotrene pri svakoj reviziji.
