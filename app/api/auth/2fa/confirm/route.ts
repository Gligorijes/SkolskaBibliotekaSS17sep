/** POST /api/auth/2fa/confirm – potvrda TOTP koda i uključivanje 2FA. */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { decryptField } from "@/lib/crypto";
import { claimTotpStep } from "@/lib/totp";
import { apiError } from "@/lib/api";
import { consumeStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { revokeAllUserSessions } from "@/lib/session";
import { clearAuthCookies, getAccessToken } from "@/lib/cookies";
import { verifyAccessToken } from "@/lib/jwt";
import { clientIpHash } from "@/lib/client-ip";

export const runtime = "nodejs";

const schema = z.object({ code: z.string().regex(/^\d{6}$/, "Unesite šestocifreni kod.") });

export async function POST(req: Request) {
  try {
    const user = await requireAuth({ allowWithoutTwoFactor: true });
    const ipHash = clientIpHash(req);
    let sessionId: string | null = null;
    const token = await getAccessToken();
    if (token) {
      try {
        sessionId = (await verifyAccessToken(token)).sessionId;
      } catch {
        sessionId = null;
      }
    }
    const stepOk = await consumeStepUp(user, { sessionId, operation: "2fa.confirm", ipHash });
    if (!stepOk) {
      return Response.json(
        { error: "Potrebna je ponovna potvrda identiteta (lozinka ili TOTP kod).", stepUpRequired: true },
        { status: 403 },
      );
    }
    const limited = rateLimitResponse(rateLimit(`2fa:confirm:${user.id}`, 10, 15 * 60_000));
    if (limited) return limited;
    if (user.twoFactorEnabled) return Response.json({ ok: true });
    if (!user.twoFactorSecret) {
      return Response.json({ error: "Prvo pokrenite podešavanje." }, { status: 400 });
    }
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Neispravan kod." }, { status: 400 });

    // I pri uključivanju 2FA kod se troši atomarno (replay zaštita).
    const valid = await claimTotpStep(
      user.id,
      decryptField(user.twoFactorSecret),
      parsed.data.code,
      user.lastTotpStep,
    );
    if (!valid) return Response.json({ error: "Kod nije tačan." }, { status: 401 });

    await db
      .update(users)
      .set({ twoFactorEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await revokeAllUserSessions(user.id);
    await db.insert(auditLogs).values([
      {
        actorId: user.id,
        action: "2fa.enabled",
        entityType: "user",
        entityId: user.id,
        ipHash,
      },
      {
        actorId: user.id,
        action: "auth.sessions_revoked_2fa_enabled",
        entityType: "user",
        entityId: user.id,
        ipHash,
      },
    ]);
    await clearAuthCookies();
    return Response.json({ ok: true, reauthRequired: true });
  } catch (error) {
    return apiError(error);
  }
}
