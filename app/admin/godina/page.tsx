import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { YearTransition } from "@/components/year-transition";

export const metadata = pageMetadata("Školska godina i prelazak");

export const dynamic = "force-dynamic";

export default async function GodinaPage() {
  const ctx = await requireAdminPage("year:manage");
  if (!ctx) {
    const script = await pageScript();
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", script)}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Školska godina i prelazak učenika", script)}</h1>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Profil Bravar-zavarivač traje 3 godine, ostali 4. Prelazak se može poništiti 24 sata.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <YearTransition script={script} />
    </div>
  );
}


