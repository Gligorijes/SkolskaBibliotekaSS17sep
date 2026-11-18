/** POST /api/admin/transition/preview – pregled promena bez izmena (dry run). */
import { requireUserWithPermission } from "@/lib/auth";
import { previewTransition } from "@/services/year-transition";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

export async function POST() {
  try {
    await requireUserWithPermission("year:manage");
    const preview = await previewTransition();
    return Response.json(preview);
  } catch (error) {
    return apiError(error);
  }
}
