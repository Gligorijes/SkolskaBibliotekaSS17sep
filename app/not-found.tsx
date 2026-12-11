import Link from "next/link";
import { cookies } from "next/headers";
import { display, type Script, resolveScript } from "@/lib/translit";
import { buttonVariants } from "@/components/ui/button";

/** Lokalizovana 404 stranica unutar korisničkog okvira aplikacije. */
export default async function NotFound() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);

  return (
    <div className="reveal mx-auto max-w-xl space-y-5 py-10">
      <div className="card relative overflow-hidden space-y-3 p-6">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-accent-400/10 blur-2xl" />
        <p className="eyebrow">404</p>
        <h1 className="page-title">{display("Stranica ne postoji", script)}</h1>
        <p className="section-intro">
          {display("Adresa koju ste uneli nema u biblioteci. Proverite link ili se vratite na katalog.", script)}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className={buttonVariants()}>
            {display("Početna", script)}
          </Link>
          <Link href="/katalog" className={buttonVariants({ variant: "outline" })}>
            {display("Katalog", script)}
          </Link>
        </div>
      </div>
    </div>
  );
}
