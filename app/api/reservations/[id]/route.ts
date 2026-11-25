/** DELETE /api/reservations/[id] – otkazivanje rezervacije (vlasnik ili osoblje). */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { reservations, bookCopies, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { can } from "@/lib/rbac";
import { notifyNextReservation } from "@/services/loans";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const [row] = await db.select().from(reservations).where(eq(reservations.id, id)).limit(1);
    if (!row) return Response.json({ error: "Rezervacija nije pronađena." }, { status: 404 });
    if (row.userId !== user.id && !can(user.role, "reservation:manage")) {
      return Response.json({ error: "Nemaš pristup ovoj rezervaciji." }, { status: 403 });
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      const [cancelled] = await tx
        .update(reservations)
        .set({ status: "cancelled", cancelledAt: now })
        .where(and(eq(reservations.id, id), isNull(reservations.cancelledAt)))
        .returning({ id: reservations.id });
      if (!cancelled) return;
      if (row.copyId) {
        await tx
          .update(bookCopies)
          .set({ status: "available" })
          .where(eq(bookCopies.id, row.copyId));
      }
      await tx.insert(auditLogs).values({
        actorId: user.id,
        action: "reservation.cancelled",
        entityType: "reservation",
        entityId: id,
        oldValue: { status: row.status } as never,
        newValue: { status: "cancelled" } as never,
      });
    });
    await notifyNextReservation(row.bookId);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
