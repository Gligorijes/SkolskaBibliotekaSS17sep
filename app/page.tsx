import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, BookMarked, BookOpen, CalendarClock, Library, User } from "lucide-react";
import { and, count, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, loans, requiredReadings, schoolYears } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, type Script, resolveScript } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { formatDate, daysUntil, oneYearAgo } from "@/lib/dates";
import { SearchBar } from "@/components/search-bar";
import { BookCard } from "@/components/book-card";
import { BookCover } from "@/components/book-cover";
import { CountUp } from "@/components/count-up";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = pageMetadata("Početna");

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
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();

  // Sve nezavisne upite pokrećemo paralelno; „Najčitanije“ gleda samo poslednjih
  // godinu dana pa je upit relevantniji i skenira manje redova.
  const popularSince = oneYearAgo();
  type ActiveLoan = {
    id: string;
    title: string;
    authors: string;
    category: string | null;
    coverUrl: string | null;
    dueAt: Date;
  };
  const activeLoansQuery: Promise<ActiveLoan[]> = user
    ? db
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
        .limit(5)
    : Promise.resolve([]);

  const [
    latest,
    popular,
    [activeYear],
    [{ value: totalBooks }],
    [{ value: availableCopies }],
    [{ value: activeLoanCount }],
    activeLoans,
  ] = await Promise.all([
    db
      .select()
      .from(books)
      .where(isNull(books.discardedAt))
      .orderBy(desc(books.createdAt))
      .limit(6),
    db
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
      .where(and(isNull(books.discardedAt), gte(loans.loanedAt, popularSince)))
      .groupBy(books.id)
      .orderBy(desc(sql`count(*)`))
      .limit(5),
    db.select().from(schoolYears).where(eq(schoolYears.isActive, true)).limit(1),
    db.select({ value: count() }).from(books).where(isNull(books.discardedAt)),
    db.select({ value: count() }).from(bookCopies).where(eq(bookCopies.status, "available")),
    db.select({ value: count() }).from(loans).where(isNull(loans.returnedAt)),
    activeLoansQuery,
  ]);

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

  const available = await availability([
    ...latest.map((b) => b.id),
    ...reading.map((r) => r.book.id),
  ]);

  const nextLoan = activeLoans[0];
  const nextDays = nextLoan ? daysUntil(nextLoan.dueAt) : 0;
  const staff = user?.role === "librarian" || user?.role === "admin";
  const stats = [
    { label: display("Naslova u fondu", script), value: totalBooks },
    { label: display("Primeraka dostupno", script), value: availableCopies },
    { label: display("Aktivnih pozajmica", script), value: activeLoanCount },
  ];

  return (
    <div className="space-y-10">
      <section className="reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white shadow-lift">
        <div aria-hidden className="pointer-events-none absolute -left-20 top-8 h-56 w-56 rounded-full bg-accent-400/15 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-14 bottom-16 h-48 w-48 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="relative grid gap-10 px-6 pb-8 pt-9 sm:px-10 sm:pb-10 sm:pt-11 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center">
          <div className="reveal-1 relative max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-300">
              {display("Školska biblioteka · Srednja škola „17. septembar“", script)}
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold leading-[1.1] tracking-tight sm:text-[38px]">
              {user
                ? `${display("Dobro došli", script)}, ${user.firstName}`
                : display("Dobrodošli u školsku biblioteku", script)}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-navy-300 sm:text-[15px]">
              {display("Pretražite fond, rezervišite knjigu i pratite rokove vraćanja — sve na jednom mestu.", script)}
            </p>

            <div className="mt-6 max-w-xl">
              <SearchBar script={script} variant="hero" />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/katalog" className={buttonVariants({ variant: "accent", className: "px-5 shadow-glow" })}>
                {display("Istraži katalog", script)} <ArrowRight size={16} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href={user ? "/moje-pozajmice" : "/prijava"}
                className="group text-sm font-semibold text-navy-200 underline-offset-4 transition hover:text-white hover:underline"
              >
                {user ? display("Moje pozajmice", script) : display("Prijavi se na nalog", script)}
              </Link>
            </div>
          </div>

          <nav aria-label={display("Brzi pristup", script)} className="reveal-3 relative hidden lg:block">
            <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-3 shadow-lift backdrop-blur-md">
              <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.16em] text-accent-200">
                {display("Brzi pristup", script)}
              </p>
              {[
                { href: "/katalog", label: display("Katalog knjiga", script), icon: Library },
                // Lične stavke samo za prijavljene; neprijavljeni dobijaju prijavu.
                ...(user
                  ? [
                      { href: "/moje-pozajmice", label: display("Moje pozajmice", script), icon: BookMarked },
                      { href: "/rezervacije", label: display("Rezervacije", script), icon: CalendarClock },
                    ]
                  : [{ href: "/prijava", label: display("Prijava", script), icon: User }]),
                { href: "/o-biblioteci", label: display("O biblioteci", script), icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex min-h-touch items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium text-navy-100 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft hover:translate-x-0.5 hover:bg-white/10 hover:text-white"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/10 text-accent-300 transition group-hover:bg-accent-400/20 group-hover:text-accent-200">
                        <Icon size={15} aria-hidden />
                      </span>
                      {item.label}
                    </span>
                    <ArrowRight size={14} className="text-navy-400 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 group-hover:translate-x-0.5 group-hover:text-white" aria-hidden />
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>

        <dl className="reveal-2 relative grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 bg-navy-950/10">
          {stats.map((stat) => (
            <div key={stat.label} className="px-5 py-4 transition hover:bg-white/5 sm:px-8">
              <dt className="text-xs font-semibold uppercase leading-tight tracking-[0.12em] text-navy-300 sm:text-xs">
                {stat.label}
              </dt>
              <dd className="mt-1.5 font-display text-xl font-bold leading-none tabular-nums sm:text-2xl">
                <CountUp value={stat.value} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {nextLoan && (
        <section aria-labelledby="nastavi" className="reveal">
          <div className="card card-hover relative overflow-hidden bg-gradient-to-br from-cream-50 via-white to-accent-50/60 dark:from-navy-900 dark:via-navy-900 dark:to-brand-950/35">
            <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-accent-400/10 blur-2xl" />
            <div className="relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-xl shadow-soft ring-1 ring-black/5 transition duration-200 hover:scale-[1.04]">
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
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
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
          <EmptyState
            title={display("Fond je još prazan", script)}
            description={
              staff
                ? display("Dodajte prve naslove i primerke kako bi učenici mogli da pretražuju i rezervišu knjige.", script)
                : display("Bibliotekar još nije uneo naslove. Katalog će biti dostupan čim fond bude popunjen.", script)
            }
            actionHref={staff ? "/bibliotekar/knjige" : "/katalog"}
            actionLabel={staff ? display("Dodaj knjigu", script) : display("Otvorite katalog", script)}
            variant={staff ? "primary" : "outline"}
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {latest.map((book, index) => (
              <BookCard
                key={book.id}
                book={book}
                script={script}
                availableCount={available.get(book.id) ?? 0}
                canReserve={Boolean(user)}
                priority={index < 4}
              />
            ))}
          </div>
        )}
      </section>

      {popular.length > 0 && (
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
          <ol className="card divide-y divide-navy-100 overflow-hidden dark:divide-navy-800">
            {popular.map((book, i) => (
              <li key={book.id} className="group flex items-center gap-3 px-4 py-3 transition duration-150 hover:bg-brand-50/55 dark:hover:bg-navy-800/45">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-100 font-display text-xs font-bold tabular-nums text-navy-500 transition group-hover:bg-brand-700 group-hover:text-white dark:bg-navy-800 dark:text-navy-400">
                  {i + 1}
                </span>
                <Link
                  href={`/katalog/${book.id}`}
                  className="min-w-0 flex-1 truncate font-medium text-navy-800 transition group-hover:text-brand-700 dark:text-navy-100 dark:group-hover:text-brand-300"
                >
                  {display(book.title, script)}
                </Link>
                <span className="shrink-0 rounded-full bg-navy-100 px-2 py-0.5 text-xs tabular-nums text-navy-500 dark:bg-navy-800 dark:text-navy-400">
                  {book.times}× {display("pozajmica", script)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

