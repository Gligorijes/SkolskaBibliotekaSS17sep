import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { InventoryPanel } from "@/components/inventory-panel";

export const metadata = pageMetadata("Inventura");

export const dynamic = "force-dynamic";

export default async function InventuraPage() {
  const ctx = await requireAdminPage("copies:write");
  if (!ctx) {
    const script = await pageScript();
    return <p className="card p-6">{display("Pristup je dozvoljen samo administratorima.", script)}</p>;
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">{display("Administracija", ctx.script)}</p>
          <h1 className="page-title mt-1">{display("Inventura", ctx.script)}</h1>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", ctx.script)}
        </Link>
      </div>
      <InventoryPanel script={ctx.script} />
    </div>
  );
}
