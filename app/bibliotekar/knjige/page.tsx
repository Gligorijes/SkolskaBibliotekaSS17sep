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
    return (
      <section className="card p-6">
        <h1 className="text-xl font-bold">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="text-school-700 underline dark:text-school-300">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="text-school-700 underline dark:text-school-300">{display("prijavite drugim nalogom", script)}</Link>.
        </p>
      </section>
    );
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
