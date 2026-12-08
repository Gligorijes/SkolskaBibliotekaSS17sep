/**
 * POST /api/reservations – rezervacija zauzetog naslova (red čekanja).
 * GET  /api/reservations – sopstvene/sve rezervacije.
 */
import { and, desc, eq, count, or } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { reservations, books, users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { reservationSchema } from "@/lib/validation";
import { can } from "@/lib/rbac";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "reservation:create")) {
      return Response.json({ error: "Nemaš ovlašćenje za rezervaciju." }, { status: 403 });
    }
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = reservationSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Neispravna rezervacija." }, { status: 400 });
    const { bookId } = parsed.data;

    const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (!book || book.discardedAt) return Response.json({ error: "Knjiga nije dostupna." }, { status: 404 });

    const xf = clientIp(req);
    // Duplikat sprečava parcijalni unique indeks u bazi (ne samo provera u kodu).
    const row = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(
          and(
            eq(reservations.userId, user.id),
            eq(reservations.bookId, bookId),
            or(eq(reservations.status, "waiting"), eq(reservations.status, "ready")),
          ),
        )
        .limit(1);
      if (existing) throw new Error("DUPLICATE_RESERVATION");

      const [created] = await tx
        .insert(reservations)
        .values({ bookId, userId: user.id, status: "waiting" })
        .returning();
      await tx.insert(auditLogs).values({
        actorId: user.id,
        action: "reservation.created",
        entityType: "reservation",
        entityId: created.id,
        newValue: { bookId } as never,
        ipHash: hashIp(xf),
      });
      return created;
    });
    return Response.json(row, { status: 201 });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "DUPLICATE_RESERVATION" || message.includes("reservations_active_user_book_uniq")) {
      return Response.json({ error: "Već imate rezervaciju za ovu knjigu." }, { status: 409 });
    }
    return apiError(error);
  }
}

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);
    const q = listSchema.safeParse(Object.fromEntries(url.searchParams));
    if (!q.success) return Response.json({ error: "Neispravni parametri." }, { status: 400 });

    const where = can(user.role, "reservation:read:all")
      ? undefined
      : eq(reservations.userId, user.id);
    const [{ value: total }] = await db.select({ value: count() }).from(reservations).where(where);
    const rows = await db
      .select({
        reservation: reservations,
        book: books,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName },
      })
      .from(reservations)
      .innerJoin(books, eq(reservations.bookId, books.id))
      .innerJoin(users, eq(reservations.userId, users.id))
      .where(where)
      .orderBy(desc(reservations.reservedAt))
      .limit(q.data.limit)
      .offset((q.data.page - 1) * q.data.limit);
    return Response.json({ items: rows, total, page: q.data.page, pages: Math.ceil(total / q.data.limit) });
  } catch (error) {
    return apiError(error);
  }
}
