import { cookies } from "next/headers";
import { and, count, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { loans, reservations, users, bookCopies, books, purchaseSuggestions, profileChangeRequests } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";
import { ActionTabs } from "@/components/action-tabs";
import { CountUp } from "@/components/count-up";
import { LoansChart } from "@/components/loans-chart";
import { ReturnByBarcodeButton } from "@/components/return-by-barcode-button";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, BookCheck, BookUp, CalendarClock, ClipboardCheck, Lightbulb } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LibrarianDashboard() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return (
      <section className="card p-8">
        <h1 className="font-display text-xl font-bold">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="link-brand">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="link-brand">{display("prijavite drugim nalogom", script)}</Link>.
        </p>
      </section>
    );
  }

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const [{ value: issuedToday }] = await db
    .select({ value: count() }).from(loans).where(gte(loans.loanedAt, start));
  const [{ value: returnedToday }] = await db
    .select({ value: count() }).from(loans).where(gte(loans.returnedAt, start));
  const [{ value: overdue }] = await db
    .select({ value: count() }).from(loans).where(and(isNull(loans.returnedAt), lt(loans.dueAt, new Date())));
  const [{ value: waiting }] = await db
    .select({ value: count() }).from(reservations).where(eq(reservations.status, "waiting"));
  const [{ value: suggestions }] = await db
    .select({ value: count() }).from(purchaseSuggestions).where(eq(purchaseSuggestions.status, "pending"));
  const [{ value: profileRequests }] = await db
    .select({ value: count() }).from(profileChangeRequests).where(eq(profileChangeRequests.status, "pending"));

  const monthly = await db.execute(sql`
    select to_char(date_trunc('month', loaned_at), 'Mon') as mesec,
           count(*)::int as broj
    from loans
    where loaned_at >= now() - interval '6 months'
    group by 1 order by min(loaned_at)
  `);

  const lateRows = await db
    .select({
      loan: loans,
      book: books,
      copyBarcode: bookCopies.barcode,
      user: { id: users.id, firstName: users.firstName, lastName: users.lastName, department: users.department, grade: users.grade },
    })
    .from(loans)
    .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .innerJoin(users, eq(loans.userId, users.id))
    .where(and(isNull(loans.returnedAt), lt(loans.dueAt, new Date())))
    .orderBy(loans.dueAt)
    .limit(20);

  const stats = [
    { label: display("Izdato danas", script), value: issuedToday, href: "/izvestaji", icon: BookUp },
    { label: display("Vraćeno danas", script), value: returnedToday, href: "/izvestaji", icon: BookCheck },
    { label: display("U kašnjenju", script), value: overdue, href: "/bibliotekar/kašnjenja", icon: AlertTriangle },
    { label: display("Rezervacije", script), value: waiting, href: "/rezervacije", icon: CalendarClock },
    { label: display("Predlozi", script), value: suggestions, href: "/predlog-nabavke", icon: Lightbulb },
    { label: display("Izmena podataka", script), value: profileRequests, href: "/bibliotekar/zahtevi", icon: ClipboardCheck },
  ] as const;

  return (
    <div className="space-y-7">
      <div className="stagger flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{display("Pregled dana", script)}</p>
          <h1 className="section-title mt-1">{display("Panel bibliotekara", script)}</h1>
        </div>
        {user.role === "admin" && (
          <Link href="/admin" className="link-brand inline-flex items-center gap-1 text-sm">
            {display("Administracija", script)} <ArrowUpRight size={14} aria-hidden />
          </Link>
        )}
      </div>

      <section className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label={display("Statistika", script)}>
        {stats.map(({ label, value, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="card card-hover group p-4 focus-visible:outline-none"
            aria-label={`${label}: ${value}`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition group-hover:bg-brand-500 group-hover:text-white dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/20">
                <Icon size={16} aria-hidden />
              </span>
              <ArrowUpRight
                size={14}
                aria-hidden
                className="text-navy-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-500"
              />
            </div>
            <p className="mt-3 font-display text-2xl font-bold leading-none text-navy-900 dark:text-navy-50">
              <CountUp value={value} />
            </p>
            <p className="mt-1.5 text-xs font-medium text-navy-500 dark:text-navy-400">{label}</p>
          </Link>
        ))}
      </section>

      <section className="stagger grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-4 font-display text-lg font-bold">{display("Brze akcije", script)}</h2>
          <Link href="/bibliotekar/knjige" className="btn btn-primary mb-4 w-full justify-center">
            {display("Upravljanje fondom – dodaj knjigu", script)} <ArrowUpRight size={16} aria-hidden />
          </Link>
          <ActionTabs script={script} />
        </div>
        <div className="card p-5">
          <h2 className="mb-4 font-display text-lg font-bold">{display("Pozajmice po mesecima", script)}</h2>
          <LoansChart script={script} data={[...monthly].map((r) => ({ mesec: String(r.mesec), broj: Number(r.broj) }))} />
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link href="/bibliotekar/knjige" className="link-brand">{display("Upravljanje fondom", script)} →</Link>
            <Link href="/izvestaji" className="link-brand">{display("Izveštaji", script)} →</Link>
            <Link href="/bibliotekar/korisnici" className="link-brand">{display("Korisnici", script)} →</Link>
            <Link href="/bibliotekar/kašnjenja" className="link-brand">{display("Kašnjenja", script)} →</Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="kasnjenja" className="reveal">
        <div className="mb-4">
          <p className="eyebrow">{display("Potrebna pažnja", script)}</p>
          <h2 id="kasnjenja" className="section-title mt-1">{display("Kašnjenja", script)}</h2>
        </div>
        {lateRows.length === 0 ? (
          <p className="card p-6 text-center text-navy-500 dark:text-navy-400">{display("Nema knjiga u kašnjenju.", script)}</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-navy-100 bg-navy-50/70 text-left text-[11px] uppercase tracking-wide text-navy-500 dark:border-navy-800 dark:bg-navy-800/50 dark:text-navy-400">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">{display("Učenik", script)}</th>
                  <th className="px-3 py-2.5 font-semibold">{display("Odeljenje", script)}</th>
                  <th className="px-3 py-2.5 font-semibold">{display("Knjiga", script)}</th>
                  <th className="px-3 py-2.5 font-semibold">{display("Rok", script)}</th>
                  <th className="px-3 py-2.5"><span className="sr-only">{display("Razduži", script)}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-800">
                {lateRows.map(({ loan, book, copyBarcode, user: u }) => (
                  <tr key={loan.id} className="transition hover:bg-brand-50/40 dark:hover:bg-navy-800/40">
                    <td className="px-3 py-3 font-medium text-navy-800 dark:text-navy-100">{u.firstName} {u.lastName}</td>
                    <td className="px-3 py-3 text-navy-500 dark:text-navy-400">{u.department ?? "—"}</td>
                    <td className="px-3 py-3">
                      <Link href={`/katalog/${book.id}`} className="link-brand">
                        {display(book.title, script)}
                      </Link>
                    </td>
                    <td className="px-3 py-3 font-medium text-red-600 dark:text-red-400">{formatDate(loan.dueAt)}</td>
                    <td className="px-3 py-3"><ReturnByBarcodeButton barcode={copyBarcode} script={script} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
