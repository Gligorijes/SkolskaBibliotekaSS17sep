/** POST /api/data-requests – zahtev za pristup, ispravku, brisanje ili ograničenje obrade. */
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dataRequests, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/http";
import { z } from "zod";

const schema = z.object({
  type: z.enum(["access", "correction", "deletion", "restriction", "objection"]),
  detail: z.string().max(2000).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const limited = rateLimitResponse(rateLimit(`data-requests:${user.id}`, 10, 3_600_000));
    if (limited) return limited;
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = schema.safeParse(body.data);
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
