import Link from "next/link";
import { cookies } from "next/headers";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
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
  if (one(sp.author)) conditions.push(ilike(books.authors, `%${one(sp.author)}%`));
  if (one(sp.language)) conditions.push(eq(books.language, one(sp.language)));
  const where = and(...conditions);

  const [{ value: total }] = await db.select({ value: count() }).from(books).where(where);
  const order = sort === "title" ? asc(books.title) : sort === "year" ? desc(books.publishYear) : desc(books.createdAt);
  let rows = await db.select().from(books).where(where).orderBy(order).limit(limit).offset((page - 1) * limit);

  if (available === "true" && rows.length) {
    const ids = rows.map((b) => b.id);
    const ok = await db
      .selectDistinct({ bookId: bookCopies.bookId })
      .from(bookCopies)
      .where(and(eq(bookCopies.status, "available"), inArray(bookCopies.bookId, ids)));
    const set = new Set(ok.map((r) => r.bookId));
    rows = rows.filter((b) => set.has(b.id));
  }
  if (reading === "true" && rows.length) {
    const ids = rows.map((b) => b.id);
    const ok = await db
      .selectDistinct({ bookId: requiredReadings.bookId })
      .from(requiredReadings)
      .where(inArray(requiredReadings.bookId, ids));
    const set = new Set(ok.map((r) => r.bookId));
    rows = rows.filter((b) => set.has(b.id));
  }

  const avail = await (async () => {
    if (!rows.length) return new Map<string, boolean>();
    const res = await db
      .select({ bookId: bookCopies.bookId, n: count() })
      .from(bookCopies)
      .where(and(inArray(bookCopies.bookId, rows.map((b) => b.id)), eq(bookCopies.status, "available")))
      .groupBy(bookCopies.bookId);
    return new Map(res.map((r) => [r.bookId, r.n > 0]));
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
      <SearchBar script={script} defaultValue={q} />

      <form method="get" className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={display("Filteri", script)}>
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
        <button type="submit" className="btn bg-school-700 text-white sm:col-span-2 lg:col-span-4">
          {display("Primeni filtere", script)}
        </button>
      </form>

      <p className="text-sm text-slate-500" aria-live="polite">
        {display("Pronađeno", script)}: {total}
      </p>

      {rows.length === 0 ? (
        <p className="card p-8 text-center text-slate-500">{t("noResults", script)}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((book) => (
            <BookCard key={book.id} book={book} script={script} available={avail.get(book.id)} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex flex-wrap justify-center gap-2" aria-label={display("Paginacija", script)}>
          {Array.from({ length: Math.min(pages, 10) }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={`/katalog?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}${category ? `&category=${encodeURIComponent(category)}` : ""}${available ? `&available=${available}` : ""}${reading ? `&reading=${reading}` : ""}${sort ? `&sort=${sort}` : ""}`}
              className={`flex h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm ${
                p === page ? "bg-school-700 text-white" : "border hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              aria-current={p === page ? "page" : undefined}
            >
              {p}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
