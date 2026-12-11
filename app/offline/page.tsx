import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { cookies } from "next/headers";
import { display, type Script, resolveScript } from "@/lib/translit";
import { buttonVariants } from "@/components/ui/button";

export const metadata = pageMetadata("Nema konekcije");

export default async function OfflinePage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);

  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <div className="mb-4 text-5xl" aria-hidden>📡</div>
      <h1 className="text-2xl font-bold">{display("Nema konekcije", script)}</h1>
      <p className="mt-3 text-navy-600 dark:text-navy-300">
        {display("Trenutno ste bez internet konekcije. Poslednje posećene stranice kataloga mogu biti dostupne offline.", script)}
      </p>
      <Link href="/katalog" className={buttonVariants({ className: "mt-6" })}>
        {display("Pokušaj ponovo", script)}
      </Link>
    </div>
  );
}

