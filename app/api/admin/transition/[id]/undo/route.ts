/** POST /api/admin/transition/[id]/undo – poništavanje prelaska u roku od 24h. */
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { undoTransition } from "@/services/year-transition";
import { apiError, stepUpResponse } from "@/lib/api";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUserWithPermission("year:manage");
    const blocked = stepUpResponse(await hasRecentStepUp(user));
    if (blocked) return blocked;
    const { id } = await params;
    const result = await undoTransition(user, id);
    return Response.json(result);
  } catch (error) {
    return apiError(error);
  }
}
