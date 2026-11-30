/** DELETE /api/reservations/[id] – otkazivanje rezervacije (vlasnik ili osoblje). */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { reservations, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { can } from "@/lib/rbac";
import { notifyNextReservation, releaseHeldCopy } from "@/services/loans";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await params;

    const result = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.id, id))
        .limit(1)
        .for("update");
      if (!row) return { status: 404 as const, error: "Rezervacija nije pronađena." };
      if (row.userId !== user.id && !can(user.role, "reservation:manage")) {
        return { status: 403 as const, error: "Nemaš pristup ovoj rezervaciji." };
      }

      const now = new Date();
      const [cancelled] = await tx
        .update(reservations)
        .set({ status: "cancelled", cancelledAt: now, closedAt: now })
        .where(and(eq(reservations.id, id), isNull(reservations.cancelledAt)))
        .returning({ id: reservations.id, bookId: reservations.bookId, copyId: reservations.copyId });
      if (!cancelled) return { status: 409 as const, error: "Rezervacija je već otkazana." };

      if (cancelled.copyId) {
        await releaseHeldCopy(tx, cancelled.copyId, cancelled.id);
      }
      await tx.insert(auditLogs).values({
        actorId: user.id,
        action: "reservation.cancelled",
        entityType: "reservation",
        entityId: id,
        oldValue: { status: row.status } as never,
        newValue: { status: "cancelled" } as never,
      });
      return { status: 200 as const, bookId: cancelled.bookId };
    });

    if (result.status !== 200) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    await notifyNextReservation(result.bookId);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
