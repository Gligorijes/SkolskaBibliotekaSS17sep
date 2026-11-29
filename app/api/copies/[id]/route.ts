/** PATCH /api/copies/[id] – promena statusa primerka (popravka, izgubljen, otpis). */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { bookCopies, loans, reservations, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { z } from "zod";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { readJsonBody } from "@/lib/http";
import { notifyNextReservation } from "@/services/loans";

const schema = z.object({
  status: z.enum(["available", "loaned", "reserved", "repair", "lost", "discarded"]),
  note: z.string().max(1000).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    if (user.role !== "librarian" && user.role !== "admin") {
      return Response.json({ error: "Nemaš ovlašćenje za izmenu primerka." }, { status: 403 });
    }
    const { id } = await params;
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = schema.safeParse(body.data);
    if (!parsed.success) return Response.json({ error: "Neispravan status." }, { status: 400 });

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(bookCopies)
        .where(eq(bookCopies.id, id))
        .limit(1)
        .for("update");
      if (!existing) return { status: 404 as const, error: "Primerak nije pronađen." };

      // Rezervisani primerak ne sme ručno da se prebaci u „dostupno“ – time bi
      // se izgubila rezervacija. Otkazivanje rezervacije oslobađa primerak.
      if (existing.status === "reserved" && parsed.data.status !== "reserved") {
        return {
          status: 409 as const,
          error: "Primerak je rezervisan. Prvo otkaži rezervaciju.",
        };
      }
      if (parsed.data.status === "available" && existing.status !== "available") {
        const [activeLoan] = await tx
          .select({ id: loans.id })
          .from(loans)
          .where(and(eq(loans.copyId, id), isNull(loans.returnedAt)))
          .limit(1);
        if (activeLoan) {
          return { status: 409 as const, error: "Primerak je još pozajmljen." };
        }
        const [activeReservation] = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(
            and(
              eq(reservations.copyId, id),
              inArray(reservations.status, ["waiting", "ready"]),
            ),
          )
          .limit(1);
        if (activeReservation) {
          return { status: 409 as const, error: "Primerak ima aktivnu rezervaciju." };
        }
      }

      const [updated] = await tx
        .update(bookCopies)
        .set({ status: parsed.data.status, note: parsed.data.note ?? existing.note })
        .where(eq(bookCopies.id, id))
        .returning();
      const xf = clientIp(req);
      await tx.insert(auditLogs).values({
        actorId: user.id,
        action: "copy.status_changed",
        entityType: "copy",
        entityId: id,
        oldValue: { status: existing.status } as never,
        newValue: { status: updated.status } as never,
        ipHash: hashIp(xf),
      });
      return {
        status: 200 as const,
        copy: updated,
        shouldPromote: updated.status === "available" && existing.status !== "available",
      };
    });

    if (result.status !== 200) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    if (result.shouldPromote) await notifyNextReservation(result.copy.bookId);
    return Response.json(result.copy);
  } catch (error) {
    return apiError(error);
  }
}
