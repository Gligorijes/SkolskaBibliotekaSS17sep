/**
 * GET /api/books – pretraga kataloga sa filterima i server paginacijom.
 * POST /api/books – unos nove knjige (bibliotekar/admin).
 */
import { and, asc, desc, eq, exists, ilike, notExists, or, sql, count, isNull, type SQL } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { books, bookCopies, requiredReadings } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { catalogQuerySchema, bookSchema } from "@/lib/validation";
import { searchKey } from "@/lib/translit";
import { auditLogs } from "@/db/schema";
import { hashIp } from "@/lib/crypto";
import { clientIp, untrustedClientKey } from "@/lib/client-ip";
import { safeExternalUrl, stripHtml } from "@/lib/sanitize";
import { persistCover } from "@/lib/cover-cache";
import { auditJson } from "@/lib/audit";
import { z } from "zod";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(req: Request) {
  // Javni katalog - viši limit, bolji fingerprint za nepoverljive klijente
  const xf = clientIp(req);
  const fp = hashIp(xf) ?? untrustedClientKey(req, "books:get", 60_000);
  const limited = rateLimitResponse(rateLimit(`books:get:${fp}`, 300, 60_000));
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
        // GIN nad to_tsvector('simple', search_text) + trigram za greške u kucanju.
        sql`to_tsvector('simple', coalesce(${books.searchText}, '')) @@ websearch_to_tsquery('simple', ${key})`,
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

  // Filteri se primenjuju pre count() i limit/offset, da broj stranica i
  // broj rezultata budu tačni (ranije su se računali nakon paginacije).
  const hasFreeCopy = exists(
    db
      .select({ id: bookCopies.id })
      .from(bookCopies)
      .where(and(eq(bookCopies.bookId, books.id), eq(bookCopies.status, "available"))),
  );
  if (q.available === "true") conditions.push(hasFreeCopy);
  if (q.available === "false") conditions.push(notExists(
    db
      .select({ id: bookCopies.id })
      .from(bookCopies)
      .where(and(eq(bookCopies.bookId, books.id), eq(bookCopies.status, "available"))),
  ));

  const isReading = exists(
    db
      .select({ id: requiredReadings.id })
      .from(requiredReadings)
      .where(eq(requiredReadings.bookId, books.id)),
  );
  if (q.reading === "true") conditions.push(isReading);
  if (q.reading === "false") conditions.push(notExists(
    db
      .select({ id: requiredReadings.id })
      .from(requiredReadings)
      .where(eq(requiredReadings.bookId, books.id)),
  ));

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

  const rows = await db
    .select()
    .from(books)
    .where(where)
    .orderBy(orderBy)
    .limit(q.limit)
    .offset((q.page - 1) * q.limit);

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
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
    const parsed = bookSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Proveri unete podatke o knjizi." }, { status: 400 });
    }
    const copiesParsed = z.coerce.number().int().min(1).max(50).default(1).safeParse(body.copies);
    const copiesCount = copiesParsed.success ? copiesParsed.data : 1;
    const d = parsed.data;
    // Korica se jednom skida lokalno (nema curenja IP učenika ka spoljnim domenima);
    // ako ne uspe, ostaje null i prikazuje se generisana korica.
    const bookId = crypto.randomUUID();
    const externalCover = safeExternalUrl(d.coverUrl);
    const coverUrl = externalCover ? await persistCover(bookId, externalCover) : null;
    const [book] = await db
      .insert(books)
      .values({
        id: bookId,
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
        coverUrl,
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

    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "book.created",
      entityType: "book",
      entityId: book.id,
      newValue: auditJson(book),
      ipHash: hashIp(xf),
    });

    return Response.json(book, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
