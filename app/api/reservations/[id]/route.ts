/** DELETE /api/reservations/[id] – otkazivanje rezervacije (vlasnik ili osoblje). */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reservations, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { can } from "@/lib/rbac";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const [row] = await db.select().from(reservations).where(eq(reservations.id, id)).limit(1);
    if (!row) return Response.json({ error: "Rezervacija nije pronađena." }, { status: 404 });
    if (row.userId !== user.id && !can(user.role, "reservation:manage")) {
      return Response.json({ error: "Nemaš pristup ovoj rezervaciji." }, { status: 403 });
    }
    await db
      .update(reservations)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(reservations.id, id));
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "reservation.cancelled",
      entityType: "reservation",
      entityId: id,
      oldValue: { status: row.status } as never,
      newValue: { status: "cancelled" } as never,
    });
    return Response.json({ ok: true });
  } catch (error) {
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
