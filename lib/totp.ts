/**
 * TOTP (Google Authenticator / Authy) i jednokratni rezervni kodovi.
 * Tajne se u bazi čuvaju AES-256-GCM šifrovane.
 */
import { authenticator } from "otplib";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { twoFactorBackupCodes, type User } from "@/db/schema";
import { decryptField, sha256 } from "./crypto";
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

export async function verifyTwoFactor(user: User, code: string): Promise<boolean> {
  if (!user.twoFactorEnabled || !user.twoFactorSecret) return false;

  // 1) TOTP aplikacija
  if (/^\d{6}$/.test(code)) {
    try {
      if (verifyTotpCode(decryptField(user.twoFactorSecret), code)) return true;
    } catch {
      // neispravna šifrovana tajna – tretiraj kao neuspeh
    }
  }

  // 2) Rezervni kod (argon2 heš)
  if (/^[A-Z0-9]{8}$/.test(code)) {
    const rows = await db
      .select()
      .from(twoFactorBackupCodes)
      .where(and(eq(twoFactorBackupCodes.userId, user.id)));
    for (const row of rows) {
      if (row.usedAt) continue;
      if (await verifyPassword(row.codeHash, code)) {
        await db
          .update(twoFactorBackupCodes)
          .set({ usedAt: new Date() })
          .where(eq(twoFactorBackupCodes.id, row.id));
        return true;
      }
    }
  }
  return false;
}
