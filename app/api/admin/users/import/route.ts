/** POST /api/admin/users/import – analiza/pregled/uvoz korisnika iz CSV/XLSX.
 *  GET  /api/admin/users/import – istorija snapshot-a uvoza. */
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { db } from "@/db";
import { operationSnapshots } from "@/db/schema";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";
import {
  analyzeUserImport, previewUserImport, commitUserImport,
  USER_IMPORT_FIELDS, type UserColumnMapping,
} from "@/services/onboarding";
import { sendUserInvite } from "@/services/mail";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const mappingSchema = z.record(z.string(), z.enum(USER_IMPORT_FIELDS)).optional();

function parseMapping(raw: string | null): UserColumnMapping | undefined {
  if (!raw) return undefined;
  return mappingSchema.parse(JSON.parse(raw) as unknown);
}

export async function GET() {
  try {
    await requireUserWithPermission("users:read:all");
    const rows = await db
      .select({
        id: operationSnapshots.id,
        operation: operationSnapshots.operation,
        payload: operationSnapshots.payload,
        createdAt: operationSnapshots.createdAt,
        undoneAt: operationSnapshots.undoneAt,
      })
      .from(operationSnapshots)
      .where(eq(operationSnapshots.operation, "users_import"))
      .orderBy(desc(operationSnapshots.createdAt))
      .limit(20);
    // Ne vraćamo sirovi payload (može sadržati email adrese i ID-jeve).
    return Response.json({
      batches: rows.map((r) => {
        const payload = r.payload as { fileName?: string; userIds?: string[] };
        return {
          id: r.id,
          operation: r.operation,
          createdAt: r.createdAt,
          undoneAt: r.undoneAt,
          fileName: payload.fileName ?? null,
          count: payload.userIds?.length ?? 0,
        };
      }),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("users:import");
    const form = await req.formData();
    const file = form.get("file");
    const mode = String(form.get("mode") ?? "preview");
    if (!(file instanceof File)) {
      return Response.json({ error: "Izaberite CSV ili XLSX fajl." }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return Response.json({ error: "Fajl je prevelik (maksimalno 5 MB)." }, { status: 400 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());

    if (mode === "analyze") {
      return Response.json(await analyzeUserImport(buffer, file.name));
    }
    if (mode === "commit") {
      const ipHash = hashIp(clientIp(req) ?? undefined);
      const blocked = stepUpResponse(await consumeStepUp(user, {
        operation: "users.import",
        ipHash,
      }));
      if (blocked) return blocked;
    }

    const mapping = parseMapping(form.get("mapping") as string | null);
    const preview = await previewUserImport(buffer, file.name, mapping);
    if (mode !== "commit") return Response.json(preview);

    const result = await commitUserImport(preview, user.role, user.id, file.name);
    const base = getEnv().APP_URL.replace(/\/$/, "");
    for (const invite of result.invites) {
      await sendUserInvite(
        invite.email,
        invite.email.split("@")[0] ?? "",
        `${base}/promena-lozinke?token=${encodeURIComponent(invite.token)}`,
      );
    }
    return Response.json({
      ok: true,
      created: result.created,
      skipped: result.skipped,
      errors: result.errors,
    });
  } catch (error) {
    return apiError(error);
  }
}
