/**
 * POST /api/reservations – rezervacija zauzetog naslova (red čekanja).
 * GET  /api/reservations – sopstvene/sve rezervacije.
 */
import { and, desc, eq, count, or, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { reservations, books, bookCopies, users, auditLogs } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { reservationSchema } from "@/lib/validation";
import { can } from "@/lib/rbac";
import { hashIp } from "@/lib/crypto";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!can(user.role, "reservation:create")) {
      return Response.json({ error: "Nemaš ovlašćenje za rezervaciju." }, { status: 403 });
    }
    const parsed = reservationSchema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Neispravna rezervacija." }, { status: 400 });
    const { bookId } = parsed.data;

    const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    if (!book || book.discardedAt) return Response.json({ error: "Knjiga nije dostupna." }, { status: 404 });

    // Ne dozvoli duplu aktivnu rezervaciju istog naslova.
    const [existing] = await db
      .select()
      .from(reservations)
      .where(
        and(
          eq(reservations.userId, user.id),
          eq(reservations.bookId, bookId),
          or(eq(reservations.status, "waiting"), eq(reservations.status, "ready")),
        ),
      )
      .limit(1);
    if (existing) return Response.json({ error: "Već imate rezervaciju za ovu knjigu." }, { status: 409 });

    const [row] = await db
      .insert(reservations)
      .values({ bookId, userId: user.id, status: "waiting" })
      .returning();
    const xf = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "reservation.created",
      entityType: "reservation",
      entityId: row.id,
      newValue: { bookId } as never,
      ipHash: hashIp(xf),
    });
    return Response.json(row, { status: 201 });
  } catch (error) {
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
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
    const status = (error as Error & { status?: number }).status ?? 500;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
