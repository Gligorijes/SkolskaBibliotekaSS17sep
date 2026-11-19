import { cookies } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import { desc, eq } from "drizzle-orm";
import { IdCard, Printer } from "lucide-react";
import { db } from "@/db";
import { profileChangeRequests, type Role } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { listUserSessions } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { ProfileChangeForm } from "@/components/profile-change-form";

export const dynamic = "force-dynamic";

const roleLabels: Record<Role, string> = {
  student: "Učenik",
  teacher: "Nastavnik",
  librarian: "Bibliotekar",
  admin: "Administrator",
};

export default async function ProfilePage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  let user;
  try {
    user = await requireAuth();
  } catch {
    return <p className="card p-6">{display("Prijavite se da biste videli profil.", script)}</p>;
  }
  const qr = await QRCode.toDataURL(`SB17SEP:${user.memberNumber}`, { width: 320, margin: 2 });
  const uloga = display(roleLabels[user.role], script);
  const detalji = [
    user.grade ? `${user.grade}. razred` : "",
    user.department ? `${display("Odeljenje", script)} ${user.department}` : "",
  ].filter(Boolean).join(" · ");
  const sessions = await listUserSessions(user.id);
  const activeSessions = sessions.filter((s) => !s.revokedAt && s.expiresAt > new Date());
  const zahtevi = await db
    .select({
      id: profileChangeRequests.id,
      status: profileChangeRequests.status,
      changes: profileChangeRequests.changes,
      note: profileChangeRequests.note,
      decisionNote: profileChangeRequests.decisionNote,
      createdAt: profileChangeRequests.createdAt,
      decidedAt: profileChangeRequests.decidedAt,
    })
    .from(profileChangeRequests)
    .where(eq(profileChangeRequests.userId, user.id))
    .orderBy(desc(profileChangeRequests.createdAt))
    .limit(30);

  return (
    <div className="stagger mx-auto max-w-3xl space-y-6">
      <h1 className="font-display text-3xl font-bold tracking-tight">{display("Moj profil", script)}</h1>

      <section className="card p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            [display("Ime i prezime", script), `${user.firstName} ${user.lastName}`],
            [display("Email", script), user.email],
            [display("Razred", script), user.grade ? `${user.grade}.` : "—"],
            [display("Odeljenje", script), user.department ?? "—"],
            [display("Članski broj", script), user.memberNumber],
            [display("Uloga", script), uloga],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section data-testid="clanska-kartica" className="card overflow-hidden" aria-labelledby="clanska">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-5 py-4 dark:border-navy-800">
          <div>
            <h2 id="clanska" className="flex items-center gap-2 text-lg font-bold">
              <IdCard size={19} className="text-brand-500" aria-hidden />
              {display("Članska kartica", script)}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-navy-400">
              {display("Prikažite QR kod bibliotekaru pri pozajmici.", script)}
            </p>
          </div>
          <a href="/api/member-card/pdf" target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm">
              <Printer size={15} aria-hidden />
              {display("Štampaj karticu (PDF)", script)}
            </Button>
          </a>
        </div>

        <div className="relative isolate overflow-hidden bg-gradient-to-br from-navy-900 via-navy-950 to-brand-950 p-5 text-white sm:p-7">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand-500/25 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-gold-300/20 blur-3xl" />

          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span aria-hidden className="h-1 w-10 rounded-full bg-gold-300" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-300">
                  {display("Školska biblioteka", script)}
                </p>
              </div>
              <p className="mt-4 font-display text-2xl font-bold leading-tight sm:text-3xl">
                {`${user.firstName} ${user.lastName}`}
              </p>
              <p className="mt-1 text-sm text-navy-200">
                {uloga}{detalji ? ` · ${detalji}` : ""}
              </p>

              <div className="mt-6 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm sm:inline-block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-300">
                  {display("Članski broj", script)}
                </p>
                <p data-testid="clanski-broj" className="mt-1 font-mono text-xl font-bold tracking-wider text-white sm:text-2xl">
                  {user.memberNumber}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-center gap-2 sm:items-end">
              <div className="rounded-2xl bg-white p-2 shadow-lift ring-1 ring-black/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qr}
                  alt={`QR kod članske karte ${user.memberNumber}`}
                  className="h-40 w-40 rounded-lg sm:h-44 sm:w-44"
                />
              </div>
              <p className="text-center text-[11px] text-navy-300 sm:text-right">
                {display("Skenirajte pri pozajmici", script)}
              </p>
            </div>
          </div>

          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold-300/60 to-transparent" />
        </div>
      </section>

      <section className="card p-5 sm:p-6" aria-labelledby="izmena-podataka">
        <ProfileChangeForm
          script={script}
          initial={{
            firstName: user.firstName,
            lastName: user.lastName,
            grade: user.grade,
            department: user.department,
          }}
          email={user.email}
          memberNumber={user.memberNumber}
          requests={zahtevi.map((r) => ({
            id: r.id,
            status: r.status,
            changes: r.changes,
            note: r.note,
            decisionNote: r.decisionNote,
            createdAt: r.createdAt.toISOString(),
            decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
          }))}
        />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="section-title">{display("Bezbednost i podaci", script)}</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/promena-lozinke"><Button variant="outline" size="sm">{display("Promeni lozinku", script)}</Button></Link>
          <Link href="/dvofaktorska"><Button variant="outline" size="sm">{display("Dvofaktorska autentikacija", script)}</Button></Link>
          <Link href="/moji-podaci"><Button variant="outline" size="sm">{display("Moji podaci", script)}</Button></Link>
          <Link href="/zahtevi"><Button variant="outline" size="sm">{display("Zahtevi za podatke", script)}</Button></Link>
        </div>
        <p className="mt-4 text-sm text-slate-500">
          {display("Aktivnih uređaja", script)}: {activeSessions.length}
        </p>
        <form action="/api/auth/sessions/logout-all" method="post">
          <Button variant="danger" size="sm" className="mt-2">{display("Odjavi se sa svih uređaja", script)}</Button>
        </form>
      </section>
    </div>
  );
}
