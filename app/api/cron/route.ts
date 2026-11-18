/**
 * Cron endpoint za zakazane poslove.
 * Zaštićen je tajnim Bearer tokenom (CRON_SECRET) – nikad ne sme biti javno dostupan.
 *
 * Primer (crontab): svakih 15 minuta, plus dnevno u 2h za retenciju.
 *   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://domen/api/cron
 *   curl -fsS -H "Authorization: Bearer $CRON_SECRET" "https://domen/api/cron?retentionDays=1825"
 */
import { timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";
import { runAllJobs } from "@/services/jobs";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return false; // Bez tajne endpoint je uvek zatvoren.
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  try {
    if (!authorized(req)) {
      return Response.json({ error: "Neovlašćen pristup." }, { status: 401 });
    }
    const url = new URL(req.url);
    const retentionParam = url.searchParams.get("retentionDays");
    const retentionDays = retentionParam ? Math.max(365, Number(retentionParam) || 1825) : undefined;
    const results = await runAllJobs(retentionDays ? { retentionDays } : {});
    return Response.json({ ok: true, results, ranAt: new Date().toISOString() });
  } catch (error) {
    return apiError(error);
  }
}

/** POST je alias za GET kako bi cron servisi mogli da koriste obe metode. */
export async function POST(req: Request) {
  return GET(req);
}
