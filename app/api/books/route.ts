/**
 * GET /api/books – pretraga kataloga sa filterima i server paginacijom.
 * POST /api/books – unos nove knjige (bibliotekar/admin).
 */
import { and, asc, desc, eq, ilike, or, sql, count, isNull, inArray, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, requiredReadings } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { catalogQuerySchema, bookSchema } from "@/lib/validation";
import { searchKey } from "@/lib/translit";
import { auditLogs } from "@/db/schema";
import { hashIp } from "@/lib/crypto";
import { safeExternalUrl, stripHtml } from "@/lib/sanitize";
import { z } from "zod";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const limited = rateLimitResponse(rateLimit(`books:get:global`, 120, 60_000));
  if (limited) return limited;

  const url = new URL(req.url);
  const parsed = catalogQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return Response.json({ error: "Neispravni filteri pretrage." }, { status: 400 });
  const q = parsed.data;

  const conditions: SQL<unknown>[] = [];
  if (q.q) {
    const key = searchKey(q.q);
    // Trigram sličnost omogućava greške u kucanju (proširenje pg_trgm).
    conditions.push(
      or(
        ilike(books.searchText, `%${key}%`),
        sql`similarity(coalesce(${books.searchText}, ''), ${key}) > 0.28`,
      )!,
    );
  }
  if (q.category) conditions.push(eq(books.category, q.category));
  if (q.language) conditions.push(eq(books.language, q.language));
  if (q.yearFrom) conditions.push(sql`${books.publishYear} >= ${q.yearFrom}`);
  if (q.yearTo) conditions.push(sql`${books.publishYear} <= ${q.yearTo}`);
  if (q.author) conditions.push(ilike(books.authors, `%${q.author}%`));
  conditions.push(isNull(books.discardedAt));

  const where = conditions.length ? and(...conditions) : undefined;

  const [{ value: total }] = await db
    .select({ value: count() })
    .from(books)
    .where(where);

  const orderBy =
    q.sort === "title"
      ? asc(books.title)
      : q.sort === "year"
        ? desc(books.publishYear)
        : desc(books.createdAt);

  let rows = await db
    .select()
    .from(books)
    .where(where)
    .orderBy(orderBy)
    .limit(q.limit)
    .offset((q.page - 1) * q.limit);

  if (q.available === "true") {
    // Samo naslovi koji imaju bar jedan slobodan primerak.
    const ids = rows.map((b) => b.id);
    if (ids.length) {
      const availableIds = await db
        .selectDistinct({ bookId: bookCopies.bookId })
        .from(bookCopies)
        .where(and(eq(bookCopies.status, "available"), inArray(bookCopies.bookId, ids)));
      const set = new Set(availableIds.map((r) => r.bookId));
      rows = rows.filter((b) => set.has(b.id));
    }
  }

  if (q.reading === "true") {
    const ids = rows.map((b) => b.id);
    if (ids.length) {
      const readingIds = await db
        .selectDistinct({ bookId: requiredReadings.bookId })
        .from(requiredReadings)
        .where(inArray(requiredReadings.bookId, ids));
      const set = new Set(readingIds.map((r) => r.bookId));
      rows = rows.filter((b) => set.has(b.id));
    }
  }

  return Response.json({
    items: rows,
    total,
    page: q.page,
    limit: q.limit,
    pages: Math.ceil(total / q.limit),
  });
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (user.role !== "librarian" && user.role !== "admin") {
      return Response.json({ error: "Nemaš ovlašćenje za unos knjiga." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = bookSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke o knjizi." }, { status: 400 });
    }
    const copiesParsed = z.coerce.number().int().min(1).max(50).default(1).safeParse(body.copies);
    const copiesCount = copiesParsed.success ? copiesParsed.data : 1;
    const d = parsed.data;
    const [book] = await db
      .insert(books)
      .values({
        title: d.title,
        subtitle: d.subtitle ?? null,
        searchText: searchKey(`${d.title} ${d.authors.join(" ")}`),
        authors: JSON.stringify(d.authors),
        publisher: d.publisher ?? null,
        publishYear: d.publishYear ?? null,
        isbn: d.isbn || null,
        udk: d.udk ?? null,
        category: d.category ?? null,
        language: d.language,
        pages: d.pages ?? null,
        description: d.description ? stripHtml(d.description) : null,
        coverUrl: safeExternalUrl(d.coverUrl),
        tags: JSON.stringify(d.tags ?? []),
      })
      .returning();

    // Automatsko kreiranje primeraka sa jedinstvenim inventarnim brojem i barkodom.
    const prefix = book.id.slice(0, 8).toUpperCase();
    await db.insert(bookCopies).values(
      Array.from({ length: copiesCount }, (_, i) => ({
        bookId: book.id,
        inventoryNumber: `INV-${prefix}-${i + 1}`,
        barcode: `BAR-${prefix}-${i + 1}`,
      })),
    );

    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "book.created",
      entityType: "book",
      entityId: book.id,
      newValue: book as never,
      ipHash: hashIp(xf),
    });

    return Response.json(book, { status: 201 });
  } catch (error) {
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
