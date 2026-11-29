/** GET /api/admin/audit – pregled neizmenjivog audit loga (administrator). */
import { and, count, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { auditValue } from "@/lib/audit";
import { z } from "zod";

export const runtime = "nodejs";

const querySchema = z.object({
  action: z.string().max(120).optional(),
  actorId: z.string().uuid().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(req: Request) {
  try {
    await requireUserWithPermission("audit:read");
    const url = new URL(req.url);
    const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return Response.json({ error: "Neispravni filteri." }, { status: 400 });
    const q = parsed.data;

    const conditions: SQL<unknown>[] = [];
    if (q.action) conditions.push(ilike(auditLogs.action, `%${q.action}%`));
    if (q.actorId) conditions.push(eq(auditLogs.actorId, q.actorId));
    if (q.from && !Number.isNaN(Date.parse(q.from))) {
      conditions.push(gte(auditLogs.createdAt, new Date(q.from)));
    }
    if (q.to && !Number.isNaN(Date.parse(q.to))) {
      conditions.push(lte(auditLogs.createdAt, new Date(q.to)));
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [{ value: total }] = await db.select({ value: count() }).from(auditLogs).where(where);
    const rows = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        oldValue: auditLogs.oldValue,
        newValue: auditLogs.newValue,
        ipHash: auditLogs.ipHash,
        createdAt: auditLogs.createdAt,
        actor: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email },
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(where)
      .orderBy(desc(auditLogs.createdAt))
      .limit(q.limit)
      .offset((q.page - 1) * q.limit);

    // Defanzivno čišćenje i starih redova (pre uvođenja helper-a pri upisu).
    const items = rows.map((row) => ({
      ...row,
      oldValue: auditValue(row.oldValue),
      newValue: auditValue(row.newValue),
    }));
    return Response.json({ items, total, page: q.page, pages: Math.ceil(total / q.limit) });
  } catch (error) {
    return apiError(error);
  }
}
