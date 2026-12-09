/**
 * TOTP (Google Authenticator / Authy) i jednokratni rezervni kodovi.
 * Tajne se u bazi čuvaju AES-256-GCM šifrovane.
 * Atomarni `claimTotpStep()` sprečava ponovno korišćenje istog koraka pri
 * uključivanju 2FA; prijava i step-up samo proveravaju kod.
 */
import { authenticator } from "otplib";
import { and, eq, isNull, or, sql } from "drizzle-orm";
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
  _lastStep: number | null = null,
): Promise<boolean> {
  // Argument zadržan je zbog kompatibilnosti poziva; nova logika ne koristi
  // prosleđenu vrednost, već atomarno upoređuje stanje u bazi.
  void _lastStep;
  if (!/^\d{6}$/.test(code)) return false;
  try {
    const delta = authenticator.checkDelta(code, secret);
    if (delta === null) return false;
    const step = Math.floor(Date.now() / 30_000) + delta;
    // Monotonic claim: accept only a step newer than the last consumed step.
    // This allows window=1 skew while atomically rejecting replay of the same
    // or any older step, even under concurrent requests.
    const [claimed] = await db
      .update(users)
      .set({ lastTotpStep: step })
      .where(
        and(
          eq(users.id, userId),
          or(isNull(users.lastTotpStep), sql`${users.lastTotpStep} < ${step}`),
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

  // 1) TOTP aplikacija. Korak se NE troši: isti kod mora da važi ceo svoj
  // prozor (npr. potvrda 2FA pa odmah prijava). Jednokratnost je obezbeđena
  // tamo gde je zaista potrebna – `claimTotpStep()` pri uključivanju 2FA i
  // jednokratni step-up token u bazi.
  if (/^\d{6}$/.test(code)) {
    try {
      if (verifyTotpCode(decryptField(user.twoFactorSecret), code)) return true;
    } catch {
      // neispravna šifrovana tajna – probaj rezervni kod
    }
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
      const { verified } = await verifyPassword(row.codeHash, code);
      if (!verified) continue;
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
