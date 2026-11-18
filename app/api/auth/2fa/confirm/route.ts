/** POST /api/auth/2fa/confirm – potvrda TOTP koda i uključivanje 2FA. */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { decryptField } from "@/lib/crypto";
import { verifyTotpCode } from "@/lib/totp";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";

const schema = z.object({ code: z.string().regex(/^\d{6}$/, "Unesite šestocifreni kod.") });

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (user.twoFactorEnabled) return Response.json({ ok: true });
    if (!user.twoFactorSecret) {
      return Response.json({ error: "Prvo pokrenite podešavanje." }, { status: 400 });
    }
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Neispravan kod." }, { status: 400 });

    let valid = false;
    try {
      valid = verifyTotpCode(decryptField(user.twoFactorSecret), parsed.data.code);
    } catch {
      valid = false;
    }
    if (!valid) return Response.json({ error: "Kod nije tačan." }, { status: 401 });

    await db
      .update(users)
      .set({ twoFactorEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "2fa.enabled",
      entityType: "user",
      entityId: user.id,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
