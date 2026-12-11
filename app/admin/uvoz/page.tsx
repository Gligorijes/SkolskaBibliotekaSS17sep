import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { ImportPanel } from "@/components/import-panel";
import { UsersPanel } from "@/components/users-panel";

export const metadata = pageMetadata("Uvoz i izvoz podataka");

export const dynamic = "force-dynamic";

export default async function UvozPage() {
  const ctx = await requireAdminPage("users:import");
  if (!ctx) {
    const script = await pageScript();
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", script)}</p>;
  }
  const { script } = ctx;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{display("Uvoz i izvoz podataka", script)}</h1>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Uvoz kataloga sa pregledom i zaštitom od formula injection.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <ImportPanel script={script} />
      <UsersPanel script={script} canManageStaff={ctx.user.role === "admin"} />
    </div>
  );
}


