/** POST /api/admin/transition/[id]/undo – poništavanje prelaska u roku od 24h. */
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { undoTransition } from "@/services/year-transition";
import { apiError, stepUpResponse } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUserWithPermission("year:manage");
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "year_transition.undo",
      ipHash,
    }));
    if (blocked) return blocked;
    const { id } = await params;
    const result = await undoTransition(user, id);
    return Response.json(result);
  } catch (error) {
    return apiError(error);
  }
}
