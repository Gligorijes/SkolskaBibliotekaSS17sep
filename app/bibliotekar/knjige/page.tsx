import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { cookies } from "next/headers";
import { count, desc, ilike, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { bookCopies, books } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { display, searchKey, type Script } from "@/lib/translit";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { BookForm } from "@/components/book-form";
import { BookManager, type ManagedBook, type ManagedCopy } from "@/components/book-manager";
import { FondPurge } from "@/components/fond-purge";

export const metadata = pageMetadata("Knjige");

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function parseAuthors(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === "string");
    }
  } catch {
    // Stari zapisi mogu imati običan tekst umesto JSON-a.
  }
  return raw ? [raw] : [];
}

export default async function KnjigePage({ searchParams }: { searchParams: SearchParams }) {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const user = await getCurrentUser();
  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return (
      <section className="card p-6">
        <h1 className="text-xl font-bold">{display("Pristup je dozvoljen samo bibliotekaru i administratoru.", script)}</h1>
        <p className="section-intro">
          {display("Vratite se na", script)}{" "}
          <Link href="/" className="link-brand">{display("početnu stranicu", script)}</Link>
          {" "}{display("ili se", script)}{" "}
          <Link href="/prijava" className="link-brand">{display("prijavite drugim nalogom", script)}</Link>.
        </p>
      </section>
    );
  }

  const sp = await searchParams;
  const q = one(sp.q);
  const key = searchKey(q);
  const where = q
    ? or(ilike(books.searchText, `%${key}%`), ilike(books.title, `%${q}%`))
    : undefined;

  const rows = await db
    .select()
    .from(books)
    .where(where)
    // Novo uneti naslov mora biti odmah vidljiv, i kada fond ima više stranica.
    .orderBy(desc(books.createdAt))
    .limit(200);
  const ids = rows.map((b) => b.id);
  const copyRows = ids.length
    ? await db.select().from(bookCopies).where(inArray(bookCopies.bookId, ids))
    : [];
  const copiesByBook = new Map<string, ManagedCopy[]>();
  for (const c of copyRows) {
    const list = copiesByBook.get(c.bookId) ?? [];
    list.push({ id: c.id, inventoryNumber: c.inventoryNumber, barcode: c.barcode, status: c.status });
    copiesByBook.set(c.bookId, list);
  }

  const items: ManagedBook[] = rows.map((b) => ({
    form: {
      id: b.id,
      title: b.title,
      subtitle: b.subtitle ?? "",
      authors: parseAuthors(b.authors),
      publisher: b.publisher ?? "",
      publishYear: b.publishYear,
      isbn: b.isbn ?? "",
      udk: b.udk ?? "",
      category: b.category ?? "",
      language: b.language ?? "srpski",
      pages: b.pages,
      description: b.description ?? "",
      coverUrl: b.coverUrl ?? "",
    },
    discarded: b.discardedAt !== null,
    copies: copiesByBook.get(b.id) ?? [],
  }));

  const [{ value: totalBooks }] = await db.select({ value: count() }).from(books);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{display("Upravljanje fondom", script)}</p>
          <h1 className="page-title mt-1">{display("Knjige", script)}</h1>
        </div>
        <Link href="/bibliotekar" className="link-brand inline-flex items-center gap-1 text-sm">
          ← {display("Nazad na panel", script)}
        </Link>
      </div>
      <p className="section-intro">
        {display("Ručno dodajte knjigu koju biblioteka poseduje, izmenite podatke, dodajte primerke ili promenite njihov status. Podaci se mogu automatski popuniti po ISBN-u.", script)}
      </p>

      <BookForm script={script} />

      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">{display("Knjige u fondu", script)}</h2>
          <form action="/bibliotekar/knjige" method="get" className="flex flex-wrap items-end gap-2">
            <div>
              <Label htmlFor="fond-q">{display("Pretraga fonda", script)}</Label>
              <Input id="fond-q" name="q" defaultValue={q} maxLength={200} placeholder={display("Naslov ili autor", script)} />
            </div>
            <Button type="submit" variant="outline">{display("Traži", script)}</Button>
            {q && (
              <Link href="/bibliotekar/knjige" className="link-brand pb-2 text-sm">
                {display("Obriši", script)}
              </Link>
            )}
          </form>
        </div>
        <BookManager items={items} script={script} />
      </section>

      {/* Pražnjenje celog fonda je isključivo administratorska radnja. */}
      {user.role === "admin" && <FondPurge script={script} bookCount={totalBooks} />}
    </div>
  );
}


