import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { display, type Script } from "@/lib/translit";

export const metadata = pageMetadata("Moji podaci");

// Isti vizuelni tretman kao `Button`, ali na pravim linkovima (bez ugnežđenog <button>).
const linkButtonBase =
  "inline-flex min-h-touch items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-[background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.99]";
const primaryLink = `${linkButtonBase} btn-primary`;
const outlineLink = `${linkButtonBase} border border-navy-200 bg-white text-navy-800 hover:border-brand-300 hover:bg-brand-50 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:hover:bg-navy-800`;

export default async function MyDataPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">{display("Moji podaci", script)}</h1>
      <p className="text-sm text-navy-600 dark:text-navy-300">
        {display("Sistem čuva samo ime, prezime, školski email, razred, odeljenje, profil, članski broj i istoriju pozajmica. Ne čuvamo JMBG, adresu ni podatke o roditeljima.", script)}
      </p>
      <div className="card flex flex-col gap-3 p-5 sm:flex-row">
        <a href="/api/my-data" download className={primaryLink}>
          {display("Preuzmi kopiju (JSON)", script)}
        </a>
        <Link href="/zahtevi" className={outlineLink}>
          {display("Podnesi zahtev (ispravka/brisanje)", script)}
        </Link>
      </div>
      <div className="card p-5 text-sm">
        <h2 className="font-bold">{display("Rok za odgovor", script)}</h2>
        <p className="mt-1 text-navy-600 dark:text-navy-300">
          {display("Škola odgovara na zahtev u roku od 30 dana. Za maloletnike zahtev može podneti i roditelj/staratelj.", script)}
        </p>
      </div>
    </div>
  );
}
