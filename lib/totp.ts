/**
 * TOTP (Google Authenticator / Authy) i jednokratni rezervni kodovi.
 * Tajne se u bazi čuvaju AES-256-GCM šifrovane.
 * Isti TOTP kod se ne može iskoristiti dvaput u istom 30-sekundnom koraku.
 */
import { authenticator } from "otplib";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { twoFactorBackupCodes, users, type User } from "@/db/schema";
import { decryptField } from "./crypto";
import { verifyPassword } from "./password";

authenticator.options = { window: 1, digits: 6 };

export function generateTotpSecret(): string {
  return authenticator.generateSecret();
}

export function otpauthUrl(email: string, secret: string): string {
  return authenticator.keyuri(email, "Školska biblioteka 17. septembar", secret);
}

export function verifyTotpCode(secret: string, code: string): boolean {
  try {
    return authenticator.check(code, secret);
  } catch {
    return false;
  }
}

/** Atomarno troši jedan TOTP korak; isti kod se ne može iskoristiti dvaput. */
export async function claimTotpStep(
  userId: string,
  secret: string,
  code: string,
  lastStep: number | null = null,
): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  try {
    const delta = authenticator.checkDelta(code, secret);
    if (delta === null) return false;
    const step = Math.floor(Date.now() / 30_000) + delta;
    const [claimed] = await db
      .update(users)
      .set({ lastTotpStep: step })
      .where(
        and(
          eq(users.id, userId),
          or(isNull(users.lastTotpStep), ne(users.lastTotpStep, step)),
          lastStep === null ? undefined : ne(users.lastTotpStep, lastStep),
        ),
      )
      .returning({ id: users.id });
    return Boolean(claimed);
  } catch {
    return false;
  }
}

export async function verifyTwoFactor(user: User, code: string): Promise<boolean> {
  if (!user.twoFactorEnabled || !user.twoFactorSecret) return false;

  // 1) TOTP aplikacija – atomarno trošenje koraka (replay zaštita)
  if (/^\d{6}$/.test(code)) {
    let secret: string | null = null;
    try {
      secret = decryptField(user.twoFactorSecret);
    } catch {
      // neispravna šifrovana tajna – tretiraj kao neuspeh i probaj rezervni kod
    }
    if (secret && (await claimTotpStep(user.id, secret, code, user.lastTotpStep))) return true;
  }

  // 2) Rezervni kod (argon2 heš) – uspešno trošenje samo ako je još neiskorišćen
  if (/^[A-Z0-9]{8}$/.test(code)) {
    const rows = await db
      .select({ id: twoFactorBackupCodes.id, codeHash: twoFactorBackupCodes.codeHash })
      .from(twoFactorBackupCodes)
      .where(
        and(
          eq(twoFactorBackupCodes.userId, user.id),
          isNull(twoFactorBackupCodes.usedAt),
        ),
      );
    for (const row of rows) {
      if (!(await verifyPassword(row.codeHash, code))) continue;
      const [claimed] = await db
        .update(twoFactorBackupCodes)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(twoFactorBackupCodes.id, row.id),
            isNull(twoFactorBackupCodes.usedAt),
          ),
        )
        .returning({ id: twoFactorBackupCodes.id });
      if (claimed) return true;
    }
  }
  return false;
}
