/** GET/POST /api/admin/settings – podešavanja sistema i pravila pozajmica. */
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { setSetting } from "@/services/settings";
import { apiError, stepUpResponse } from "@/lib/api";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  key: z.string().min(1).max(120),
  value: z.unknown(),
});

export async function GET() {
  try {
    await requireUserWithPermission("settings:read");
    const rows = await db.select().from(settings).orderBy(asc(settings.key));
    return Response.json({ items: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("settings:write");
    const blocked = stepUpResponse(await hasRecentStepUp(user));
    if (blocked) return blocked;

    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Neispravno podešavanje." }, { status: 400 });

    await setSetting(parsed.data.key, parsed.data.value, user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
