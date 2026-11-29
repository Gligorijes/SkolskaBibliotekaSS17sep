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
import { requireRecentStepUp } from "@/lib/step-up";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await requireAuth();
    // Enrollment sme da pokrene samo neko ko je upravo potvrdio identitet.
    await requireRecentStepUp(user);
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
