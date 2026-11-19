/**
 * POST /api/admin/fond/purge – jednokratno pražnjenje celog fonda.
 * Briše knjige, primerke, pozajmice, rezervacije, obaveznu lektiru i tagove.
 * Korisnici, podešavanja i audit log ostaju. Traži step-up i eksplicitnu
 * potvrdu korisnika (kucanje "OBRIŠI SVE").
 */
import { z } from "zod";
import { requireUserWithPermission } from "@/lib/auth";
import { hasRecentStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { hashIp } from "@/lib/crypto";
import { purgeAllBooks } from "@/services/fond";

export const runtime = "nodejs";

const schema = z.object({
  confirmation: z.literal("OBRIŠI SVE", {
    error: "Potvrda mora biti tačno: OBRIŠI SVE",
  }),
});

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("catalog:write");
    const blocked = stepUpResponse(await hasRecentStepUp(user));
    if (blocked) return blocked;

    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return Response.json({ error: "Potvrda mora biti tačno: OBRIŠI SVE" }, { status: 400 });
    }

    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const result = await purgeAllBooks(user.id, hashIp(xf));
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
