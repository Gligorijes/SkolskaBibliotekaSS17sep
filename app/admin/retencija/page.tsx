import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { RetentionPanel } from "@/components/retention-panel";

export const dynamic = "force-dynamic";

export default async function RetencijaPage() {
  const ctx = await requireAdminPage("settings:write");
  if (!ctx) {
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", "latin")}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Retencija i anonimizacija", script)}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {display("Usklađenost sa članom 21. ZZPL-a – čuvanje samo koliko je potrebno.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm text-school-700 underline dark:text-school-300">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <RetentionPanel script={script} />
    </div>
  );
}
