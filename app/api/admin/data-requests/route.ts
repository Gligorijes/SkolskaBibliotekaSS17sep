/** GET/PATCH /api/admin/data-requests – obrada zahteva za prava lica. */
import { desc, eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { dataRequests, users, auditLogs } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { z } from "zod";

export const runtime = "nodejs";

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["in_progress", "resolved", "rejected"]),
  note: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    await requireUserWithPermission("data:export:all");
    const rows = await db
      .select({
        request: dataRequests,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email },
      })
      .from(dataRequests)
      .innerJoin(users, eq(dataRequests.userId, users.id))
      .orderBy(desc(dataRequests.createdAt))
      .limit(100);
    return Response.json({ items: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUserWithPermission("data:export:all");
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = patchSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Neispravni podaci." }, { status: 400 });
    const { id, status } = parsed.data;
    const [row] = await db
      .update(dataRequests)
      .set({
        status,
        handledBy: user.id,
        ...(status === "resolved" || status === "rejected" ? { resolvedAt: new Date() } : {}),
      })
      .where(eq(dataRequests.id, id))
      .returning();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "data_request.updated",
      entityType: "data_request",
      entityId: id,
      newValue: { status } as never,
    });
    return Response.json(row);
  } catch (error) {
    return apiError(error);
  }
}
