# Korisničko uputstvo za bibliotekara

Ovo uputstvo pokriva svakodnevne radnje bibliotekara u sistemu „Školska biblioteka – Srednja škola 17. septembar, Lajkovac“.

## 1. Prijava i bezbednost naloga

- Otvorite `/prijava` i unesite školsku email adresu i lozinku.
- Pri **prvoj prijavi** na ručno kreiran nalog sistem traži obaveznu promenu lozinke.
- Za bibliotekare i administratore **dvofaktorska autentikacija (2FA)** je obavezna: podešavanje je na stranici **Profil → Dvofaktorska autentikacija** (`/dvofaktorska`).
  - Skenirajte QR kod u aplikaciji (Google Authenticator, Authy i sl.).
  - Sačuvajte rezervne kodove na bezbednom mestu – svaki se koristi jednom.
- Ako ste zaboravili lozinku, koristite **„Zaboravljena lozinka“**. Link za reset važi 1 sat.
- Lozinka mora imati najmanje 10 znakova i sadržati slovo i broj; česte lozinke nisu dozvoljene (provera se vrši prema održavanoj listi čestih lozinki).
- Google prijava dostupna je samo za već postojeće naloge odobrenog školskog domena i ne zaobilazi obaveznu 2FA. Neuspešni pokušaji prijave ne zaključuju nalog na osnovu predvidive email adrese; ograničavaju se po IP adresi, po korisniku i po kombinaciji IP/korisnik, uz upozorenje administratoru.
- Odjava sa svih uređaja dostupna je na profilu. Sesija ističe automatski posle perioda neaktivnosti/isteka tokena, a revokacija se proverava pri svakom zahtevu.
- **Članska kartica** je na **Profil** (`/profil`): prikazuje ime, članski broj, razred/odeljenje, ulogu i QR kod na beloj podlozi. Dugme **„Štampaj karticu (PDF)“** otvara brendiranu PDF karticu za štampu (`/api/member-card/pdf`).
- **Promena ličnih podataka** se traži na **Profil → „Promena ličnih podataka“**. Mogu se tražiti izmene imena, prezimena, razreda i odeljenja; email, članski broj i uloga su zaključani (menja ih škola). Podaci se menjaju **tek po odobrenju bibliotekara** – vidi odeljak 10.
- **Jednokratna potvrda identiteta (step-up):** osetljive radnje traže ponovu potvrdu lozinkom ili TOTP kodom. Potvrda važi 5 minuta i **troši se jednom** – posle upotrebe traži se nova. Koristi se za upis uvoza, undo, pražnjenje fonda i brisanje knjige, retenciju/anonimizaciju, izmenu podešavanja, prelazak školske godine, odluke o zahtevima za izmenu podataka i isključivanje 2FA.

## 2. Panel bibliotekara

Panel (`/bibliotekar`) prikazuje:
- današnje pozajmice i razduženja, broj aktivnih pozajmica, kašnjenja, rezervacije, predloge nabavke i broj zahteva za izmenu podataka koji čekaju odobrenje
- odeljak **„Šta želite da uradite?“** sa četiri velika koraka (dodaj knjigu, proveri kašnjenja, reši zahteve, izveštaji)
- **Brze akcije** za izdavanje i razduženje: prvo se bira knjiga, pa skenira članska kartica učenika
- dugme **„Uputstvo“** koje otvara `/bibliotekar/pomoc` (dostupno i preko ikone `?` u zaglavlju)
- prečice ka kašnjenjima, korisnicima, izveštajima, unosu nove knjige i **zahtevima za izmenu podataka** (`/bibliotekar/zahtevi`).

## 3. Izdavanje knjige (tok u 3 koraka)

1. **Knjiga:** na kartici „Izdaj“ pretražite fond po naslovu ili autoru i izaberite knjigu. Sistem sam bira prvi slobodan primerak i prikazuje njegov inventarni/barkod.
2. **Učenik:** skenirajte QR kod sa članske karte učenika kamerom ili USB čitačem (ili unesite članski broj ručno, npr. `UC-0001`). QR sadrži prefiks `SB17SEP:` koji se automatski uklanja, pa je prikazano ime učenika pre potvrde.
3. **Potvrda:** sistem proverava:
   - da li korisnik ima kašnjenja (blokada ako je uključena u podešavanjima),
   - da li je dostignut maksimalan broj knjiga,
   - da li je primerak dostupan i da li je rezervisan za drugog korisnika.
   - Po potvrdi pozajmica se evidentira, rok se računa po pravilima, a akcija se upisuje u audit log. Upis je transakcioni, sa zaključavanjem redova baze; jedan primerak može imati samo jednu aktivnu pozajmicu.

Napomena: isti čitač može raditi kao tastatura (USB HID) – fokusirajte polje za unos i skenirajte.

## 4. Razduženje knjige

