import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { and, count, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, loans, reservations } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { display, type Script, resolveScript } from "@/lib/translit";
import { formatDate } from "@/lib/dates";

export const metadata = pageMetadata("Izveštaji");

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  let user;
  try {
    user = await requireAuth();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Prijavite se da biste videli izveštaje.";
    return <p className="card p-6">{display(message, script)}</p>;
  }
  if (!can(user.role, "reports:read")) {
    return <p className="card p-6">{display("Nemaš ovlašćenje za izveštaje.", script)}</p>;
  }

  const [totalTitles, totalCopies, activeLoans, overdue, waitingRes, byCategory] = await Promise.all([
    db.select({ n: count() }).from(books),
    db.select({ n: count() }).from(bookCopies),
    db.select({ n: count() }).from(loans).where(isNull(loans.returnedAt)),
    db.select({ n: count() }).from(loans).where(and(isNull(loans.returnedAt), lt(loans.dueAt, new Date()))),
    db.select({ n: count() }).from(reservations).where(eq(reservations.status, "waiting")),
    db
      .select({ category: books.category, n: count() })
      .from(books)
      .groupBy(books.category)
      .orderBy(desc(count()))
      .limit(10),
  ]);

  const mostBorrowed = await db.execute<{ title: string; n: number }>(sql`
    select b.title, count(l.id)::int as n
    from loans l
    inner join book_copies bc on bc.id = l.copy_id
    inner join books b on b.id = bc.book_id
    group by b.id, b.title
    order by n desc
    limit 10
  `);

  const cards = [
    { label: "Naslova", value: totalTitles[0]?.n ?? 0 },
    { label: "Primeraka", value: totalCopies[0]?.n ?? 0 },
    { label: "Aktivnih pozajmica", value: activeLoans[0]?.n ?? 0 },
    { label: "Kašnjenja", value: overdue[0]?.n ?? 0 },
    { label: "Rezervacija u redu", value: waitingRes[0]?.n ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{display("Izveštaji i statistika", script)}</h1>
        <p className="page-subtitle">
          {display("Pregled fonda i pozajmica. Lični podaci učenika nisu prikazani.", script)}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((c) => {
          const isZero = (c.value ?? 0) === 0;
          return (
            <div key={c.label} className="stat-card">
              <p className={`stat-value ${isZero ? "text-navy-400 dark:text-navy-500" : ""}`}>
                {isZero ? "—" : c.value}
              </p>
              <p className="stat-label">{display(c.label, script)}</p>
              {isZero && (
                <p className="mt-2 text-xs text-navy-400 dark:text-navy-500">
                  {display("Nema podataka", script)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold text-brand-950 dark:text-white">{display("Najčitanije knjige", script)}</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {(mostBorrowed as unknown as Array<{ title: string; n: number }>).length === 0 && (
              <li className="text-slate-500">{display("Još nema podataka.", script)}</li>
            )}
            {(mostBorrowed as unknown as Array<{ title: string; n: number }>).map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{r.title}</span>
                <span className="shrink-0 font-semibold text-brand-800 dark:text-brand-200">{r.n}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold text-brand-950 dark:text-white">{display("Fond po kategorijama", script)}</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {byCategory.length === 0 && <li className="text-slate-500">{display("Još nema podataka.", script)}</li>}
            {byCategory.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{display(r.category ?? "Bez kategorije", script)}</span>
                <span className="shrink-0 font-semibold text-brand-800 dark:text-brand-200">{r.n}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <p className="text-xs text-slate-500">
        {display(`Datum izveštaja: ${formatDate(new Date())}. Izveštaj ne sadrži lične podatke učenika.`, script)}
      </p>
    </div>
  );
}
