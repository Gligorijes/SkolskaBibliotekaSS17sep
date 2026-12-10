/**
 * Cron endpoint za zakazane poslove — SAMO POST.
 * GET je namerno 405: mutira podatke (podsetnici, istek rezervacija, retencija),
 * a GET može pokrenuti prefetch/crawler/link preview bez nostra znanja.
 * Zaštićen je tajnim Bearer tokenom (CRON_SECRET) – nikad ne sme biti javno dostupan.
 *
 * Primer (crontab): česti poslovi svakih 15 min, dnevni (retencija) u 03:00.
 *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://domen/api/cron?job=frequent"
 *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://domen/api/cron?job=daily"
 */
import { timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";
import { runFrequentJobs, runDailyJobs, runAllJobs } from "@/services/jobs";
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

export async function GET() {
  return Response.json(
    { error: "Metoda nije dozvoljena. Koristi POST sa zaglavljem Authorization: Bearer <CRON_SECRET>." },
    { status: 405, headers: { Allow: "POST" } },
  );
}

export async function POST(req: Request) {
  try {
    if (!authorized(req)) {
      return Response.json({ error: "Neovlašćen pristup." }, { status: 401 });
    }
    const url = new URL(req.url);
    const job = (url.searchParams.get("job") ?? "all").toLowerCase();
    if (job !== "frequent" && job !== "daily" && job !== "all") {
      return Response.json({ error: "Neispravan job parametar (frequent|daily|all)." }, { status: 400 });
    }
    const results =
      job === "frequent"
        ? await runFrequentJobs()
        : job === "daily"
          ? await runDailyJobs()
          : await runAllJobs();
    return Response.json({ ok: true, job, results, ranAt: new Date().toISOString() });
  } catch (error) {
    return apiError(error);
  }
}
