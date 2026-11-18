import { cookies } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { listUserSessions } from "@/lib/session";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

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
  const sessions = await listUserSessions(user.id);
  const activeSessions = sessions.filter((s) => !s.revokedAt && s.expiresAt > new Date());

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
            [display("Uloga", script), display(user.role, script)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card p-5" aria-labelledby="clanska">
        <h2 id="clanska" className="text-xl font-bold">{display("Članska kartica", script)}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {display("Prikažite QR kod bibliotekaru pri pozajmici.", script)}
        </p>
        <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={`QR kod članske karte ${user.memberNumber}`} className="h-48 w-48 rounded-xl" />
          <div>
            <p className="font-mono text-lg font-bold">{user.memberNumber}</p>
            <a href={`/api/member-card/pdf`} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm">{display("Štampaj karticu (PDF)", script)}</Button>
            </a>
          </div>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">{display("Bezbednost i podaci", script)}</h2>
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
