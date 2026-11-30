/** POST /api/auth/step-up – ponovna potvrda identiteta za osetljive radnje. */
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { verifyStepUpCredential, grantStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { apiError } from "@/lib/api";
import { db } from "@/db";
import { auditLogs, loginAttempts } from "@/db/schema";
import { verifyAccessToken } from "@/lib/jwt";
import { getAccessToken } from "@/lib/cookies";
import { clientIpHash } from "@/lib/client-ip";

const schema = z.object({
  password: z.string().optional(),
  totp: z.string().optional(),
  operation: z.string().min(1).max(120).optional(),
});

export async function POST(req: Request) {
  try {
    // Step-up mora da radi i dok je sistem zaključan (admin ga otključava) i
    // za osoblje koje tek treba da uključi obaveznu 2FA: bez ovog izuzetka
    // ne bi moglo da dođe do /api/auth/2fa/setup.
    const user = await requireAuth({ allowWhenLocked: true, allowWithoutTwoFactor: true });
    const ipHash = clientIpHash(req);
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
    const operation = parsed.success ? parsed.data.operation : undefined;
    let sessionId: string | null = null;
    const accessToken = await getAccessToken();
    if (accessToken) {
      try {
        sessionId = (await verifyAccessToken(accessToken)).sessionId;
      } catch {
        sessionId = null;
      }
    }

    if (!(await verifyStepUpCredential(user, parsed.data.password, parsed.data.totp))) {
      await db.insert(loginAttempts).values({ key: `stepup:${user.id}`, success: false });
      await db.insert(auditLogs).values({
        actorId: user.id,
        action: "auth.step_up_failed",
        entityType: "user",
        entityId: user.id,
        ipHash,
        newValue: { operation: operation ?? null, sessionId } as never,
      });
      return Response.json({ error: "Potvrda nije uspela." }, { status: 401 });
    }
    await grantStepUp(user, { sessionId, operation, ipHash });
    return Response.json({ ok: true, expiresIn: 300 });
  } catch (error) {
    return apiError(error);
  }
}
