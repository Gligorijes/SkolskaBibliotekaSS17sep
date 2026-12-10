import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { cookies } from "next/headers";
import { and, asc, count, desc, eq, exists, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, requiredReadings } from "@/db/schema";
import { searchKey, display, type Script, resolveScript } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { SearchBar } from "@/components/search-bar";
import { BookCard } from "@/components/book-card";
import { CatalogToolbar } from "@/components/catalog-toolbar";
import { EmptyState } from "@/components/empty-state";
import { getCurrentUser } from "@/lib/auth";

export const metadata = pageMetadata("Katalog");

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();
  const q = one(sp.q);
  const category = one(sp.category);
  const author = one(sp.author);
  const language = one(sp.language);
  const available = one(sp.available);
  const reading = one(sp.reading);
  const sort = one(sp.sort) || "recent";
  const view = one(sp.view) === "list" ? "list" : "grid";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const limit = 20;

  const conditions: SQL<unknown>[] = [isNull(books.discardedAt)];
  if (q) {
    const key = searchKey(q);
    conditions.push(
      or(
        sql`to_tsvector('simple', coalesce(${books.searchText}, '')) @@ websearch_to_tsquery('simple', ${key})`,
        ilike(books.searchText, `%${key}%`),
        sql`similarity(coalesce(${books.searchText}, ''), ${key}) > 0.28`,
      )!,
    );
  }
  if (category) conditions.push(eq(books.category, category));
  if (author) conditions.push(ilike(books.authors, `%${author}%`));
  if (language) conditions.push(eq(books.language, language));
  // Filtriramo u SQL-u PRE count()/LIMIT da broj rezultata i paginacija budu tačni.
  if (available === "true") {
    conditions.push(exists(db.select({ one: sql`1` }).from(bookCopies).where(
      and(eq(bookCopies.bookId, books.id), eq(bookCopies.status, "available")),
    )));
  }
  if (reading === "true") {
    conditions.push(exists(db.select({ one: sql`1` }).from(requiredReadings).where(
      eq(requiredReadings.bookId, books.id),
    )));
  }
  const where = and(...conditions);

  const [{ value: total }] = await db.select({ value: count() }).from(books).where(where);
  const order = sort === "title" ? asc(books.title) : sort === "year" ? desc(books.publishYear) : desc(books.createdAt);
  const rows = await db.select().from(books).where(where).orderBy(order).limit(limit).offset((page - 1) * limit);
  const hasFilters = Boolean(q || category || author || language || available || reading);
  const fondIsEmpty =
    rows.length === 0 &&
    !hasFilters &&
    (await db.select({ value: count() }).from(books).where(isNull(books.discardedAt)))[0].value === 0;
  const staff = user?.role === "librarian" || user?.role === "admin";

  const ids = rows.map((b) => b.id);
  const counts = ids.length
    ? await db
        .select({ bookId: bookCopies.bookId, status: bookCopies.status, n: count() })
        .from(bookCopies)
        .where(inArray(bookCopies.bookId, ids))
        .groupBy(bookCopies.bookId, bookCopies.status)
    : [];

  const avail = new Map<string, number>();
  const totals = new Map<string, number>();
  for (const row of counts) {
    totals.set(row.bookId, (totals.get(row.bookId) ?? 0) + Number(row.n));
    if (row.status === "available") avail.set(row.bookId, Number(row.n));
  }

  const categories = await db
    .selectDistinct({ category: books.category })
    .from(books)
    .where(isNull(books.discardedAt))
    .orderBy(books.category);

  const pages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div >
        <p className="eyebrow">{display("Fond biblioteke", script)}</p>
        <h1 className="page-title mt-1">{t("catalog", script)}</h1>
        <p className="mt-2 max-w-2xl text-sm text-navy-500 dark:text-navy-400">
          {display("Pretražite po naslovu, autoru ili ISBN-u i filtrirajte po dostupnosti.", script)}
        </p>
      </div>

      <SearchBar
        script={script}
        defaultValue={q}
        preserve={{
          category,
          available,
          reading,
          sort: sort === "recent" ? "" : sort,
          author,
          language,
          view: view === "grid" ? "" : view,
        }}
      />

      <CatalogToolbar
        script={script}
        params={{ q, category, author, language, available, reading, sort, view }}
        categories={categories.map((c) => c.category).filter((c): c is string => Boolean(c))}
        total={total}
      />

      {rows.length === 0 ? (
        fondIsEmpty ? (
          <EmptyState
            title={display("Fond je još prazan", script)}
            description={
              staff
                ? display("Dodajte prve naslove i primerke kako bi učenici mogli da pretražuju i rezervišu knjige.", script)
                : display("Bibliotekar još nije uneo naslove. Katalog će biti dostupan čim fond bude popunjen.", script)
            }
            actionHref={staff ? "/bibliotekar/knjige" : undefined}
            actionLabel={staff ? display("Dodaj knjigu", script) : undefined}
            variant={staff ? "primary" : "outline"}
          />
        ) : (
          <EmptyState
            title={t("noResults", script)}
            description={display("Probaj kraći upit, drugu kategoriju ili obriši filtere.", script)}
            actionHref="/katalog"
            actionLabel={display("Obriši sve filtere", script)}
            variant="outline"
          />
        )
      ) : view === "list" ? (
        <div className="grid gap-3">
          {rows.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              script={script}
              variant="list"
              availableCount={avail.get(book.id) ?? 0}
              totalCount={totals.get(book.id) ?? 0}
              canReserve={Boolean(user)}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((book, index) => (
            <BookCard
              key={book.id}
              book={book}
              script={script}
              availableCount={avail.get(book.id) ?? 0}
              totalCount={totals.get(book.id) ?? 0}
              canReserve={Boolean(user)}
              priority={index < 4}
            />
          ))}
        </div>
      )}

      {pages > 1 && (() => {
        const pageHref = (p: number) => {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(sp)) {
            if (typeof value === "string" && key !== "page") params.set(key, value);
          }
          params.set("page", String(p));
          return `/katalog?${params}`;
        };
        const windowSize = Math.min(pages, 7);
        const from = Math.max(1, Math.min(page - Math.floor(windowSize / 2), pages - windowSize + 1));
        const nums = Array.from({ length: windowSize }, (_, i) => from + i);
        const pageClass =
          "flex h-11 min-w-11 items-center justify-center rounded-lg border border-navy-200 px-3 text-sm font-medium text-navy-700 transition hover:border-brand-300 hover:bg-brand-50 dark:border-navy-700 dark:text-navy-200 dark:hover:bg-navy-800";
        const activeClass = "border-transparent bg-brand-600 text-white shadow-soft hover:bg-brand-700 hover:text-white";
        return (
          <nav className="flex flex-wrap items-center justify-center gap-2 pt-2" aria-label={display("Paginacija", script)}>
            {page > 1 && (
              <Link href={pageHref(page - 1)} className={pageClass} aria-label={display("Prethodna stranica", script)}>
                ← {display("Prethodna", script)}
              </Link>
            )}
            {from > 1 && <Link href={pageHref(1)} className={pageClass}>1</Link>}
            {from > 2 && <span aria-hidden className="px-1 text-navy-400">…</span>}
            {nums.map((p) => (
              <Link key={p} href={pageHref(p)}
                className={`${pageClass} ${p === page ? activeClass : ""}`}
                aria-current={p === page ? "page" : undefined}>
                {p}
              </Link>
            ))}
            {from + windowSize - 1 < pages - 1 && <span aria-hidden className="px-1 text-navy-400">…</span>}
            {from + windowSize - 1 < pages && <Link href={pageHref(pages)} className={pageClass}>{pages}</Link>}
            {page < pages && (
              <Link href={pageHref(page + 1)} className={pageClass} aria-label={display("Sledeća stranica", script)}>
                {display("Sledeća", script)} →
              </Link>
            )}
          </nav>
        );
      })()}
    </div>
  );
}

