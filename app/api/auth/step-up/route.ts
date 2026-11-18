/** POST /api/auth/step-up – ponovna potvrda identiteta za osetljive radnje. */
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { verifyStepUpCredential, grantStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

const schema = z.object({
  password: z.string().optional(),
  totp: z.string().optional(),
});

export async function POST(req: Request) {
  const limited = rateLimitResponse(rateLimit("stepup:global", 20, 15 * 60_000));
  if (limited) return limited;
  try {
    const user = await requireAuth();
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success || (!parsed.data.password && !parsed.data.totp)) {
      return Response.json({ error: "Unesite lozinku ili TOTP kod." }, { status: 400 });
    }
    if (!(await verifyStepUpCredential(user, parsed.data.password, parsed.data.totp))) {
      return Response.json({ error: "Potvrda nije uspela." }, { status: 401 });
    }
    await grantStepUp(user.id);
    return Response.json({ ok: true, expiresIn: 300 });
  } catch (error) {
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
