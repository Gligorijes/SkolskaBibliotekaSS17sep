/** GET/PATCH/DELETE /api/books/[id] – detalji, izmena, otpis (soft delete). */
import { eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { books, bookCopies, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { bookSchema } from "@/lib/validation";
import { searchKey } from "@/lib/translit";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { safeExternalUrl, stripHtml } from "@/lib/sanitize";
import { persistCover } from "@/lib/cover-cache";
import { auditJson } from "@/lib/audit";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  if (!book) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });
  // Javni detalj ne izlaže inventarne brojeve, barkodove i interne napomene.
  const copies = await db
    .select({ id: bookCopies.id, status: bookCopies.status })
    .from(bookCopies)
    .where(eq(bookCopies.bookId, id));
  return Response.json({ ...book, copies });
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const user = await requireAuth();
    if (user.role !== "librarian" && user.role !== "admin") {
      return Response.json({ error: "Nemaš ovlašćenje za izmenu kataloga." }, { status: 403 });
    }
    const { id } = await params;
    const [existing] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    if (!existing) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
    const parsed = bookSchema.partial().safeParse(body);
    if (!parsed.success) return Response.json({ error: "Neispravni podaci." }, { status: 400 });
    const d = parsed.data;

    // Ako se šalje nova spoljna korica, skini je lokalno (isti bookId); neuspeh
    // briše koricu (null) umesto da ostavi eksterni URL u bazi.
    const coverUrl =
      d.coverUrl === undefined
        ? existing.coverUrl
        : await persistCover(id, safeExternalUrl(d.coverUrl));

    const [updated] = await db
      .update(books)
      .set({
        title: d.title ?? existing.title,
        subtitle: d.subtitle === undefined ? existing.subtitle : d.subtitle,
        authors: d.authors ? JSON.stringify(d.authors) : existing.authors,
        publisher: d.publisher === undefined ? existing.publisher : d.publisher,
        publishYear: d.publishYear === undefined ? existing.publishYear : d.publishYear,
        isbn: d.isbn === undefined ? existing.isbn : d.isbn || null,
        udk: d.udk === undefined ? existing.udk : d.udk,
        category: d.category === undefined ? existing.category : d.category,
        language: d.language ?? existing.language,
        pages: d.pages === undefined ? existing.pages : d.pages,
        description: d.description === undefined
          ? existing.description
          : d.description ? stripHtml(d.description) : null,
        coverUrl,
        tags: d.tags ? JSON.stringify(d.tags) : existing.tags,
        searchText: searchKey(`${d.title ?? existing.title} ${d.authors?.join(" ") ?? existing.authors}`),
        updatedAt: new Date(),
      })
      .where(eq(books.id, id))
      .returning();

    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "book.updated",
      entityType: "book",
      entityId: id,
      oldValue: auditJson(existing),
      newValue: auditJson(updated),
      ipHash: hashIp(xf),
    });
    return Response.json(updated);
  } catch (error) {
    return apiError(error);
  }
}

/** Otpis knjige – čuva se istorija, fizički se ne briše. */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const user = await requireAuth();
    if (user.role !== "librarian" && user.role !== "admin") {
      return Response.json({ error: "Nemaš ovlašćenje za otpis knjiga." }, { status: 403 });
    }
    const { id } = await params;
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "Otpisana";
    const [updated] = await db
      .update(books)
      .set({ discardedAt: new Date(), discardReason: reason, updatedAt: new Date() })
      .where(eq(books.id, id))
      .returning();
    if (!updated) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });

    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "book.discarded",
      entityType: "book",
      entityId: id,
      newValue: auditJson({ reason }),
      ipHash: hashIp(xf),
    });
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
