import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";
import { DataRequestForm } from "@/components/data-request-form";

export const metadata = pageMetadata("Zahtev za ostvarivanje prava");

export default async function RequestsPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">{display("Zahtev za ostvarivanje prava", script)}</h1>
      <p className="text-sm text-navy-600 dark:text-navy-300">
        {display("Pravo na pristup, ispravku, brisanje, ograničenje obrade i prigovor. Odgovor se daje u roku od 30 dana.", script)}
      </p>
      <DataRequestForm script={script} />
    </div>
  );
}

