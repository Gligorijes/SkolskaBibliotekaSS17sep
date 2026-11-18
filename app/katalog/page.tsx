import Link from "next/link";
import { cookies } from "next/headers";
import { and, asc, count, desc, eq, exists, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, requiredReadings } from "@/db/schema";
import { searchKey, display, type Script } from "@/lib/translit";
import { t } from "@/lib/i18n";
import { SearchBar } from "@/components/search-bar";
import { BookCard } from "@/components/book-card";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function CatalogPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const q = one(sp.q);
  const category = one(sp.category);
  const author = one(sp.author);
  const language = one(sp.language);
  const available = one(sp.available);
  const reading = one(sp.reading);
  const sort = one(sp.sort) || "recent";
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const limit = 20;

  const conditions: SQL<unknown>[] = [isNull(books.discardedAt)];
  if (q) {
    const key = searchKey(q);
    conditions.push(
      or(ilike(books.searchText, `%${key}%`), sql`similarity(coalesce(${books.searchText}, ''), ${key}) > 0.28`)!,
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

  const avail = await (async () => {
    if (!rows.length) return new Map<string, number>();
    const res = await db
      .select({ bookId: bookCopies.bookId, n: count() })
      .from(bookCopies)
      .where(and(inArray(bookCopies.bookId, rows.map((b) => b.id)), eq(bookCopies.status, "available")))
      .groupBy(bookCopies.bookId);
    return new Map(res.map((r) => [r.bookId, r.n]));
  })();

  const categories = await db
    .selectDistinct({ category: books.category })
    .from(books)
    .where(isNull(books.discardedAt))
    .orderBy(books.category);

  const pages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("catalog", script)}</h1>
      <SearchBar script={script} defaultValue={q} preserve={{ category, available, reading, sort, author, language }} />

      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" aria-label={display("Filteri", script)}>
        {q && <input type="hidden" name="q" value={q} />}
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Kategorija", script)}</span>
          <select name="category" className="input" defaultValue={category}>
            <option value="">{display("Sve kategorije", script)}</option>
            {categories.map((c) => c.category && (
              <option key={c.category} value={c.category}>{display(c.category, script)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Autor", script)}</span>
          <input name="author" className="input" defaultValue={author} placeholder={display("Ime autora", script)} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Jezik", script)}</span>
          <select name="language" className="input" defaultValue={language}>
            <option value="">{display("Svi jezici", script)}</option>
            <option value="srpski">Srpski</option>
            <option value="engleski">Engleski</option>
            <option value="nemački">Nemački</option>
            <option value="francuski">Francuski</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Dostupnost", script)}</span>
          <select name="available" className="input" defaultValue={available}>
            <option value="">{display("Sve", script)}</option>
            <option value="true">{display("Samo dostupne", script)}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Lektira", script)}</span>
          <select name="reading" className="input" defaultValue={reading}>
            <option value="">{display("Sve", script)}</option>
            <option value="true">{display("Samo lektira", script)}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">{display("Sortiranje", script)}</span>
          <select name="sort" className="input" defaultValue={sort}>
            <option value="recent">{display("Najnovije", script)}</option>
            <option value="title">{display("Naslov A-Ž", script)}</option>
            <option value="year">{display("Godina izdanja", script)}</option>
          </select>
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-6">
          <button type="submit" className="btn flex-1 bg-school-700 text-white">
            {display("Primeni filtere", script)}
          </button>
          {(q || category || author || language || available || reading || one(sp.sort)) && (
            <Link href="/katalog" className="btn border px-4" aria-label={display("Obriši sve filtere", script)}>
              {display("Obriši filtere", script)}
            </Link>
          )}
        </div>
      </form>

      <div aria-live="polite" aria-atomic="true">
        <p className="text-sm text-slate-500">
          {display("Pronađeno", script)}: {total}
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="card p-8 text-center text-slate-500">{t("noResults", script)}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((book) => (
            <BookCard key={book.id} book={book} script={script} availableCount={avail.get(book.id) ?? 0} />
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
        const pageClass = "flex h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm";
        return (
          <nav className="flex flex-wrap items-center justify-center gap-2" aria-label={display("Paginacija", script)}>
            {page > 1 && <Link href={pageHref(page - 1)} className={`${pageClass} border hover:bg-slate-100 dark:hover:bg-slate-800`}>← {display("Prethodna", script)}</Link>}
            {from > 1 && <Link href={pageHref(1)} className={`${pageClass} border`}>1</Link>}
            {from > 2 && <span aria-hidden className="px-1">…</span>}
            {nums.map((p) => (
              <Link key={p} href={pageHref(p)}
                className={`${pageClass} ${p === page ? "bg-school-700 text-white" : "border hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                aria-current={p === page ? "page" : undefined}>
                {p}
              </Link>
            ))}
            {from + windowSize - 1 < pages - 1 && <span aria-hidden className="px-1">…</span>}
            {from + windowSize - 1 < pages && <Link href={pageHref(pages)} className={`${pageClass} border`}>{pages}</Link>}
            {page < pages && <Link href={pageHref(page + 1)} className={`${pageClass} border hover:bg-slate-100 dark:hover:bg-slate-800`}>{display("Sledeća", script)} →</Link>}
          </nav>
        );
      })()}
    </div>
  );
}
