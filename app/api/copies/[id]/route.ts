/** PATCH /api/copies/[id] – promena statusa primerka (popravka, izgubljen, otpis). */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookCopies, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { z } from "zod";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";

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
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Neispravan status." }, { status: 400 });
    const [existing] = await db.select().from(bookCopies).where(eq(bookCopies.id, id)).limit(1);
    if (!existing) return Response.json({ error: "Primerak nije pronađen." }, { status: 404 });

    const [updated] = await db
      .update(bookCopies)
      .set({ status: parsed.data.status, note: parsed.data.note ?? existing.note })
      .where(eq(bookCopies.id, id))
      .returning();
    const xf = clientIp(req);
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "copy.status_changed",
      entityType: "copy",
      entityId: id,
      oldValue: { status: existing.status } as never,
      newValue: { status: updated.status } as never,
      ipHash: hashIp(xf),
    });
    return Response.json(updated);
  } catch (error) {
    return apiError(error);
  }
}
