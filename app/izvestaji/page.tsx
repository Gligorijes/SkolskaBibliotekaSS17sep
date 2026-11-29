import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { and, count, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, loans, users, reservations } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";

export const metadata = pageMetadata("Izveštaji");

export const dynamic = "force-dynamic";

export default async function IzvestajiPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || !can(user.role, "reports:read")) {
    return <p className="card p-6">{display("Izveštaji su dostupni bibliotekaru i administratoru.", script)}</p>;
  }

  const monthly = await db.execute(sql`
    select to_char(date_trunc('month', loaned_at), 'YYYY-MM') as mesec,
           count(*)::int as pozajmice
    from loans
    where loaned_at >= now() - interval '12 months'
    group by 1 order by 1 desc limit 12
  `);

  const topBooks = await db
    .select({
      title: books.title,
      author: books.authors,
      total: count(loans.id),
    })
    .from(loans)
    .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .groupBy(books.id)
    .orderBy(desc(count(loans.id)))
    .limit(10);

  const overdueByDept = await db
    .select({
      department: users.department,
      total: count(loans.id),
    })
    .from(loans)
    .innerJoin(users, eq(loans.userId, users.id))
    .where(and(isNull(loans.returnedAt), lt(loans.dueAt, new Date())))
    .groupBy(users.department)
    .orderBy(desc(count(loans.id)));

  const [{ value: totalCopies }] = await db.select({ value: count() }).from(bookCopies);
  const [{ value: availableCopies }] = await db
    .select({ value: count() })
    .from(bookCopies)
    .where(eq(bookCopies.status, "available" as never));
  const [{ value: activeLoans }] = await db
    .select({ value: count() })
    .from(loans)
    .where(isNull(loans.returnedAt));
  const [{ value: waitingReservations }] = await db
    .select({ value: count() })
    .from(reservations)
    .where(eq(reservations.status, "waiting"));

  // Maturanti: poseban filtar za one koji još imaju nerazdužene knjige.
  const graduates = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      memberNumber: users.memberNumber,
      openLoans: sql<number>`(select count(*)::int from loans where loans.user_id = ${users.id} and loans.returned_at is null)`,
      oldestDue: sql<Date | null>`(select min(loans.due_at) from loans where loans.user_id = ${users.id} and loans.returned_at is null)`,
    })
    .from(users)
    .where(eq(users.accountStatus, "graduate"))
    .orderBy(users.lastName)
    .limit(200);
  const graduatesWithDebt = graduates.filter((g) => g.openLoans > 0);
  const graduatesClear = graduates.filter((g) => g.openLoans === 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{display("Izveštaji", script)}</h1>
        <a
          href="/api/admin/reports?format=csv"
          className="inline-flex min-h-touch items-center rounded-xl bg-school-700 px-4 py-2 text-sm text-white hover:bg-school-800"
        >
          {display("Preuzmi podatke (CSV)", script)}
        </a>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={display("Pregled fonda", script)}>
        {[
          [display("Primeraka ukupno", script), totalCopies],
          [display("Dostupno", script), availableCopies],
          [display("Aktivne pozajmice", script), activeLoans],
          [display("Rezervacije u redu", script), waitingReservations],
        ].map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-2xl font-bold text-brand-700 dark:text-brand-300">{value}</p>
            <p className="text-xs text-navy-500 dark:text-navy-400">{label}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Pozajmice po mesecima", script)}</h2>
          <div className="mt-3 divide-y text-sm">
            {monthly.map((r) => (
              <div key={String(r.mesec)} className="flex justify-between py-2">
                <span>{String(r.mesec)}</span>
                <span className="font-semibold">{Number(r.pozajmice)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Najtraženije knjige", script)}</h2>
          <div className="mt-3 divide-y text-sm">
            {topBooks.map((b, i) => {
              let authors = b.author;
              try { authors = (JSON.parse(b.author) as string[]).join(", "); } catch { /* ostavi sirovo */ }
              return (
                <div key={i} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{display(b.title, script)}</span>
                  <span className="text-xs text-navy-500 dark:text-navy-400">{authors} · {b.total}×</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-lg font-bold">{display("Kašnjenja po odeljenjima", script)}</h2>
          <div className="mt-3 divide-y text-sm">
            {overdueByDept.length === 0 && <p className="py-2 text-navy-500 dark:text-navy-400">{display("Nema kašnjenja.", script)}</p>}
            {overdueByDept.map((r) => (
              <div key={r.department ?? "n/a"} className="flex justify-between py-2">
                <span>{r.department ?? display("Bez odeljenja", script)}</span>
                <span className="font-semibold text-red-600">{r.total}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5 text-sm">
          <h2 className="text-lg font-bold">{display("Maturanti sa dugom", script)}</h2>
          <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
            {display("Maturanti koji još imaju nerazdužene primerke. Potvrda se izdaje tek po razduženju.", script)}
          </p>
          <div className="mt-3 divide-y text-sm">
            {graduatesWithDebt.length === 0 && (
              <p className="py-2 text-navy-500 dark:text-navy-400">{display("Nema maturanata sa dugom.", script)}</p>
            )}
            {graduatesWithDebt.map((g) => (
              <div key={g.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{g.firstName} {g.lastName} <span className="text-xs text-navy-500">({g.memberNumber})</span></span>
                <span className="text-xs font-semibold text-red-600">
                  {g.openLoans}× · {display("najstariji rok", script)}: {g.oldestDue ? formatDate(new Date(g.oldestDue)) : "—"}
                </span>
              </div>
            ))}
          </div>
          {graduatesClear.length > 0 && (
            <div className="mt-4 border-t border-navy-100 pt-3 dark:border-navy-800">
              <p className="text-xs font-semibold">{display("Maturanti bez duga – potvrda o razduženju", script)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {graduatesClear.map((g) => (
                  <a
                    key={g.id}
                    href={`/api/admin/graduates/potvrda?userId=${g.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm link-brand"
                  >
                    {g.firstName} {g.lastName} ↗
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="card p-5 text-sm">
          <h2 className="text-lg font-bold">{display("Napomena", script)}</h2>
          <p className="mt-2 text-navy-600 dark:text-navy-300">
            {display("Izveštaji ne sadrže osetljive podatke o ličnosti. Datumi su prikazani po zone Europe/Belgrade.", script)}
          </p>
          <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">{display("Ažurirano", script)}: {formatDate(new Date())}</p>
        </section>
      </div>
    </div>
  );
}

