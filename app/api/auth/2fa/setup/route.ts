/** POST /api/auth/2fa/setup – pokretanje podešavanja TOTP-a i izdavanje rezervnih kodova. */
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { db } from "@/db";
import { users, twoFactorBackupCodes, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { encryptField } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { generateTotpSecret, otpauthUrl } from "@/lib/totp";
import { apiError } from "@/lib/api";
import { consumeStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getAccessToken } from "@/lib/cookies";
import { verifyAccessToken } from "@/lib/jwt";
import { clientIpHash } from "@/lib/client-ip";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireAuth({ allowWithoutTwoFactor: true });
    let sessionId: string | null = null;
    const token = await getAccessToken();
    if (token) {
      try {
        sessionId = (await verifyAccessToken(token)).sessionId;
      } catch {
        sessionId = null;
      }
    }
    // Enrollment sme da pokrene samo neko ko je upravo potvrdio identitet.
    const ok = await consumeStepUp(user, {
      sessionId,
      operation: "2fa.setup",
      ipHash: clientIpHash(req),
    });
    if (!ok) {
      return Response.json(
        { error: "Potrebna je ponovna potvrda identiteta (lozinka ili TOTP kod).", stepUpRequired: true },
        { status: 403 },
      );
    }
    const limited = rateLimitResponse(rateLimit(`2fa:setup:${user.id}`, 5, 15 * 60_000));
    if (limited) return limited;
    if (user.twoFactorEnabled) {
      return Response.json({ error: "Dvofaktorska autentikacija je već uključena." }, { status: 409 });
    }

    const secret = generateTotpSecret();
    await db
      .update(users)
      .set({ twoFactorSecret: encryptField(secret), lastTotpStep: null, updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const backupCodes = Array.from({ length: 8 }, () => randomBytes(4).toString("hex").toUpperCase());
    await db.delete(twoFactorBackupCodes).where(eq(twoFactorBackupCodes.userId, user.id));
    await db.insert(twoFactorBackupCodes).values(
      await Promise.all(
        backupCodes.map(async (code) => ({
          userId: user.id,
          codeHash: await hashPassword(code),
        })),
      ),
    );
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "2fa.setup_started",
      entityType: "user",
      entityId: user.id,
    });

    const uri = otpauthUrl(user.email, secret);
    const qrDataUrl = await QRCode.toDataURL(uri, { width: 256, margin: 2 });
    return Response.json({ otpauthUrl: uri, qrDataUrl, backupCodes });
  } catch (error) {
    return apiError(error);
  }
}
