import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  Accessibility,
  AlertTriangle,
  BookUp,
  ClipboardCheck,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  ScanLine,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script, resolveScript } from "@/lib/translit";
import { buttonVariants } from "@/components/ui/button";

export const metadata = pageMetadata("Pomoć bibliotekaru");

export const dynamic = "force-dynamic";

/** Jednostavno, korak-po-korak uputstvo – bez tehničkih izraza i bez modalnih dijaloga. */
export default async function LibrarianHelpPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();

  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return (
      <section className="card p-8">
        <h1 className="page-title">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="link-brand">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="link-brand">{display("prijavite drugim nalogom", script)}</Link>.
        </p>
      </section>
    );
  }

  const steps = [
    {
      icon: BookUp,
      title: display("1. Dodajte knjigu u fond", script),
      text: display("Panel → „Knjige“ → „Nova knjiga“. Unesite naslov i autore, pa dodajte primerke. Ako znate ISBN, prvo pritisnite „Popuni“.", script),
      href: "/bibliotekar/knjige",
      action: display("Otvori knjige", script),
    },
    {
      icon: ScanLine,
      title: display("2. Izdajte knjigu", script),
      text: display("Panel → „Izdaj“. Pretražite i izaberite knjigu iz fonda, zatim skenirajte QR sa članske karte učenika (ili ukucajte članski broj) i pritisnite „Potvrdi pozajmicu“.", script),
      href: "/bibliotekar#brze-akcije",
      action: display("Otvori izdavanje", script),
    },
    {
      icon: RotateCcw,
      title: display("3. Vratite knjigu", script),
      text: display("Panel → „Vraćanje“. Skenirajte samo barkod knjige. Ako postoji zakasnina, sistemski izveštaj će je prikazati.", script),
      href: "/bibliotekar#brze-akcije",
      action: display("Otvori vraćanje", script),
    },
    {
      icon: AlertTriangle,
      title: display("4. Proverite kašnjenja", script),
      text: display("Panel → „Kašnjenja“. Tabela prikazuje učenika, knjigu i rok. Dugme pored reda vraća knjigu odmah.", script),
      href: "/bibliotekar/kasnjenja",
      action: display("Otvori kašnjenja", script),
    },
    {
      icon: ClipboardCheck,
      title: display("5. Odobrite izmenu podataka", script),
      text: display("Panel → „Zahtevi“. Zahtev se ne primenjuje dok ga ne odobrite. Tražiće se potvrda identiteta (step-up). Email, članski broj i uloga se ne menjaju ovde.", script),
      href: "/bibliotekar/zahtevi",
      action: display("Otvori zahteve", script),
    },
    {
      icon: FileSpreadsheet,
      title: display("6. Uvezite veći broj knjiga", script),
      text: display("Administracija → „Uvoz“. Pripremite CSV po šablonu, prvo uradite pregled, pa potvrdite upis. Pre uvoza napravite rezervnu kopiju baze.", script),
      href: "/admin/uvoz",
      action: display("Otvori uvoz", script),
    },
  ];

  const tips = [
    display("Dugme „A+“ u zaglavlju uvećava tekst i dugmad. Povratak na manji prikaz je istim dugmetom.", script),
    `${display("Dugme „", script)}${script === "cyrillic" ? "Lat" : "Ћир"}${display("“ prebacuje ceo sajt na ", script)}${display(script === "cyrillic" ? "latinicu" : "ćirilicu", script)}${display("; izbor se pamti posle odjave.", script)}`,
    display("Ako skener ne očitava, unesite broj ručno u polje ispod kamere.", script),
    display("Nalepnice sa QR kodom štampaju se sa stranice knjige u katalogu.", script),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="eyebrow">{display("Brzi vodič", script)}</p>
        <h1 className="page-title mt-1">{display("Pomoć bibliotekaru", script)}</h1>
        <p className="section-intro">
          {display("Koraci su poređani po poslovima koje najčešće obavljate. Svako dugme vas vodi pravo na tu stranicu.", script)}
        </p>
      </div>

      <section className="card p-5" aria-labelledby="lako-koriscenje">
        <h2 id="lako-koriscenje" className="flex items-center gap-2 font-display text-lg font-bold">
          <Accessibility size={20} className="text-brand-600" aria-hidden />
          {display("Lako korišćenje", script)}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-navy-600 dark:text-navy-300">
          {display("Ako vam je tekst sitan, pritisnite „A+“ pored dugmeta za pismo u gornjoj traci. Sve ikad ostaje veće i lakše za dodir, na svim stranicama.", script)}
        </p>
      </section>

      <section aria-label={display("Koraci", script)} className="grid gap-3 sm:grid-cols-2">
        {steps.map(({ icon: Icon, title, text, href, action }) => (
          <article key={title} className="card card-hover flex flex-col p-5">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-accent-50 text-brand-700 shadow-card ring-1 ring-navy-200/70 dark:from-navy-800 dark:to-navy-900 dark:text-brand-300 dark:ring-navy-700">
              <Icon size={22} aria-hidden />
            </span>
            <h2 className="mt-3 font-display text-lg font-bold">{title}</h2>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-navy-600 dark:text-navy-300">{text}</p>
            <Link href={href} className={buttonVariants({ variant: "outline", className: "mt-4 w-full justify-center" })}>
              {action}
            </Link>
          </article>
        ))}
      </section>

      <section className="card p-5" aria-labelledby="saveti">
        <h2 id="saveti" className="font-display text-lg font-bold">{display("Korisni saveti", script)}</h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-navy-600 dark:text-navy-300">
          {tips.map((tip) => (
            <li key={tip} className="flex gap-2">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3 p-5" aria-labelledby="stampa">
        <div className="flex items-start gap-3">
          <Printer size={20} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />
          <div>
            <h2 id="stampa" className="font-display text-lg font-bold">{display("Štampa i evidencija", script)}</h2>
            <p className="mt-1 text-sm text-navy-600 dark:text-navy-300">
              {display("Članske kartice i nalepnice se štampaju direktno iz pregleda profila, odnosno knjige.", script)}
            </p>
          </div>
        </div>
        <Link href="/bibliotekar" className={buttonVariants()}>
          {display("Nazad na panel", script)}
        </Link>
      </section>
    </div>
  );
}
