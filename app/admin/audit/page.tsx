import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { AuditViewer } from "@/components/audit-viewer";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const ctx = await requireAdminPage("audit:read");
  if (!ctx) {
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", "latin")}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Audit log", script)}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {display("Nepromenljiva evidencija svih osetljivih radnji. IP adrese su hešovane.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm text-school-700 underline dark:text-school-300">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <AuditViewer script={script} />
    </div>
  );
}
