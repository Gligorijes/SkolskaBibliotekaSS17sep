---
name: Bezbednosni pregled
description: Koristi kad menjas prijavu, sesije, kolacice, dozvole ili zastitu od zloupotrebe
---
- Primeni ogranicenje (rate limit) pre provere lozinke; ne koristi vrednosti koje napadac kontrolise kao kljuc limita.
- Koristi isti stabilan naziv kolacica pri upisu i citanju; posle prijave/odjave proveri da sesija zaista vazi ili je uklonjena.
- Ne izlagati tajne, tokene ili detalje gresaka korisniku; poruke neka budu opste.
- Proveri zastitu ruta (auth/role), CSRF/origin gde je primenljivo i ponasanje na HTTPS-u.
- Dodaj ili pokreni test za neuspeh i za uspesan tok (npr. pogresna lozinka ne trosi limit, ispravna prijava radi).
