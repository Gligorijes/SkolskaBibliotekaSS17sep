import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, BookMarked, BookOpen, CalendarClock, Library } from "lucide-react";
import { and, count, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, loans, requiredReadings, schoolYears } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { formatDate, daysUntil } from "@/lib/dates";
import { SearchBar } from "@/components/search-bar";
import { BookCard } from "@/components/book-card";
import { BookCover } from "@/components/book-cover";
import { CountUp } from "@/components/count-up";
import { cn } from "@/lib/utils";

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

const heroSlots = [
  "left-1 top-12 -rotate-6",
  "left-[32%] top-0 rotate-2",
  "right-2 top-16 rotate-6",
];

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
    .where(isNull(books.discardedAt))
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

  let activeLoans: Array<{
    id: string;
    title: string;
    authors: string;
    category: string | null;
    coverUrl: string | null;
    dueAt: Date;
  }> = [];
  if (user) {
    activeLoans = await db
      .select({
        id: loans.id,
        title: books.title,
        authors: books.authors,
        category: books.category,
        coverUrl: books.coverUrl,
        dueAt: loans.dueAt,
      })
      .from(loans)
      .innerJoin(bookCopies, eq(loans.copyId, bookCopies.id))
      .innerJoin(books, eq(bookCopies.bookId, books.id))
      .where(and(eq(loans.userId, user.id), isNull(loans.returnedAt)))
      .orderBy(loans.dueAt)
      .limit(5);
  }

  const [{ value: totalBooks }] = await db.select({ value: count() }).from(books).where(isNull(books.discardedAt));
  const [{ value: availableCopies }] = await db
    .select({ value: count() })
    .from(bookCopies)
    .where(eq(bookCopies.status, "available"));
  const [{ value: activeLoanCount }] = await db.select({ value: count() }).from(loans).where(isNull(loans.returnedAt));

  const available = await availability([
    ...latest.map((b) => b.id),
    ...reading.map((r) => r.book.id),
  ]);

  const heroBooks = latest.slice(0, 3);
  const nextLoan = activeLoans[0];
  const nextDays = nextLoan ? daysUntil(nextLoan.dueAt) : 0;

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-4xl bg-navy-950 px-6 py-10 text-white shadow-lift sm:px-10 sm:py-14">
        <div aria-hidden className="animate-float pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" />
        <div aria-hidden className="animate-float-slow pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-gold-300/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-20%,rgba(255,255,255,0.08),transparent)]" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="stagger">
            <p className="eyebrow text-gold-300">{display("Školska biblioteka", script)}</p>
            <h1 className="mt-3 font-display text-3xl font-bold leading-[1.06] tracking-tight sm:text-5xl">
              {display("Dobrodošli u", script)}{" "}
              <span className="text-shimmer bg-gradient-to-r from-gold-200 via-gold-300 to-brand-300 bg-clip-text text-transparent">
                {display("školsku biblioteku", script)}
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-navy-200 sm:text-base">
              {display("Pretražujte katalog, rezervišite knjige i pratite svoje pozajmice — sve na jednom mestu.", script)}
            </p>

            <div className="mt-6 max-w-xl">
              <SearchBar script={script} />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/katalog" className="btn btn-primary px-5">
                {display("Istraži katalog", script)} <ArrowRight size={16} aria-hidden />
              </Link>
              <Link
                href={user ? "/moje-pozajmice" : "/prijava"}
                className="btn border border-white/20 bg-white/5 px-5 text-white backdrop-blur transition hover:border-white/35 hover:bg-white/10"
              >
                {user ? display("Moje pozajmice", script) : t("login", script)}
              </Link>
              {(user?.role === "librarian" || user?.role === "admin") && (
                <Link
                  href="/bibliotekar/knjige"
                  className="btn border border-gold-300/40 bg-gold-300/10 px-5 text-gold-100 backdrop-blur transition hover:bg-gold-300/20"
                >
                  {display("Upravljanje fondom", script)} <ArrowRight size={16} aria-hidden />
                </Link>
              )}
              {user?.role === "admin" && (
                <Link
                  href="/admin"
                  className="btn border border-white/20 bg-white/5 px-5 text-white backdrop-blur transition hover:border-white/35 hover:bg-white/10"
                >
                  {display("Administracija", script)} <ArrowRight size={16} aria-hidden />
                </Link>
              )}
            </div>

            <ul className="mt-5 flex flex-wrap items-center gap-2 text-xs">
              {[
                display("Katalog knjiga", script),
                display("Lektira po razredu", script),
                display("Online rezervacije", script),
              ].map((chip) => (
                <li
                  key={chip}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-navy-100 backdrop-blur"
                >
                  {chip}
                </li>
              ))}
            </ul>

            <p className="mt-5 text-xs text-navy-400">
              {display("Srednja škola „17. septembar“, Vuka Karadžića 19, Lajkovac", script)}
            </p>

            {heroBooks.length > 0 && (
              <div aria-hidden className="mt-7 flex items-end gap-3 lg:hidden">
                {heroBooks.map((book, index) => (
                  <div
                    key={book.id}
                    className={cn(
                      "w-[72px] shrink-0 overflow-hidden rounded-lg shadow-lift ring-1 ring-white/15",
                      index === 1 && "w-[86px] -translate-y-2",
                      index === 0 && "-rotate-3",
                      index === 2 && "rotate-3",
                    )}
                  >
                    <div className="aspect-[2/3]">
                      <BookCover book={book} script={script} size="sm" sizes="86px" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {heroBooks.length > 0 && (
            <div aria-hidden className="relative hidden h-[340px] lg:block">
              {heroBooks.map((book, index) => (
                <div key={book.id} className={cn("absolute w-40 xl:w-44", heroSlots[index])}>
                  <div className={index === 1 ? "animate-float-slow" : "animate-float"}>
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl shadow-lift ring-1 ring-white/15">
                      <BookCover book={book} script={script} size="md" sizes="180px" />
                    </div>
                  </div>
                </div>
              ))}
              <span className="pointer-events-none absolute inset-x-6 bottom-0 h-24 bg-gradient-to-t from-navy-950 to-transparent" />
            </div>
          )}
        </div>
      </section>

      <section aria-label={display("Brojevi biblioteke", script)} className="stagger grid grid-cols-3 gap-2.5 sm:gap-3">
        {[
          { label: display("Naslova u fondu", script), value: totalBooks, icon: Library },
          { label: display("Primeraka dostupno", script), value: availableCopies, icon: BookOpen },
          { label: display("Aktivnih pozajmica", script), value: activeLoanCount, icon: BookMarked },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="card flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/20">
                <Icon size={17} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xl font-bold leading-none tracking-tight text-navy-900 dark:text-navy-50 sm:text-2xl">
                  <CountUp value={stat.value} />
                </p>
                <p className="mt-1 text-[11px] font-medium leading-tight text-navy-500 dark:text-navy-400">{stat.label}</p>
              </div>
            </div>
          );
        })}
      </section>

      {nextLoan && (
        <section aria-labelledby="nastavi" className="reveal">
          <div className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg shadow-soft ring-1 ring-black/5">
                <BookCover book={nextLoan} script={script} size="sm" sizes="64px" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="eyebrow">{display("Nastavi čitanje", script)}</p>
                <h2 id="nastavi" className="mt-0.5 truncate font-display text-lg font-bold text-navy-900 dark:text-navy-50">
                  {display(nextLoan.title, script)}
                </h2>
                <p className="mt-0.5 text-xs text-navy-500 dark:text-navy-400">
                  {display("Rok vraćanja", script)}: {formatDate(nextLoan.dueAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                <span
                  className={cn(
                    "badge shrink-0",
                    nextDays < 0
                      ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                      : nextDays <= 3
                        ? "badge-warn"
                        : "badge-ok",
                  )}
                >
                  {nextDays < 0
                    ? `${display("Kašnjenje", script)} ${-nextDays} d.`
                    : nextDays === 0
                      ? display("Danas", script)
                      : `${nextDays} ${display("dana", script)}`}
                </span>
                <Link href="/moje-pozajmice" className="link-brand inline-flex items-center gap-1 text-xs">
                  {activeLoans.length > 1 ? `${activeLoans.length} ${display("pozajmice", script)}` : display("Detalji", script)}
                  <ArrowRight size={12} aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {reading.length > 0 && (
        <section aria-labelledby="lektira" className="reveal">
          <div className="mb-4">
            <p className="eyebrow">{display("Za tvoj razred", script)}</p>
            <h2 id="lektira" className="section-title mt-1">{t("requiredReading", script)}</h2>
          </div>
          <div className="stagger grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {reading.map((r) => (
              <BookCard
                key={r.book.id}
                book={r.book}
                script={script}
                availableCount={available.get(r.book.id) ?? 0}
                canReserve={Boolean(user)}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="nove" className="reveal">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{display("Sveže u fondu", script)}</p>
            <h2 id="nove" className="section-title mt-1">{t("newBooks", script)}</h2>
          </div>
          <Link href="/katalog" className="link-brand inline-flex shrink-0 items-center gap-1 text-sm">
            {display("Ceo katalog", script)} <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
        {latest.length === 0 ? (
          <p className="card p-6 text-center text-navy-500">{t("empty", script)}</p>
        ) : (
          <div className="stagger grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {latest.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                script={script}
                availableCount={available.get(book.id) ?? 0}
                canReserve={Boolean(user)}
              />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="najcitane" className="reveal">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{display("Najtraženije", script)}</p>
            <h2 id="najcitane" className="section-title mt-1">{t("mostRead", script)}</h2>
          </div>
          <span className="hidden items-center gap-1 text-xs text-navy-400 dark:text-navy-500 sm:inline-flex">
            <CalendarClock size={13} aria-hidden /> {display("prema broju pozajmica", script)}
          </span>
        </div>
        {popular.length === 0 ? (
          <p className="card p-6 text-center text-navy-500">{t("empty", script)}</p>
        ) : (
          <ol className="card stagger divide-y divide-navy-100 overflow-hidden dark:divide-navy-800">
            {popular.map((book, i) => (
              <li key={book.id} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold-100 font-display text-sm font-bold text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
                  {i + 1}
                </span>
                <Link
                  href={`/katalog/${book.id}`}
                  className="min-w-0 flex-1 truncate font-medium text-navy-800 transition group-hover:text-brand-700 dark:text-navy-100 dark:group-hover:text-brand-300"
                >
                  {display(book.title, script)}
                </Link>
                <span className="shrink-0 text-xs text-navy-500 dark:text-navy-400">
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
