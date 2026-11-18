/** POST /api/books/[id]/copies – dodavanje fizičkog primerka. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { z } from "zod";
import { hashIp } from "@/lib/crypto";

const schema = z.object({
  inventoryNumber: z.string().min(1).max(64),
  barcode: z.string().min(1).max(64),
  note: z.string().max(1000).optional().nullable(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    if (user.role !== "librarian" && user.role !== "admin") {
      return Response.json({ error: "Nemaš ovlašćenje za izmenu fonda." }, { status: 403 });
    }
    const { id } = await params;
    const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
    if (!book) return Response.json({ error: "Knjiga nije pronađena." }, { status: 404 });

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Proveri inventarni broj i barkod." }, { status: 400 });

    const [copy] = await db
      .insert(bookCopies)
      .values({ bookId: id, ...parsed.data })
      .returning();
    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "copy.created",
      entityType: "copy",
      entityId: copy.id,
      newValue: copy as never,
      ipHash: hashIp(xf),
    });
    return Response.json(copy, { status: 201 });
  } catch (error) {
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
