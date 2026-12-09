/** GET/POST /api/admin/settings – podešavanja sistema i pravila pozajmica. */
import { asc } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { domainsSchema, retentionDaysSchema, setSetting } from "@/services/settings";
import { loanRulesSchema } from "@/services/loan-rules";
import { apiError, stepUpResponse } from "@/lib/api";
import { z } from "zod";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

const schema = z.object({
  key: z.string().min(1).max(120),
  value: z.unknown(),
});

const DOMAIN_KEYS = new Set(["allowed_email_domains"]);
const ALLOWED_KEYS = new Set([
  "allowed_email_domains",
  "loan_rules",
  "retention_days",
  "library_hours",
  "system_locked",
]);

const libraryHoursSchema = z
  .record(z.string(), z.string().max(40))
  .refine((value) => Object.keys(value).length <= 14, { message: "Previše dana." });

export async function GET() {
  try {
    await requireUserWithPermission("settings:read", { allowWhenLocked: true });
    const rows = await db.select().from(settings).orderBy(asc(settings.key));
    return Response.json({ items: rows });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    // Podešavanja moraju da rade i u zaključanom režimu da bi se sistem otključao.
    const user = await requireUserWithPermission("settings:write", { allowWhenLocked: true });
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
    const parsed = schema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Neispravno podešavanje." }, { status: 400 });
    if (!ALLOWED_KEYS.has(parsed.data.key)) {
      return Response.json({ error: "Nepoznat ključ podešavanja." }, { status: 400 });
    }

    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "settings.update",
      ipHash,
    }));
    if (blocked) return blocked;
    if (DOMAIN_KEYS.has(parsed.data.key)) {
      const domains = domainsSchema.safeParse(parsed.data.value);
      if (!domains.success) {
        return Response.json({ error: "Unesite bar jedan ispravan domen." }, { status: 400 });
      }
      await setSetting(parsed.data.key, domains.data, user.id);
    } else if (parsed.data.key === "retention_days") {
      const days = retentionDaysSchema.safeParse(parsed.data.value);
      if (!days.success) {
        return Response.json({ error: "Rok čuvanja mora biti između 365 i 3650 dana." }, { status: 400 });
      }
      await setSetting(parsed.data.key, days.data, user.id);
    } else if (parsed.data.key === "library_hours") {
      const hours = libraryHoursSchema.safeParse(parsed.data.value);
      if (!hours.success) {
        return Response.json({ error: "Neispravno radno vreme." }, { status: 400 });
      }
      await setSetting(parsed.data.key, hours.data, user.id);
    } else if (parsed.data.key === "system_locked") {
      const locked = z.boolean().safeParse(parsed.data.value);
      if (!locked.success) {
        return Response.json({ error: "Vrednost mora biti Da ili Ne." }, { status: 400 });
      }
      await setSetting(parsed.data.key, locked.data, user.id);
    } else {
      const rules = loanRulesSchema.safeParse(parsed.data.value);
      if (!rules.success) {
        return Response.json({ error: "Neispravna pravila pozajmica." }, { status: 400 });
      }
      await setSetting(parsed.data.key, rules.data, user.id);
    }
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
