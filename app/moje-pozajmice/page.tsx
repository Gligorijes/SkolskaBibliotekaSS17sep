import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { loans, bookCopies, books } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { formatDate, daysUntil } from "@/lib/dates";
import Link from "next/link";
import { RenewButton } from "@/components/renew-button";

export const metadata = pageMetadata("Moje pozajmice");

export const dynamic = "force-dynamic";

export default async function MyLoansPage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUserSafe();
  if (!user) {
    return <p className="card p-6">{display("Prijavite se da biste videli svoje pozajmice.", script)}</p>;
  }

  const rows = await db
    .select({ loan: loans, book: books, copy: bookCopies })
    .from(loans)
    .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .where(eq(loans.userId, user.id))
    .orderBy(desc(loans.loanedAt))
    .limit(100);

  const active = rows.filter((r) => !r.loan.returnedAt);
  const history = rows.filter((r) => r.loan.returnedAt);

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">{display("Čitalački nalog", script)}</p>
        <h1 className="page-title mt-1">{display("Moje pozajmice", script)}</h1>
      </div>

      <section aria-labelledby="aktivne-p" >
        <h2 id="aktivne-p" className="mb-3 section-title">{display("Aktivne", script)}</h2>
        {active.length === 0 ? (
          <p className="card border-dashed p-6 text-center text-sm text-navy-500 dark:text-navy-400">{display("Trenutno nemate aktivnih pozajmica.", script)}</p>
        ) : (
          <div className="space-y-3">
            {active.map(({ loan, book, copy }) => {
              const days = daysUntil(loan.dueAt);
              return (
                <div key={loan.id} className="card card-hover flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/katalog/${book.id}`} className="font-semibold hover:text-brand-700 dark:hover:text-brand-300">{display(book.title, script)}</Link>
                    <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
                      {display("Inventarni broj", script)}: {copy.inventoryNumber} · {display("Rok", script)}: {formatDate(loan.dueAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      days < 0 ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                    }`}>
                      {days < 0 ? `${display("Kašnjenje", script)} ${-days} d.` : `${display("Još", script)} ${days} d.`}
                    </span>
                    <RenewButton loanId={loan.id} script={script} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="istorija" >
        <h2 id="istorija" className="mb-3 section-title">{display("Istorija", script)}</h2>
        {history.length === 0 ? (
          <p className="card border-dashed p-6 text-center text-sm text-navy-500 dark:text-navy-400">{display("Još nema vraćenih knjiga.", script)}</p>
        ) : (
          <div className="card divide-y divide-navy-100 overflow-hidden dark:divide-navy-800">
            {history.map(({ loan, book }) => (
              <div key={loan.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm transition hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                <Link href={`/katalog/${book.id}`} className="hover:text-brand-700 dark:hover:text-brand-300">{display(book.title, script)}</Link>
                <span className="text-xs text-navy-500 dark:text-navy-400">
                  {formatDate(loan.loanedAt)} → {loan.returnedAt ? formatDate(loan.returnedAt) : "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

async function getCurrentUserSafe() {
  try {
    return await requireAuth();
  } catch {
    return null;
  }
}

