/** GET/POST /api/admin/retention – pregled i pokretanje retencije/anonimizacije. */
import { and, count, eq, isNull, lt, notInArray } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { users, operationSnapshots, loginAttempts, sessions, passwordResetTokens } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import {
  anonymizableUsersWhere,
  anonymizeExpiredUsers,
  pruneExpiredRecords,
  retentionCutoff,
} from "@/services/jobs";
import { getRetentionDays, retentionDaysSchema, setSetting } from "@/services/settings";
import { z } from "zod";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireUserWithPermission("settings:read");
    const retentionDays = await getRetentionDays();
    const cutoff = retentionCutoff(retentionDays);
    const [{ value: archived }] = await db
      .select({ value: count() })
      .from(users)
      .where(
        and(
          eq(users.accountStatus, "archived"),
          isNull(users.anonymizedAt),
          notInArray(users.role, ["admin", "librarian", "teacher"]),
          lt(users.archivedAt, cutoff),
        ),
      );
    const [{ value: withdrawn }] = await db
      .select({ value: count() })
      .from(users)
      .where(
        and(
          eq(users.accountStatus, "withdrawn"),
          isNull(users.anonymizedAt),
          notInArray(users.role, ["admin", "librarian", "teacher"]),
          lt(users.withdrawnAt, cutoff),
        ),
      );
    const [{ value: anonymizable }] = await db
      .select({ value: count() })
      .from(users)
      .where(anonymizableUsersWhere(cutoff));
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
      .where(lt(loginAttempts.createdAt, retentionCutoff(30)));
    const [{ value: oldSessions }] = await db
      .select({ value: count() })
      .from(sessions)
      .where(lt(sessions.expiresAt, new Date()));
    return Response.json({
      archived,
      withdrawn,
      anonymizable,
      snapshots,
      tokens,
      attempts,
      oldSessions,
      retentionDays,
    });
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
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "retention.run",
      ipHash,
    }));
    if (blocked) return blocked;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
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
