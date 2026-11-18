import { cookies } from "next/headers";
import Link from "next/link";
import { and, count, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, loans, requiredReadings, schoolYears } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { formatDate, daysUntil } from "@/lib/dates";
import { SearchBar } from "@/components/search-bar";
import { BookCard } from "@/components/book-card";

export const dynamic = "force-dynamic";

async function availability(bookIds: string[]) {
  if (!bookIds.length) return new Map<string, number>();
  const rows = await db
    .select({ bookId: bookCopies.bookId, total: count() })
    .from(bookCopies)
    .where(and(inArray(bookCopies.bookId, bookIds), eq(bookCopies.status, "available")))
    .groupBy(bookCopies.bookId);
  return new Map(rows.map((r) => [r.bookId, r.total]));
}

export default async function HomePage() {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();

  const latest = await db
    .select()
    .from(books)
    .where(isNull(books.discardedAt))
    .orderBy(desc(books.createdAt))
    .limit(6);

  const popular = await db
    .select({
      id: books.id,
      title: books.title,
      authors: books.authors,
      category: books.category,
      coverUrl: books.coverUrl,
      times: sql<number>`count(*)::int`,
    })
    .from(loans)
    .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
    .innerJoin(books, eq(bookCopies.bookId, books.id))
    .groupBy(books.id)
    .orderBy(desc(sql`count(*)`))
    .limit(5);

  const [activeYear] = await db
    .select()
    .from(schoolYears)
    .where(eq(schoolYears.isActive, true))
    .limit(1);

  let reading: Array<{ book: typeof books.$inferSelect }> = [];
  if (user?.grade && activeYear) {
    reading = await db
      .select({ book: books })
      .from(requiredReadings)
      .innerJoin(books, eq(requiredReadings.bookId, books.id))
      .where(
        and(
          eq(requiredReadings.grade, user.grade),
          eq(requiredReadings.schoolYearId, activeYear.id),
          or(isNull(requiredReadings.profileId), eq(requiredReadings.profileId, user.profileId ?? "00000000-0000-0000-0000-000000000000")),
        ),
      )
      .limit(6);
  }

  let activeLoans: Array<{ id: string; title: string; dueAt: Date }> = [];
  if (user) {
    const rows = await db
      .select({ id: loans.id, title: books.title, dueAt: loans.dueAt })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .where(and(eq(loans.userId, user.id), isNull(loans.returnedAt)))
      .orderBy(loans.dueAt)
      .limit(5);
    activeLoans = rows;
  }

  const available = await availability([
    ...latest.map((b) => b.id),
    ...reading.map((r) => r.book.id),
  ]);

  return (
    <div className="space-y-10">
      <section className="rounded-3xl bg-gradient-to-br from-school-700 to-school-900 p-6 text-white dark:from-school-900 dark:to-slate-900 sm:p-10">
        <h1 className="max-w-2xl text-2xl font-bold sm:text-4xl">
          {display("Dobrodošli u školsku biblioteku", script)}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-school-100 sm:text-base">
          {display("Pretražujte katalog, rezervišite knjige i pratite svoje pozajmice.", script)}
        </p>
        <div className="mt-5 max-w-2xl">
          <SearchBar script={script} />
        </div>
        <p className="mt-2 text-xs text-school-200">
          {display("Srednja škola „17. septembar“, Vuka Karadžića 19, Lajkovac", script)}
        </p>
      </section>

      {user && activeLoans.length > 0 && (
        <section aria-labelledby="aktivne">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="aktivne" className="text-xl font-bold">{t("activeLoans", script)}</h2>
            <Link href="/moje-pozajmice" className="text-sm text-school-700 hover:underline dark:text-school-300">
              {t("viewAll", script)} →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeLoans.map((loan) => {
              const days = daysUntil(loan.dueAt);
              return (
                <div key={loan.id} className="card flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{display(loan.title, script)}</p>
                    <p className="text-xs text-slate-500">
                      {display("Rok", script)}: {formatDate(loan.dueAt)}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                    days < 0 ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                  }`}>
                    {days < 0 ? `${display("Kašnjenje", script)} ${-days} d.` : `${days} d.`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section aria-labelledby="lektira">
          <h2 id="lektira" className="mb-3 text-xl font-bold">{t("requiredReading", script)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reading.map((r) => (
              <BookCard key={r.book.id} book={r.book} script={script} availableCount={available.get(r.book.id) ?? 0} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="nove">
        <h2 id="nove" className="mb-3 text-xl font-bold">{t("newBooks", script)}</h2>
        {latest.length === 0 ? (
          <p className="card p-6 text-center text-slate-500">{t("empty", script)}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((book) => (
              <BookCard key={book.id} book={book} script={script} availableCount={available.get(book.id) ?? 0} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="najcitane">
        <h2 id="najcitane" className="mb-3 text-xl font-bold">{t("mostRead", script)}</h2>
        {popular.length === 0 ? (
          <p className="card p-6 text-center text-slate-500">{t("empty", script)}</p>
        ) : (
          <ol className="card divide-y">
            {popular.map((book, i) => (
              <li key={book.id} className="flex items-center gap-3 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-100 text-sm font-bold text-gold-700 dark:bg-gold-900 dark:text-gold-200">
                  {i + 1}
                </span>
                <Link href={`/katalog/${book.id}`} className="min-w-0 flex-1 truncate hover:underline">
                  {display(book.title, script)}
                </Link>
                <span className="shrink-0 text-xs text-slate-500">
                  {book.times}× {display("pozajmica", script)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
