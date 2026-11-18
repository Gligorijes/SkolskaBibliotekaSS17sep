/** GET/POST /api/admin/retention – pregled i pokretanje retencije/anonimizacije. */
import { and, count, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { users, operationSnapshots, loginAttempts, sessions, passwordResetTokens } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { anonymizeExpiredUsers, pruneExpiredRecords } from "@/services/jobs";
import { z } from "zod";

export const runtime = "nodejs";

const DAY = 86400000;

export async function GET() {
  try {
    await requireUserWithPermission("settings:read");
    const cutoff = new Date(Date.now() - 5 * 365 * DAY);
    const [{ value: archived }] = await db
      .select({ value: count() })
      .from(users)
      .where(and(eq(users.isActive, false), isNull(users.anonymizedAt), lt(users.archivedAt, cutoff)));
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
    return Response.json({ archived, snapshots, tokens, attempts, oldSessions, retentionDays: 5 * 365 });
  } catch (error) {
    return apiError(error);
  }
}

const schema = z.object({
  retentionDays: z.number().int().min(365).max(3650).default(5 * 365),
});

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("settings:write");
    const blocked = stepUpResponse(await hasRecentStepUp(user));
    if (blocked) return blocked;

    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Neispravan rok čuvanja." }, { status: 400 });

    const anonymized = await anonymizeExpiredUsers(parsed.data.retentionDays);
    const pruned = await pruneExpiredRecords();
    return Response.json({ ok: true, anonymized: anonymized.processed, pruned });
  } catch (error) {
    return apiError(error);
  }
}
