import Link from "next/link";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { BookForm } from "@/components/book-form";

export const dynamic = "force-dynamic";

export default async function KnjigePage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return <p className="card p-6">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</p>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{display("Novi unos u katalog", script)}</h1>
        <Link href="/bibliotekar" className="text-sm text-school-700 underline dark:text-school-300">
          ← {display("Nazad na panel", script)}
        </Link>
      </div>
      <p className="text-sm text-slate-500">
        {display("Podaci se mogu automatski popuniti po ISBN-u. Primerci dobijaju jedinstveni inventarni broj i barkod.", script)}
      </p>
      <BookForm script={script} />
    </div>
  );
}
