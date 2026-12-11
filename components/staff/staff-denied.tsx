import Link from "next/link";
import { display, type Script } from "@/lib/translit";
import type { StaffArea } from "@/lib/staff-area";
import { buttonVariants } from "@/components/ui/button";

/**
 * Pristupnica za staff panele. Renderuje se iz layout-a; main/skip-target
 * obezbeđuje AppFrame/StaffShell.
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
      : "Pristup je dozvoljen osoblju biblioteke (bibliotekar/administrator)."
    : "Pristup panelu";

  return (
    <div className="mx-auto max-w-3xl">
      <div className="card p-6">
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
          <Link href={`/prijava?next=${area === "admin" ? "/admin" : "/bibliotekar"}`} className={buttonVariants()}>
            {display("Prijava", script)}
          </Link>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            {display("Početna stranica", script)}
          </Link>
        </div>
      </div>
    </div>
  );
}
