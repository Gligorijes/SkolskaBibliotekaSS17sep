/** POST /api/auth/step-up – ponovna potvrda identiteta za osetljive radnje. */
import { requireAuth } from "@/lib/auth";
import { grantStepUp } from "@/lib/step-up";
import { apiError } from "@/lib/api";

export async function POST() {
  try {
    // 2FA/step-up trenutno isključen globalno: endpoint ostaje kompatibilan, ali je no-op.
    const user = await requireAuth({ allowWhenLocked: true, allowWithoutTwoFactor: true });
    await grantStepUp(user);
    return Response.json({ ok: true, expiresIn: 300 });
  } catch (error) {
    return apiError(error);
  }
}
