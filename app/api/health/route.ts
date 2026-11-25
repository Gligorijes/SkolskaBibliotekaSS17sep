/** GET /api/health – brza provera da li aplikacija i baza odgovaraju. */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  // Zaglavlje korisnika nikad se ne reflektuje sirovo (ograničeno i Validirano).
  const rawId = request.headers.get("x-request-id");
  const requestId = rawId && /^[A-Za-z0-9_-]{1,64}$/.test(rawId) ? rawId : "local";
  const started = Date.now();

  try {
    await db.execute(sql`select 1`);
    return Response.json(
      {
        status: "ok",
        service: "skolska-biblioteka",
        time: new Date().toISOString(),
        requestId,
        latencyMs: Date.now() - started,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    // Detalji greške ostaju samo u server logu.
    logger.error("health.db_failed", {
      requestId,
      message: error instanceof Error ? error.message : "nepoznata greška",
    });
    return Response.json(
      {
        status: "degraded",
        service: "skolska-biblioteka",
        time: new Date().toISOString(),
        requestId,
        latencyMs: Date.now() - started,
      },
      { status: 503, headers: NO_STORE },
    );
  }
}
