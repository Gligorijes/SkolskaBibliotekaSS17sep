/** POST /api/admin/import/[id]/undo – poništavanje uvoza u roku od 24h. */
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { undoImportBatch } from "@/services/import-batches";
import { apiError, stepUpResponse } from "@/lib/api";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUserWithPermission("users:import");
    const blocked = stepUpResponse(await hasRecentStepUp(user));
    if (blocked) return blocked;
    const { id } = await params;
    return Response.json(await undoImportBatch(user, id));
  } catch (error) {
    return apiError(error);
  }
}
