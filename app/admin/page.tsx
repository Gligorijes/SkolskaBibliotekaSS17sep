import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { schoolYears, users, incidents, dataRequests } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script, resolveScript } from "@/lib/translit";
import { formatDate } from "@/lib/dates";
import { User, ShieldAlert, MailQuestion, CalendarClock } from "lucide-react";

export const metadata = pageMetadata("Panel administratora");

export const dynamic = "force-dynamic";

const links: Array<{ href: string; label: string; desc: string; permission: Parameters<typeof can>[1] }> = [
  { href: "/bibliotekar/knjige", label: "Upravljanje fondom", desc: "Dodaj knjigu, uredi podatke, dodaj primerke, obriši", permission: "catalog:write" },
  { href: "/bibliotekar", label: "Panel osoblja", desc: "Izdavanje, razduženje, korisnici i rezervacije", permission: "catalog:write" },
  { href: "/bibliotekar/zahtevi", label: "Zahtevi za izmenu podataka", desc: "Evidencija i odobrenje zahteva učenika i nastavnika", permission: "users:write" },
  { href: "/admin/godina", label: "Školska godina i prelazak", desc: "Dry run, potvrda, undo 24h", permission: "year:manage" },
  { href: "/admin/podesavanja", label: "Podešavanja i pravila", desc: "Rokovi, broj knjiga, domeni", permission: "settings:read" },
  { href: "/admin/audit", label: "Audit log", desc: "Nepromenljiva evidencija radnji", permission: "audit:read" },
  { href: "/admin/incidenti", label: "Registar incidenata", desc: "ZZPL član 33. i 34.", permission: "incidents:manage" },
  { href: "/admin/zahtevi", label: "Zahtevi lica", desc: "Pristup, ispravka, brisanje", permission: "data:export:all" },
  { href: "/admin/uvoz", label: "Uvoz i izvoz podataka", desc: "CSV/Excel, zaštita od formula", permission: "users:import" },
  { href: "/admin/inventura", label: "Inventura", desc: "Skeniranje bez izmene stanja fonda", permission: "copies:write" },
  { href: "/admin/retencija", label: "Retencija i anonimizacija", desc: "Brisanje po rokovima", permission: "settings:write" },
];

export default async function AdminPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return (
      <section className="card p-6">
        <h1 className="page-title">{display("Administracija je dostupna samo administratorima.", script)}</h1>
        <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="link-brand">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="link-brand">{display("prijavite drugim nalogom", script)}</Link>.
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
        <p className="eyebrow">{display("Administracija", script)}</p>
        <h1 className="page-title mt-1">{display("Panel administratora", script)}</h1>
        <p className="section-intro">
          {display("Aktivna školska godina", script)}: {activeYear?.label ?? "—"}
          {activeYear && ` · ${formatDate(activeYear.startDate)}–${formatDate(activeYear.endDate)}`}
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label={display("Pregled", script)}>
        {[
          { label: display("Učenika", script), value: students, icon: User, tone: "text-brand-700 bg-brand-50 dark:text-brand-200 dark:bg-brand-900/40", href: "/admin/users" },
          { label: display("Otvorenih incidenata", script), value: openIncidents, icon: ShieldAlert, tone: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/40", href: "/admin/incidenti", warn: openIncidents > 0 },
          { label: display("Novih zahteva", script), value: openRequests, icon: MailQuestion, tone: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40", href: "/admin/zahtevi" },
          { label: display("Godina", script), value: activeYear?.label ?? "—", icon: CalendarClock, tone: "text-navy-700 bg-navy-100 dark:text-navy-200 dark:bg-navy-800", href: "/admin/godina" },
        ].map((card) => {
          const Icon = card.icon;
          const isZero = typeof card.value === "number" && card.value === 0;
          return (
            <a key={card.label} href={card.href} className="stat-card transition hover:-translate-y-0.5 hover:shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="stat-label">{card.label}</p>
                  <p className={`stat-value ${card.warn ? "text-red-700 dark:text-red-300" : isZero ? "text-navy-400 dark:text-navy-500" : ""}`}>
                    {isZero ? "—" : card.value}
                  </p>
                </div>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${card.tone} ${isZero ? "opacity-50" : ""}`}>
                  <Icon size={19} aria-hidden />
                </span>
              </div>
              {isZero && (
                <p className="mt-2 text-xs text-navy-400 dark:text-navy-500">
                  {display("Nema podataka", script)}
                </p>
              )}
            </a>
          );
        })}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links
          .filter((l) => can(user.role, l.permission))
          .map((link) => (
            <Link key={link.href} href={link.href} className="card card-hover group p-5">
              <h2 className="section-title">{display(link.label, script)}</h2>
              <p className="mt-1 text-sm leading-relaxed text-navy-500 dark:text-navy-400">{display(link.desc, script)}</p>
              <span aria-hidden className="mt-3 grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 transition-all duration-150 ease-out-soft group-hover:translate-x-1 group-hover:bg-brand-700 group-hover:text-white dark:bg-brand-500/15 dark:text-brand-300">→</span>
            </Link>
          ))}
      </section>

      <section className="card p-5 text-sm">
        <h2 className="font-bold">{display("Bezbednosna napomena", script)}</h2>
        <p className="mt-2 text-navy-600 dark:text-navy-300">
          {display("Sve osetljive operacije zahtevaju ponovnu potvrdu identiteta i upisuju se u audit log. Prelazak školske godine može se poništiti u roku od 24 sata.", script)}
        </p>
        <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-semibold">{display("2FA / lokalni režim", script)}</p>
          <p className="mt-1">{display("2FA je trenutno isključena (nema nikakve veze sa prijavom ni izmenama). Kod za 2FA postoji, ali je deaktiviran.", script)}</p>
          <Link href="/dvofaktorska" className="link-brand mt-2 inline-flex items-center gap-1 text-sm font-semibold">
            {display("Podesi dvofaktorsku prijavu (2FA)", script)} →
          </Link>
        </div>
      </section>
    </div>
  );
}


