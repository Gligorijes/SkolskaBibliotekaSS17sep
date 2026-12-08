/** Inventura: GET summary, POST start/scan/finish (samo čitanje fonda). */
import { z } from "zod";
import { readJsonBody } from "@/lib/http";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import {
  startInventory, scanInventory, inventorySummary, finishInventory,
  activeInventoryFor, InventoryError,
} from "@/services/inventory";

export const runtime = "nodejs";

const schema = z.object({
  action: z.enum(["start", "scan", "finish"]),
  sessionId: z.string().uuid().optional(),
  barcode: z.string().trim().min(1).max(64).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireUserWithPermission("copies:write");
    const provided = new URL(req.url).searchParams.get("sessionId");
    const sessionId = provided ?? (await activeInventoryFor(user));
    if (!sessionId) return Response.json({ sessionId: null });
    return Response.json(await inventorySummary(sessionId, user));
  } catch (error) {
    if (error instanceof InventoryError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("copies:write");
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = schema.safeParse((bodyResult.data ?? {}) as Record<string, unknown>);
    if (!parsed.success) return Response.json({ error: "Neispravan zahtev." }, { status: 400 });
    const { action, sessionId, barcode } = parsed.data;
    const xf = clientIp(req);

    if (action === "start") return Response.json(await startInventory(user), { status: 201 });
    if (!sessionId) return Response.json({ error: "Nedostaje ID inventure." }, { status: 400 });
    if (action === "scan") {
      if (!barcode) return Response.json({ error: "Nedostaje barkod." }, { status: 400 });
      return Response.json(await scanInventory(sessionId, barcode, user, hashIp(xf)));
    }
    return Response.json(await finishInventory(sessionId, user));
  } catch (error) {
    if (error instanceof InventoryError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}
