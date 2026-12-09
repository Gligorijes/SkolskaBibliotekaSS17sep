/**
 * POST /api/admin/fond/purge – jednokratno pražnjenje celog fonda.
 * Briše knjige, primerke, pozajmice, rezervacije, obaveznu lektiru i tagove.
 * Korisnici, podešavanja i audit log ostaju. Traži step-up i eksplicitnu
 * potvrdu korisnika (kucanje "OBRIŠI SVE") i "break-glass" prekidač koji se
 * uključuje ručno tek pošto je napravljena i proverena rezervna kopija baze.
 */
import { z } from "zod";
import { readJsonBody } from "@/lib/http";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { purgeAllBooks } from "@/services/fond";

export const runtime = "nodejs";

const schema = z.object({
  confirmation: z.literal("OBRIŠI SVE", {
    error: "Potvrda mora biti tačno: OBRIŠI SVE",
  }),
});

export async function POST(req: Request) {
  try {
    // Trajno pražnjenje celog fonda sme samo administrator.
    const user = await requireUserWithPermission("catalog:purge");
    // Bez rezervne kopije nema brisanja celog fonda (vidi docs/runbook-oporavak.md).
    if (process.env.ALLOW_DESTRUCTIVE_PURGE !== "1") {
      return Response.json(
        { error: "Pre pražnjenja fonda napravi rezervnu kopiju i uključi ALLOW_DESTRUCTIVE_PURGE=1." },
        { status: 409 },
      );
    }
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "fond.purge_all",
      ipHash,
    }));
    if (blocked) return blocked;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = schema.safeParse((bodyResult.data ?? {}) as Record<string, unknown>);
    if (!parsed.success) {
      return Response.json({ error: "Potvrda mora biti tačno: OBRIŠI SVE" }, { status: 400 });
    }

    const xf = clientIp(req);
    const result = await purgeAllBooks(user.id, hashIp(xf));
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}
