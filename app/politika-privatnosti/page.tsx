import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";

export const metadata = pageMetadata("Politika privatnosti");

export default async function PrivacyPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const d = (s: string) => display(s, script);

  return (
    <article className="mx-auto max-w-3xl space-y-6 text-sm leading-relaxed">
      <h1 className="text-3xl font-bold">{d("Politika privatnosti i obaveštenje o obradi podataka")}</h1>
      <p className="text-navy-500 dark:text-navy-400">{d("Poslednje ažuriranje: 29. novembar 2026. Verzija 1.0; izmene se objavljuju na ovoj stranici.")}</p>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("1. Ko je rukovalac")}</h2>
        <p>{d("Rukovalac podacima je Srednja škola „17. septembar“, Vuka Karadžića 19, 14224 Lajkovac, tel. +381 (14) 3431-145, email skolalajkovac@gmail.com. Lice za zaštitu podataka određuje se aktom škole; zahteva se može podneti na navedenu adresu.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("2. Koje podatke obrađujemo i zašto")}</h2>
        <p>{d("Obrađujemo samo: ime, prezime, školski email, razred, odeljenje, obrazovni profil, članski broj i istoriju pozajmica. Pravni osnov je obavljanje poslova od javnog interesa – rad školske biblioteke (član 9. stav 1. tačka 6. ZZPL), a ne pristanak.")}</p>
        <p className="mt-2">{d("Ne prikupljamo JMBG, adresu stanovanja, broj telefona učenika, podatke o roditeljima, fotografije, podatke o zdravlju, ocenama ili vladanju.")}</p>
        <p className="mt-2">{d("Opciono, uz pristanak, šaljemo obaveštenja o novim knjigama. Pristanak se može povući u svakom trenutku u profilu.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("3. Ko ima pristup")}</h2>
        <p>{d("Sopstvenu istoriju pozajmica vidi samo učenik i bibliotekar. Nastavnici i razredne starešine vide samo status kašnjenja, bez ostale istorije. Izveštaji i statistika su agregirani i anonimni. Svaki pristup ličnom profilu od strane osoblja se evidentira.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("4. Koliko dugo čuvamo podatke")}</h2>
        <p>{d("Aktivni nalog se čuva dok je učenik u školi. Po završetku školovanja, nalog se deaktivira kada se sve knjige vrate, a lični podaci se anonimizuju najkasnije 12 meseci kasnije. Reset tokeni se brišu posle 1 sata, neaktivirani nalozi posle 30 dana, tehnički logovi posle 90 dana, audit log posle 24 meseca, a bekapi se rotiraju u roku od 35 dana.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("5. Vaša prava")}</h2>
        <p>{d("Imate pravo na pristup, ispravku, brisanje, ograničenje obrade i prigovor. Zahtev podnosite preko menija „Moji podaci“ u aplikaciji ili direktno školi. Odgovor se daje u roku od 30 dana. Za maloletnike zahtev može podneti i roditelj/staratelj preko škole. Imate pravo da podnesete pritužbu Povereniku za informacije od javnog značaja i zaštitu podataka o ličnosti.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("6. Kolačići i spoljni servisi")}</h2>
        <p>{d("Koristimo samo neophodne kolačiće: sesiju, izbor pisma i teme. Ne koristimo reklamne kolačiće, Google Analytics niti profile. Fontovi i skripte se hostuju lokalno. Prijava preko Google naloga je opciona i koristi se samo za već postojeće naloge škole.")}</p>
      </section>

      <section className="card p-5">
        <h2 className="mb-2 text-lg font-bold">{d("7. Bezbednost")}</h2>
        <p>{d("Lozinke se čuvaju argon2id heševanjem; administratori i bibliotekari koriste dvofaktorsku prijavu; prenos je šifrovan TLS-om; pristup se evidentira u audit logu. Podaci se redovno backupuju.")}</p>
      </section>
    </article>
  );
}

