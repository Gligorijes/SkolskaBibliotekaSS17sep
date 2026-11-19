# Korisničko uputstvo za bibliotekara

Ovo uputstvo pokriva svakodnevne radnje bibliotekara u sistemu „Školska biblioteka – Srednja škola 17. septembar, Lajkovac“.

## 1. Prijava i bezbednost naloga

- Otvorite `/prijava` i unesite školsku email adresu i lozinku.
- Pri **prvoj prijavi** na ručno kreiran nalog sistem traži obaveznu promenu lozinke.
- Za bibliotekare i administratore **dvofaktorska autentikacija (2FA)** je obavezna: podešavanje je na stranici **Profil → Dvofaktorska autentikacija** (`/dvofaktorska`).
  - Skenirajte QR kod u aplikaciji (Google Authenticator, Authy i sl.).
  - Sačuvajte rezervne kodove na bezbednom mestu – svaki se koristi jednom.
- Ako ste zaboravili lozinku, koristite **„Zaboravljena lozinka“**. Link za reset važi 1 sat.
- Lozinka mora imati najmanje 10 znakova i sadržati slovo i broj; česte lozinke nisu dozvoljene.
- Odjava sa svih uređaja dostupna je na profilu. Sesija ističe automatski posle perioda neaktivnosti/isteka tokena.
- **Članska kartica** je na **Profil** (`/profil`): prikazuje ime, članski broj, razred/odeljenje, ulogu i QR kod na beloj podlozi. Dugme **„Štampaj karticu (PDF)“** otvara brendiranu PDF karticu za štampu (`/api/member-card/pdf`).

## 2. Panel bibliotekara

Panel (`/bibliotekar`) prikazuje:
- današnje pozajmice i razduženja, broj aktivnih pozajmica, kašnjenja, rezervacije i predloge nabavke
- **Brze akcije** za izdavanje i razduženje
- prečice ka kašnjenjima, korisnicima, izveštajima i unosu nove knjige.

## 3. Izdavanje knjige (tok skeniranjem u 3 koraka)

1. **Učenik:** skenirajte QR kod sa članske karte učenika kamerom ili USB čitačem barkoda (ili unesite članski broj ručno).
2. **Knjiga/primerak:** skenirajte barkod primerka.
3. **Potvrda:** sistem proverava:
   - da li korisnik ima kašnjenja (blokada ako je uključena u podešavanjima),
   - da li je dostignut maksimalan broj knjiga,
   - da li je primerak dostupan i da li je rezervisan za drugog korisnika.
   - Po potvrdi pozajmica se evidentira, rok se računa po pravilima, a akcija se upisuje u audit log.

Napomena: isti čitač može raditi kao tastatura (USB HID) – fokusirajte polje za unos i skenirajte.

## 4. Razduženje knjige

- Na panelu ili u brzim akcijama skenirajte/unesite **barkod primerka**.
- Primerak se označava kao dostupan, osim ako postoji rezervacija u redu čekanja – tada prelazi u status **„spreman za preuzimanje“** i čeka rok preuzimanja.

## 5. Rezervacije i red čekanja

- Korisnici rezervišu nedostupne knjige iz kataloga.
- Kada se primerak vrati, prvi u redu dobija obaveštenje/status „spreman za preuzimanje“ i rok za preuzimanje (podesivo, podrazumevano 3 dana).
- Ne preuzete rezervacije automatski ističu (cron).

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
- **„Isprazni fond“** (akcija u panelu, dostupna i bibliotekaru i administratoru) briše ceo fond uz step-up i kucanje tačnog teksta `OBRIŠI SVE`. Korisnici, podešavanja i audit log ostaju; u auditu se vidi `fond.purged`. Ista operacija iz komandne linije: `npm run db:purge-books -- --force`. Ovo je nepovratno – raditi samo po odobrenju škole.

## 7. Uvoz i izvoz podataka

**Administracija → Uvoz** (`/admin/uvoz`) – dostupno bibliotekaru/administratoru prema dozvolama:
- Podržani formati: **CSV** i **XLSX**. Prvi red je zaglavlje (srpski ili engleski nazivi kolona).
- Koraci: izbor fajla → **Pregled** (validacija i prikaz grešaka/redova) → **Potvrda identiteta** (step-up) → **Upis**.
- Zaštita od CSV formula injection primenjuje se pri uvozu i izvozu.
- Izvoz kataloga i izveštaja je dostupan kao CSV (bez osetljivih ličnih podataka).

## 8. Kašnjenja i izveštaji

- **Kašnjenja** (`/bibliotekar/kasnjenja`): pregled nevrаćenih knjiga posle roka.
- **Izveštaji** (`/izvestaji`): pozajmice po mesecima, najtraženije knjige, kašnjenja po odeljenjima, stanje fonda; izvoz CSV.
- Automatski podsetnici (ako je SMTP podešen): 2 dana pre isteka, na dan isteka i obaveštenje o kašnjenju.

## 9. Korisnici

- Pregled korisnika na `/bibliotekar/korisnici` (prema ovlašćenjima). Pretraga i uvid u tuđe podatke se evidentiraju u audit logu.
- Ručno kreirani nalozi moraju promeniti lozinku pri prvoj prijavi. Pristup sistemu imaju samo postojeći nalozi (Google prijava ne kreira nalog).

## 10. Jezik, prikaz i pristupačnost

- Prekidač **ćirilica/latinica** je u zaglavlju; izbor se pamti.
- Datumi su u formatu `DD.MM.YYYY.`, vremenska zona `Europe/Belgrade`.
- Interfejs je prilagođen telefonu (360px+), sa donjom navigacijom i dugmadima pogodnim za dodir (min 44px). Skeniranje radi i kamerom i USB čitačem.

## 11. Podrška i problemi

- Greške pri prijavi/2FA: proveriti vreme na uređaju i tačnost koda; po potrebi koristiti rezervni kod.
- Ne stižu mejlovi: proveriti SMTP podešavanja i cron; u developmentu se mejlovi loguju umesto slanja.
- Za tehničke probleme i oporavak videti `docs/runbook-oporavak.md` i obratiti se administratoru sistema.
