/** POST /api/admin/users/import/[id]/undo – poništavanje uvoza korisnika (24h). */
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { undoUserImport, OnboardingError } from "@/services/onboarding";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUserWithPermission("users:import");
    const blocked = stepUpResponse(await consumeStepUp(user));
    if (blocked) return blocked;
    const { id } = await params;
    return Response.json(await undoUserImport(id, user.id, user.role));
  } catch (error) {
    if (error instanceof OnboardingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}
