import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { display, type Script } from "@/lib/translit";
import { Button } from "@/components/ui/button";

export const metadata = pageMetadata("Moji podaci");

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
        <a href="/api/my-data" download>
          <Button>{display("Preuzmi kopiju (JSON)", script)}</Button>
        </a>
        <Link href="/zahtevi">
          <Button variant="outline">{display("Podnesi zahtev (ispravka/brisanje)", script)}</Button>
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

