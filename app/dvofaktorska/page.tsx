import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { TwoFactorPanel } from "@/components/two-factor-panel";

export const metadata = pageMetadata("Bezbednost naloga");

export const dynamic = "force-dynamic";

export default async function TwoFactorPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  let user;
  try {
    // Stranica mora da se otvori i pre uključivanja 2FA, jer je to jedini
    // put do obavezne registracije za administratore i bibliotekare.
    user = await requireAuth({ allowWithoutTwoFactor: true });
  } catch {
    return <p className="card p-6">{display("Prijavite se da biste upravljali bezbednošću naloga.", script)}</p>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{display("Bezbednost naloga", script)}</h1>
        <Link href="/profil" className="text-sm link-brand">
          ← {display("Nazad na profil", script)}
        </Link>
      </div>
      <TwoFactorPanel script={script} enabled={user.twoFactorEnabled} />
    </div>
  );
}

