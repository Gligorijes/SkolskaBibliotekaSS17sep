/** GET/POST/PATCH /api/admin/incidents – registar incidenata (ZZPL čl. 33/34). */
import { desc, eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { incidents, auditLogs } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { auditJson } from "@/lib/audit";
import { z } from "zod";

export const runtime = "nodejs";

const createSchema = z.object({
  description: z.string().min(10).max(5000),
  dataCategories: z.array(z.string()).min(1),
  affectedCount: z.number().int().min(0).default(0),
  measures: z.string().max(5000).optional(),
});

const updateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  measures: z.string().max(5000).optional(),
  notifiedCommissionerAt: z.string().datetime().optional().nullable(),
  notifiedSubjectsAt: z.string().datetime().optional().nullable(),
});

export async function GET() {
  try {
    await requireUserWithPermission("incidents:manage");
    const rows = await db.select().from(incidents).orderBy(desc(incidents.reportedAt)).limit(100);
    return Response.json({ items: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("incidents:manage");
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = createSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Proveri opis i kategorije podataka." }, { status: 400 });
    const d = parsed.data;
    const [row] = await db
      .insert(incidents)
      .values({
        description: d.description,
        dataCategories: JSON.stringify(d.dataCategories),
        affectedCount: d.affectedCount,
        measures: d.measures ?? null,
        createdBy: user.id,
      })
      .returning();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "incident.created",
      entityType: "incident",
      entityId: row.id,
      newValue: { affectedCount: d.affectedCount } as never,
    });
    return Response.json(row, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUserWithPermission("incidents:manage");
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = updateSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Neispravni podaci." }, { status: 400 });
    const { id, ...rest } = parsed.data;
    const update: Record<string, unknown> = { ...rest };
    if (rest.notifiedCommissionerAt !== undefined) {
      update.notifiedCommissionerAt = rest.notifiedCommissionerAt
        ? new Date(rest.notifiedCommissionerAt)
        : null;
    }
    if (rest.notifiedSubjectsAt !== undefined) {
      update.notifiedSubjectsAt = rest.notifiedSubjectsAt ? new Date(rest.notifiedSubjectsAt) : null;
    }
    if (rest.status === "closed") update.closedAt = new Date();
    const [row] = await db.update(incidents).set(update).where(eq(incidents.id, id)).returning();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "incident.updated",
      entityType: "incident",
      entityId: id,
      newValue: auditJson(update),
    });
    return Response.json(row);
  } catch (error) {
    return apiError(error);
  }
}
