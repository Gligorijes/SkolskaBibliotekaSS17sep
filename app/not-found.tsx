import Link from "next/link";
import { cookies } from "next/headers";
import { display, type Script } from "@/lib/translit";

/** Lokalizovana 404 stranica unutar korisničkog okvira aplikacije. */
export default async function NotFound() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";

  return (
    <div className="mx-auto max-w-xl space-y-5 py-10">
      <div className="card space-y-3 p-6">
        <p className="eyebrow">404</p>
        <h1 className="page-title">{display("Stranica ne postoji", script)}</h1>
        <p className="section-intro">
          {display("Adresa koju ste uneli nema u biblioteci. Proverite link ili se vratite na katalog.", script)}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary">
            {display("Početna", script)}
          </Link>
          <Link href="/katalog" className="btn btn-outline">
            {display("Katalog", script)}
          </Link>
        </div>
      </div>
    </div>
  );
}
