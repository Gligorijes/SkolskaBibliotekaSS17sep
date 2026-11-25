/** POST /api/data-requests – zahtev za pristup, ispravku, brisanje ili ograničenje obrade. */
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dataRequests, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { z } from "zod";

const schema = z.object({
  type: z.enum(["access", "correction", "deletion", "restriction", "objection"]),
  detail: z.string().max(2000).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Neispravan zahtev." }, { status: 400 });
    const dueAt = new Date(Date.now() + 30 * 86400000);
    const [row] = await db
      .insert(dataRequests)
      .values({ userId: user.id, ...parsed.data, dueAt })
      .returning();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "data_request.created",
      entityType: "data_request",
      entityId: row.id,
      newValue: { type: parsed.data.type } as never,
    });
    return Response.json(row, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

/** GET – sopstveni zahtevi i njihov status. */
export async function GET() {
  try {
    const user = await requireAuth();
    const rows = await db
      .select()
      .from(dataRequests)
      .where(eq(dataRequests.userId, user.id))
      .orderBy(desc(dataRequests.createdAt))
      .limit(50);
    return Response.json({ items: rows });
  } catch (error) {
    return apiError(error);
  }
}