- Na panelu ili u brzim akcijama skenirajte/unesite **barkod primerka**.
- Primerak se označava kao dostupan, osim ako postoji rezervacija u redu čekanja – tada prelazi u status **„spreman za preuzimanje“** i čeka rok preuzimanja.
- Maturanti se mogu prijaviti i razdužiti knjige, ali ne mogu uzimati nove. Na izveštajima postoji filter **„maturanti sa dugom“** i PDF **potvrda o razduženju**; podsetnici se šalju u maju/junu, a arhiviranje se pokreće nakon 90 dana bez otvorenih pozajmica.

## 5. Rezervacije i red čekanja

- Korisnici rezervišu nedostupne knjige iz kataloga.
- Kada se primerak vrati, prvi u redu dobija obaveštenje/status „spreman za preuzimanje“ i rok za preuzimanje (podesivo, podrazumevano 3 dana).
- Rezervacija zadržava određeni primerak (dodeljen je `copyId` i status „rezervisana“), pa se taj primerak ne nudi drugom korisniku dok rok ne istekne.
- Ne preuzete rezervacije automatski ističu (cron), a primerak se nudi sledećem u redu čekanja.

## 6. Ručno upravljanje fondom

**Upravljanje fondom** (`/bibliotekar/knjige`) – dostupno bibliotekaru i administratoru. Posle prijave ulaz je vidljiv kao dugme **„Knjige“** u zaglavlju (i u donjoj navigaciji na telefonu), kao **„Upravljanje fondom“** na početnoj stranici, na administratorskoj stranici i kao istaknuto dugme u panelu bibliotekara. Fond je podrazumevano prazan; knjige se unose ručno.

**Unos nove knjige:**
1. (Opciono) Unesite ISBN i kliknite **„Popuni“** – sistem povlači podatke sa Google Books (naslov, autor, izdavač, opis, korica) uz sanitizaciju.
2. Proverite i dopunite podatke (obavezni: naslov i autori).
3. Unesite broj primeraka – sistem automatski kreira primerke sa jedinstvenim **inventarnim brojem** i **barkodom**.
4. Sačuvajte. Nalepnice sa QR kodom možete odštampati sa stranice knjige u katalogu (**„Štampaj nalepnice (PDF)“**).

**Izmena i održavanje:**
- Pretraga fonda po naslovu/autoru, zatim **„Izmeni“** za promenu bibliografskih podataka.
- **„Dodaj primerak“** – ručno dodaje fizički primerak (inventarni broj, barkod, napomena); novi primerak je odmah dostupan.
- Promena statusa primerka iz padajuće liste: dostupna, pozajmljena, rezervisana, na popravci, izgubljena, otpisana.
- **„Obriši“** trajno briše knjigu i sve njene primerke, pozajmice i rezervacije; traži **ponovnu potvrdu identiteta** (lozinka ili TOTP). Otpis koji zadržava istoriju je posebna radnja na API-ju (`DELETE /api/books/[id]`).
- **„Isprazni fond“** je isključivo administratorska radnja. Briše ceo fond uz step-up i kucanje tačnog teksta `OBRIŠI SVE`, ali samo kada je prethodno napravljena rezervna kopija i uključen `ALLOW_DESTRUCTIVE_PURGE=1`. Korisnici, podešavanja i audit log ostaju; u auditu se vidi `fond.purged`. Ista operacija iz komandne linije: `npm run db:purge-books -- --force`. Ovo je nepovratno – raditi samo po odobrenju škole.
- **Režim inventure** (`/admin/inventura`): skener se koristi za kontrolu stanja fonda bez izmene podataka; rezultat se evidentira u audit logu namenjenom samo za čitanje.

## 7. Uvoz i izvoz podataka

**Administracija → Uvoz** (`/admin/uvoz`) – dostupno bibliotekaru/administratoru prema dozvolama:
- Podržani formati: **CSV** i **XLSX**. Prvi red je zaglavlje (srpski ili engleski nazivi kolona).
- Koraci: izbor fajla → **Analiza** (predlog mapiranja kolona) → **Pregled** (validacija i prikaz grešaka/redova) → **Potvrda identiteta** (step-up) → **Upis**.
- Šablon i opis polja: `templates/import-knjiga.csv` i `docs/priprema-podataka.md`. Upis se izvodi tek po jednokratnoj step-up potvrdi; uvoz, seed skripta i alati za oporavak ne smeju menjati postojeće administratorske i bibliotekarske naloge.
- Pre uvoza pokrenite `npm.cmd run db:backup`; posle uvoza dodajte primerke i odštampajte nalepnice.
- Zaštita od CSV formula injection primenjuje se pri uvozu i izvozu.
- Izvoz kataloga i izveštaja je dostupan kao CSV (bez osetljivih ličnih podataka).

## 8. Kašnjenja i izveštaji

