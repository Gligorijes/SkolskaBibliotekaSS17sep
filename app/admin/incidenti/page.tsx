import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { IncidentsManager } from "@/components/incidents-manager";

export const metadata = pageMetadata("Registar incidenata");

export const dynamic = "force-dynamic";

export default async function IncidentiPage() {
  const ctx = await requireAdminPage("incidents:manage");
  if (!ctx) {
    const script = await pageScript();
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", script)}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Registar incidenata", script)}</h1>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Evidencija povreda podataka o ličnosti prema članovima 33. i 34. ZZPL-a.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <IncidentsManager script={script} />
    </div>
  );
}


