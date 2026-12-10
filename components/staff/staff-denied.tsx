import Link from "next/link";
import { display, type Script } from "@/lib/translit";
import type { StaffArea } from "@/lib/staff-area";

/**
 * Pristupnica za staff panele. Renderuje se iz layout-a pre bilo kakvog upita,
 * pa `#glavni-sadrzaj` postoji i kada korisnik nema pravo pristupa.
 */
export function StaffDenied({
  script,
  area,
  signedIn,
}: {
  script: Script;
  area: StaffArea;
  signedIn: boolean;
}) {
  const title = signedIn
    ? area === "admin"
      ? "Administracija je dostupna samo administratorima."
      : "Pristup je dozvoljen bibliotekaru i administratoru."
    : "Pristup panelu";

  return (
    <div id="glavni-sadrzaj" tabIndex={-1} className="card p-6 focus-visible:outline-none">
      <h1 className="page-title">{display(title, script)}</h1>
      <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">
        {display(
          signedIn
            ? "Prijavite se odgovarajućim nalogom."
            : "Prijavite se svojim nalogom da biste nastavili.",
          script,
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={`/prijava?next=${area === "admin" ? "/admin" : "/bibliotekar"}`} className="btn btn-primary">
          {display("Prijava", script)}
        </Link>
        <Link href="/" className="btn btn-outline">
          {display("Početna stranica", script)}
        </Link>
      </div>
    </div>
  );
}
