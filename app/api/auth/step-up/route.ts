/** POST /api/auth/step-up – ponovna potvrda identiteta za osetljive radnje. */
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { verifyStepUpCredential, grantStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { apiError } from "@/lib/api";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const schema = z.object({
  password: z.string().optional(),
  totp: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    // Step-up mora da radi i dok je sistem zaključan, da bi admin mogao da ga otključa.
    const user = await requireAuth({ allowWhenLocked: true });
    const limited = rateLimitResponse(
      rateLimit(`stepup:user:${user.id}`, 10, 15 * 60_000),
    );
    if (limited) return limited;

    const parsed = schema.safeParse(await req.json());
    const needsTotp = user.twoFactorEnabled;
    if (!parsed.success || (!parsed.data.password && !parsed.data.totp)) {
      return Response.json(
        { error: needsTotp ? "Unesite TOTP kod." : "Unesite lozinku." },
        { status: 400 },
      );
    }
    if (!(await verifyStepUpCredential(user, parsed.data.password, parsed.data.totp))) {
      await db.insert(loginAttempts).values({ key: `stepup:${user.id}`, success: false });
      return Response.json({ error: "Potvrda nije uspela." }, { status: 401 });
    }
    await grantStepUp(user.id);
    return Response.json({ ok: true, expiresIn: 300 });
  } catch (error) {
    return apiError(error);
  }
}
