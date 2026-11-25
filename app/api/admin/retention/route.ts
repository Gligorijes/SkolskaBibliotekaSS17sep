/** GET/POST /api/admin/retention – pregled i pokretanje retencije/anonimizacije. */
import { and, count, eq, isNull, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { users, operationSnapshots, loginAttempts, sessions, passwordResetTokens } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { anonymizeExpiredUsers, pruneExpiredRecords } from "@/services/jobs";
import { getRetentionDays, retentionDaysSchema, setSetting } from "@/services/settings";
import { z } from "zod";

export const runtime = "nodejs";

const DAY = 86_400_000;

export async function GET() {
  try {
    await requireUserWithPermission("settings:read");
    const retentionDays = await getRetentionDays();
    const cutoff = new Date(Date.now() - retentionDays * DAY);
    const [{ value: archived }] = await db
      .select({ value: count() })
      .from(users)
      .where(
        and(
          eq(users.accountStatus, "archived"),
          isNull(users.anonymizedAt),
          ne(users.role, "admin"),
          ne(users.role, "librarian"),
          lt(users.archivedAt, cutoff),
        ),
      );
    const [{ value: snapshots }] = await db
      .select({ value: count() })
      .from(operationSnapshots)
      .where(lt(operationSnapshots.expiresAt, new Date()));
    const [{ value: tokens }] = await db
      .select({ value: count() })
      .from(passwordResetTokens)
      .where(lt(passwordResetTokens.expiresAt, new Date()));
    const [{ value: attempts }] = await db
      .select({ value: count() })
      .from(loginAttempts)
      .where(lt(loginAttempts.createdAt, new Date(Date.now() - 30 * DAY)));
    const [{ value: oldSessions }] = await db
      .select({ value: count() })
      .from(sessions)
      .where(lt(sessions.expiresAt, new Date()));
    return Response.json({ archived, snapshots, tokens, attempts, oldSessions, retentionDays });
  } catch (error) {
    return apiError(error);
  }
}

const schema = z.object({
  retentionDays: retentionDaysSchema.optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("settings:write");
    const blocked = stepUpResponse(await consumeStepUp(user));
    if (blocked) return blocked;

    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Neispravan rok čuvanja." }, { status: 400 });

    const retentionDays = parsed.data.retentionDays ?? (await getRetentionDays());
    if (parsed.data.retentionDays) {
      await setSetting("retention_days", retentionDays, user.id);
    }
    const anonymized = await anonymizeExpiredUsers(retentionDays);
    const pruned = await pruneExpiredRecords();
    return Response.json({ ok: true, anonymized: anonymized.processed, pruned, retentionDays });
  } catch (error) {
    return apiError(error);
  }
}
