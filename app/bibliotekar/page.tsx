import { cookies } from "next/headers";
import { and, count, eq, gte, isNull, lt, or, sql, desc } from "drizzle-orm";
import { db } from "@/db";
import { loans, reservations, users, bookCopies, books, purchaseSuggestions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";
import { ActionTabs } from "@/components/action-tabs";
import { LoansChart } from "@/components/loans-chart";
import { ReturnByBarcodeButton } from "@/components/return-by-barcode-button";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function LibrarianDashboard() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return (
      <section className="card p-6">
        <h1 className="text-xl font-bold">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="text-school-700 underline dark:text-school-300">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="text-school-700 underline dark:text-school-300">{display("prijavite drugim nalogom", script)}</Link>.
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
    { label: display("Izdato danas", script), value: issuedToday, href: "/izvestaji" },
    { label: display("Vraćeno danas", script), value: returnedToday, href: "/izvestaji" },
    { label: display("U kašnjenju", script), value: overdue, href: "/bibliotekar/kašnjenja" },
    { label: display("Rezervacije", script), value: waiting, href: "/rezervacije" },
    { label: display("Predlozi", script), value: suggestions, href: "/predlog-nabavke" },
  ] as const;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{display("Panel bibliotekara", script)}</h1>
        {user.role === "admin" && <Link href="/admin" className="text-sm text-school-700 hover:underline dark:text-school-300">{display("Administracija", script)} →</Link>}
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-label={display("Statistika", script)}>
        {stats.map(({ label, value, href }) => (
          <Link key={label} href={href} className="card p-4 transition-shadow hover:shadow-md"
            aria-label={`${label}: ${value}`}>
            <p className="text-2xl font-bold text-school-700 dark:text-school-300">{value}</p>
            <p className="text-xs text-slate-500">{label} ↗</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 text-lg font-bold">{display("Brze akcije", script)}</h2>
          <ActionTabs script={script} />
        </div>
        <div className="card p-5">
          <h2 className="mb-3 text-lg font-bold">{display("Pozajmice po mesecima", script)}</h2>
          <LoansChart script={script} data={[...monthly].map((r) => ({ mesec: String(r.mesec), broj: Number(r.broj) }))} />
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link href="/bibliotekar/knjige" className="text-school-700 hover:underline dark:text-school-300">{display("Nova knjiga", script)} →</Link>
            <Link href="/izvestaji" className="text-school-700 hover:underline dark:text-school-300">{display("Izveštaji", script)} →</Link>
            <Link href="/bibliotekar/korisnici" className="text-school-700 hover:underline dark:text-school-300">{display("Korisnici", script)} →</Link>
            <Link href="/bibliotekar/kašnjenja" className="text-school-700 hover:underline dark:text-school-300">{display("Kašnjenja", script)} →</Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="kasnjenja">
        <h2 id="kasnjenja" className="mb-3 text-xl font-bold">{display("Kašnjenja", script)}</h2>
        {lateRows.length === 0 ? (
          <p className="card p-6 text-center text-slate-500">{display("Nema knjiga u kašnjenju.", script)}</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="p-3">{display("Učenik", script)}</th>
                  <th className="p-3">{display("Odeljenje", script)}</th>
                  <th className="p-3">{display("Knjiga", script)}</th>
                  <th className="p-3">{display("Rok", script)}</th>
                  <th className="p-3"><span className="sr-only">{display("Razduži", script)}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {lateRows.map(({ loan, book, copyBarcode, user: u }) => (
                  <tr key={loan.id}>
                    <td className="p-3">{u.firstName} {u.lastName}</td>
                    <td className="p-3">{u.department ?? "—"}</td>
                    <td className="p-3">
                      <Link href={`/katalog/${book.id}`} className="text-school-700 hover:underline dark:text-school-300">
                        {display(book.title, script)}
                      </Link>
                    </td>
                    <td className="p-3 text-red-700 dark:text-red-300">{formatDate(loan.dueAt)}</td>
                    <td className="p-3"><ReturnByBarcodeButton barcode={copyBarcode} script={script} /></td>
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