- **Kašnjenja** (`/bibliotekar/kasnjenja`): pregled nevrаćenih knjiga posle roka.
- **Izveštaji** (`/izvestaji`): pozajmice po mesecima, najtraženije knjige, kašnjenja po odeljenjima, stanje fonda; izvoz CSV.
- Automatski podsetnici (ako je SMTP podešen): 2 dana pre isteka, na dan isteka i obaveštenje o kašnjenju.

## 9. Korisnici

- Pregled korisnika na `/bibliotekar/korisnici` (prema ovlašćenjima). Pretraga i uvid u tuđe podatke se evidentiraju u audit logu.
- Nove naloge uspostavlja škola (ručno ili pozivnicom); ručno kreirani nalozi moraju promeniti lozinku pri prvoj prijavi. Pristup sistemu imaju samo postojeći nalozi (Google prijava ne kreira nalog, niti zaobilazi 2FA).
- Statusi naloga su `active`, `graduate`, `archived`, `anonymized` i `withdrawn`. Nalozi osoblja se ne anonimiziraju; retenciju pokreće cron sa parametrom `retentionDays` (podrazumevano 365 dana, u produkciji eksplicitno 1825 dana / 5 godina).

## 10. Zahtevi za izmenu ličnih podataka

**Za učenike i nastavnike (podnosioce):**

1. Na `/profil` otvorite **„Promena ličnih podataka“**.
2. Izmenite ime, prezime, razred i/ili odeljenje i po želji dodajte obrazloženje (npr. greška pri upisu).
3. Kliknite **„Pošalji zahtev za izmenu“**. Dok zahtev čeka, vaši podaci ostaju nepromenjeni.
4. Pod **„Moji zahtevi“** pratite status: **„Na čekanju“**, **„Odobren“** ili **„Odbijen“**. Samo jedan zahtev može biti aktivan istovremeno.
5. Ako je zahtev odbijen, podaci se ne menjaju; obrazloženje bibliotekara se prikazuje uz zahtev.

**Za bibliotekara (ili administratora):**

1. Otvorite **`/bibliotekar/zahtevi`** (ulaz je i u panelu bibliotekara, odnosno administratorskoj pločici).
2. U odeljku **„Za odobrenje“** vidi se podnosilac, članski broj i pregled: stara vrednost → predložena vrednost za svako polje, uz obrazloženje.
3. Kliknite **„Odobri izmenu“** ili **„Odbij zahtev“**; možete dodati napomenu uz odluku.
4. Sistem traži **ponovnu potvrdu identiteta** (lozinka ili TOTP kod). Potvrda važi 5 minuta i jednokratno se troši.
5. Tek po odobrenju podaci se menjaju u bazi; učenik ih vidi na profilu i članskoj kartici. Sopstveni zahtev ne možete sami da odobrite.
6. Svaka odluka se upisuje u audit log (`profile_change.approved` / `profile_change.rejected`) sa starim i novim vrednostima i hešovanom IP adresom.

## 11. Jezik, prikaz i pristupačnost

- Prekidač **ćirilica/latinica** je u zaglavlju; izbor se pamti.
- Dugme **„A+“** pored prekidača pisma uključuje režim **„Lako korišćenje“**: veći tekst, veća dugmad i polja, deblji fokus i veći tekst donje navigacije. Istim dugmetom se isključuje; izbor se pamti.
- Katalog pamti poslednje filtere dugmetom **„Sačuvaj“**; dugme **„Moji filteri“** ih vraća jednim klikom.
- Datumi su u formatu `DD.MM.YYYY.`, vremenska zona `Europe/Belgrade`.
- Interfejs je prilagođen telefonu (360px+), sa donjom navigacijom i dugmadima pogodnim za dodir (min 44px). Skeniranje radi i kamerom i USB čitačem.
- Dizajn koristi ujednačene, mirne površine (`.card`, `.surface`), statičku teksturu i kratke tranzicije – bez animiranih blur orbova, shimmer teksta i 3D efekata. Ne koriste se inline stilovi; prikaz je u skladu sa CSP-om sa nonce-om, a QR kodovi se štampaju na beloj podlozi.
- `LAN_DEMO=1` namenjen je samo lokalnoj demonstraciji preko HTTP-a; u produkciji su kolačići `Secure`, a podaci ostaju u Srbiji/EU.

## 12. Podrška i problemi

- Greške pri prijavi/2FA: proveriti vreme na uređaju i tačnost koda; po potrebi koristiti rezervni kod.
- Ne stižu mejlovi: proveriti SMTP podešavanja i cron; u developmentu se mejlovi loguju umesto slanja.
- Provera sistema: otvoriti `/api/health`; odgovor `status: "ok"` znači da baza odgovara. Zaglavlje `x-request-id` korisno je administratoru za praćenje loga.
- Za tehničke probleme i oporavak videti `docs/runbook-oporavak.md` i obratiti se administratoru sistema.
