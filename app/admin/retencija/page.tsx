import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { RetentionPanel } from "@/components/retention-panel";

export const metadata = pageMetadata("Retencija i anonimizacija");

export const dynamic = "force-dynamic";

export default async function RetencijaPage() {
  const ctx = await requireAdminPage("settings:write");
  if (!ctx) {
    const script = await pageScript();
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", script)}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Retencija i anonimizacija", script)}</h1>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Usklađenost sa članom 21. ZZPL-a – čuvanje samo koliko je potrebno.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <RetentionPanel script={script} />
    </div>
  );
}


