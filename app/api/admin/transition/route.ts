/** POST /api/admin/transition – potvrda i izvršavanje prelaska (step-up obavezan). */
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { executeTransition } from "@/services/year-transition";
import { apiError, stepUpResponse } from "@/lib/api";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { operationSnapshots } from "@/db/schema";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("year:manage");
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "year_transition.execute",
      ipHash,
    }));
    if (blocked) return blocked;

    const result = await executeTransition(user);
    return Response.json({ ok: true, preview: result });
  } catch (error) {
    return apiError(error);
  }
}

/** GET /api/admin/transition – istorija snapshot-a (za undo). */
export async function GET() {
  try {
    await requireUserWithPermission("year:manage");
    const rows = await db
      .select()
      .from(operationSnapshots)
      .orderBy(desc(operationSnapshots.createdAt))
      .limit(20);
    return Response.json({
      items: rows.filter((r) => r.operation.startsWith("year_transition:")),
    });
  } catch (error) {
    return apiError(error);
  }
}
