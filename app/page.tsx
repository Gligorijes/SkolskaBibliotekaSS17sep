import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, Library } from "lucide-react";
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
      <section className="relative overflow-hidden rounded-4xl bg-navy-950 px-6 py-10 text-white shadow-lift sm:px-10 sm:py-14">
        <div aria-hidden className="animate-float pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" />
        <div aria-hidden className="animate-float-slow pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-gold-300/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-20%,rgba(255,255,255,0.08),transparent)]" />

        <div className="stagger relative max-w-3xl">
          <p className="eyebrow text-gold-300">{display("Školska biblioteka", script)}</p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-[1.08] tracking-tight sm:text-5xl">
            {display("Dobrodošli u", script)}{" "}
            <span className="text-shimmer bg-gradient-to-r from-gold-200 via-gold-300 to-brand-300 bg-clip-text text-transparent">
              {display("školsku biblioteku", script)}
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-navy-200 sm:text-base">
            {display("Pretražujte katalog, rezervišite knjige i pratite svoje pozajmice — sve na jednom mestu.", script)}
          </p>

          <div className="mt-7 max-w-2xl">
            <SearchBar script={script} />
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
        </div>
      </section>

      <section aria-label={display("Brzi pristup", script)} className="stagger grid gap-3 sm:grid-cols-3">
        {[
          {
            href: "/katalog",
            icon: Library,
            title: display("Katalog", script),
            text: display("Pretraži sve knjige u fondu", script),
          },
          {
            href: "/moje-pozajmice",
            icon: BookOpen,
            title: display("Moje pozajmice", script),
            text: display("Rokovi, produženja i vraćanje", script),
          },
          {
            href: "/rezervacije",
            icon: CalendarClock,
            title: display("Rezervacije", script),
            text: display("Rezerviši naslov unapred", script),
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="card card-hover group flex items-center gap-3.5 p-4 focus-visible:outline-none"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 transition group-hover:bg-brand-500 group-hover:text-white dark:bg-brand-500/10 dark:text-brand-300 dark:ring-brand-500/20">
                <Icon size={20} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-sm font-bold text-navy-900 dark:text-navy-50">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-navy-500 dark:text-navy-400">{item.text}</span>
              </span>
              <ArrowRight
                size={16}
                aria-hidden
                className="shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500"
              />
            </Link>
          );
        })}
      </section>


      {user && activeLoans.length > 0 && (
        <section aria-labelledby="aktivne" className="reveal">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{display("Vaše čitanje", script)}</p>
              <h2 id="aktivne" className="section-title mt-1">{t("activeLoans", script)}</h2>
            </div>
            <Link href="/moje-pozajmice" className="link-brand inline-flex items-center gap-1 text-sm">
              {t("viewAll", script)} <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeLoans.map((loan) => {
              const days = daysUntil(loan.dueAt);
              return (
                <div key={loan.id} className="card card-hover flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-navy-900 dark:text-navy-50">
                      {display(loan.title, script)}
                    </p>
                    <p className="mt-0.5 text-xs text-navy-500 dark:text-navy-400">
                      {display("Rok", script)}: {formatDate(loan.dueAt)}
                    </p>
                  </div>
                  <span className={`badge shrink-0 ${
                    days < 0
                      ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                      : "badge-ok"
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
        <section aria-labelledby="lektira" className="reveal">
          <div className="mb-4">
            <p className="eyebrow">{display("Za tvoj razred", script)}</p>
            <h2 id="lektira" className="section-title mt-1">{t("requiredReading", script)}</h2>
          </div>
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reading.map((r) => (
              <BookCard key={r.book.id} book={r.book} script={script} availableCount={available.get(r.book.id) ?? 0} />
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
          <Link href="/katalog" className="link-brand inline-flex items-center gap-1 text-sm">
            {display("Ceo katalog", script)} <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
        {latest.length === 0 ? (
          <p className="card p-6 text-center text-navy-500">{t("empty", script)}</p>
        ) : (
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((book) => (
              <BookCard key={book.id} book={book} script={script} availableCount={available.get(book.id) ?? 0} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="najcitane" className="reveal">
        <div className="mb-4">
          <p className="eyebrow">{display("Najtraženije", script)}</p>
          <h2 id="najcitane" className="section-title mt-1">{t("mostRead", script)}</h2>
        </div>
        {popular.length === 0 ? (
          <p className="card p-6 text-center text-navy-500">{t("empty", script)}</p>
        ) : (
          <ol className="card stagger divide-y divide-navy-100 overflow-hidden dark:divide-navy-800">
            {popular.map((book, i) => (
              <li key={book.id} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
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
