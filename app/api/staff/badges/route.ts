/**
 * GET /api/staff/badges — brojači za levu navigaciju osoblja.
 * Staff-only; admin dobija i administracijske brojače.
 */
import { and, count, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { dataRequests, incidents, loans, profileChangeRequests } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { isStaffRole } from "@/lib/staff-area";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Kratak keš da klik kroz meni ne pravi 6 upita svaki put. */
const TTL_MS = 30_000;
const cache = new Map<string, { expiresAt: number; data: Record<string, number> }>();

export async function GET() {
  try {
    const user = await requireAuth();
    if (!isStaffRole(user.role)) {
      return Response.json({ error: "Navigacija osoblja je dostupna samo osoblju." }, { status: 403 });
    }

    const cached = cache.get(user.role);
    if (cached && cached.expiresAt > Date.now()) {
      return Response.json(cached.data);
    }

    const now = new Date();
    const [overdue, pendingProfiles] = await Promise.all([
      db.select({ n: count() }).from(loans).where(and(isNull(loans.returnedAt), lt(loans.dueAt, now))),
      db.select({ n: count() }).from(profileChangeRequests).where(eq(profileChangeRequests.status, "pending")),
    ]);

    const data: Record<string, number> = {
      overdue: overdue[0]?.n ?? 0,
      pendingProfileRequests: pendingProfiles[0]?.n ?? 0,
    };

    if (user.role === "admin") {
      const [openIncidents, newRequests] = await Promise.all([
        db.select({ n: count() }).from(incidents).where(eq(incidents.status, "open")),
        db.select({ n: count() }).from(dataRequests).where(eq(dataRequests.status, "received")),
      ]);
      data.openIncidents = openIncidents[0]?.n ?? 0;
      data.newDataRequests = newRequests[0]?.n ?? 0;
    }

    cache.set(user.role, { expiresAt: Date.now() + TTL_MS, data });
    return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
