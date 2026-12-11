import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { display, type Script, resolveScript } from "@/lib/translit";
import { buttonVariants } from "@/components/ui/button";

export const metadata = pageMetadata("Moji podaci");

// Isti vizuelni tretman kao `Button`, ali na pravim linkovima (bez ugnežđenog <button>).
const primaryLink = buttonVariants();
const outlineLink = buttonVariants({ variant: "outline" });

export default async function MyDataPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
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
