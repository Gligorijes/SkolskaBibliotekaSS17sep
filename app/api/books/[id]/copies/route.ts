/** POST /api/books/[id]/copies – dodavanje fizičkog primerka. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { books, bookCopies, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { z } from "zod";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { readJsonBody } from "@/lib/http";
import { auditJson } from "@/lib/audit";
import { notifyNextReservation } from "@/services/loans";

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

    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = schema.safeParse(body.data);
    if (!parsed.success) return Response.json({ error: "Proveri inventarni broj i barkod." }, { status: 400 });

    const [copy] = await db
      .insert(bookCopies)
      .values({ bookId: id, ...parsed.data })
      .returning();
    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "copy.created",
      entityType: "copy",
      entityId: copy.id,
      newValue: auditJson(copy),
      ipHash: hashIp(xf),
    });
    await notifyNextReservation(id);
    return Response.json(copy, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
