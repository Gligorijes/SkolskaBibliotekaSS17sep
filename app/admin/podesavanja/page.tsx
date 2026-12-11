import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { requireAdminPage, pageScript } from "@/lib/admin-page";
import { display } from "@/lib/translit";
import { SettingsPanel } from "@/components/settings-panel";

export const metadata = pageMetadata("Podešavanja i pravila");

export const dynamic = "force-dynamic";

export default async function PodesavanjaPage() {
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
          <p className="eyebrow">{display("Administracija", script)}</p>
          <h1 className="page-title mt-1">{display("Podešavanja i pravila", script)}</h1>
          <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
            {display("Centralizovana pravila pozajmica i bezbednosna podešavanja.", script)}
          </p>
        </div>
        <Link href="/admin" className="text-sm link-brand">
          ← {display("Nazad na administraciju", script)}
        </Link>
      </div>
      <SettingsPanel script={script} />
    </div>
  );
}


