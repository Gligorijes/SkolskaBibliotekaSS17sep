import { cookies } from "next/headers";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { schoolYears, users, incidents, dataRequests } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

const links: Array<{ href: string; label: string; desc: string; permission: Parameters<typeof can>[1] }> = [
  { href: "/bibliotekar/knjige", label: "Upravljanje fondom", desc: "Dodaj knjigu, uredi podatke, dodaj primerke, obriši", permission: "catalog:write" },
  { href: "/bibliotekar", label: "Panel bibliotekara", desc: "Izdavanje, razduženje, korisnici i rezervacije", permission: "catalog:write" },
  { href: "/bibliotekar/zahtevi", label: "Zahtevi za izmenu podataka", desc: "Evidencija i odobrenje zahteva učenika i nastavnika", permission: "users:write" },
  { href: "/admin/godina", label: "Školska godina i prelazak", desc: "Dry run, potvrda, undo 24h", permission: "year:manage" },
  { href: "/admin/podesavanja", label: "Podešavanja i pravila", desc: "Rokovi, broj knjiga, domeni", permission: "settings:read" },
  { href: "/admin/audit", label: "Audit log", desc: "Nepromenljiva evidencija radnji", permission: "audit:read" },
  { href: "/admin/incidenti", label: "Registar incidenata", desc: "ZZPL član 33. i 34.", permission: "incidents:manage" },
  { href: "/admin/zahtevi", label: "Zahtevi lica", desc: "Pristup, ispravka, brisanje", permission: "data:export:all" },
  { href: "/admin/uvoz", label: "Uvoz i izvoz podataka", desc: "CSV/Excel, zaštita od formula", permission: "users:import" },
  { href: "/admin/retencija", label: "Retencija i anonimizacija", desc: "Brisanje po rokovima", permission: "settings:write" },
];

export default async function AdminPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return (
      <section className="card p-6">
        <h1 className="text-xl font-bold">{display("Administracija je dostupna samo administratorima.", script)}</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="text-school-700 underline dark:text-school-300">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="text-school-700 underline dark:text-school-300">{display("prijavite drugim nalogom", script)}</Link>.
        </p>
      </section>
    );
  }

  const [activeYear] = await db.select().from(schoolYears).where(eq(schoolYears.isActive, true)).limit(1);
  const [{ value: students }] = await db.select({ value: count() }).from(users).where(eq(users.role, "student"));
  const [{ value: openIncidents }] = await db.select({ value: count() }).from(incidents).where(eq(incidents.status, "open"));
  const [{ value: openRequests }] = await db
    .select({ value: count() })
    .from(dataRequests)
    .where(eq(dataRequests.status, "received"));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{display("Administracija", script)}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {display("Aktivna školska godina", script)}: {activeYear?.label ?? "—"}
          {activeYear && ` · ${formatDate(activeYear.startDate)}–${formatDate(activeYear.endDate)}`}
        </p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={display("Pregled", script)}>
        {[
          [display("Učenika", script), students],
          [display("Otvorenih incidenata", script), openIncidents],
          [display("Novih zahteva", script), openRequests],
          [display("Godina", script), activeYear?.label ?? "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-2xl font-bold text-school-700 dark:text-school-300">{value}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links
          .filter((l) => can(user.role, l.permission))
          .map((link) => (
            <Link key={link.href} href={link.href} className="card p-5 transition-shadow hover:shadow-md">
              <h2 className="font-bold text-school-800 dark:text-school-300">{display(link.label, script)}</h2>
              <p className="mt-1 text-sm text-slate-500">{display(link.desc, script)}</p>
              <span className="mt-3 inline-block text-sm text-school-700 dark:text-school-300">→</span>
            </Link>
          ))}
      </section>

      <section className="card p-5 text-sm">
        <h2 className="font-bold">{display("Bezbednosna napomena", script)}</h2>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {display("Sve osetljive operacije zahtevaju ponovnu potvrdu identiteta i upisuju se u audit log. Prelazak školske godine može se poništiti u roku od 24 sata.", script)}
        </p>
      </section>
    </div>
  );
}
