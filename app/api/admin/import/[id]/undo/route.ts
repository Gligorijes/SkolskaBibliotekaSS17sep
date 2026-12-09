/** POST /api/admin/import/[id]/undo – poništavanje uvoza u roku od 24h. */
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { undoImportBatch } from "@/services/import-batches";
import { apiError, stepUpResponse } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUserWithPermission("users:import");
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "import.undo",
      ipHash,
    }));
    if (blocked) return blocked;
    const { id } = await params;
    return Response.json(await undoImportBatch(user, id));
  } catch (error) {
    return apiError(error);
  }
}
