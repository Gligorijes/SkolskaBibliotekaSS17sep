/**
 * /api/profile/change-request – korisnik podnosi zahtev za izmenu ličnih podataka.
 * Zahtev se evidentira i čeka odobrenje bibliotekara; podaci se ovde ne menjaju.
 */
import { and, desc, eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { auditLogs, profileChangeRequests } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { rateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { diffProfile } from "@/lib/profile-change";
import { profileChangeRequestSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await requireAuth();
    const items = await db
      .select()
      .from(profileChangeRequests)
      .where(eq(profileChangeRequests.userId, user.id))
      .orderBy(desc(profileChangeRequests.createdAt))
      .limit(30);
    return Response.json({ items });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const limited = rateLimitResponse(rateLimit(`profile-request:${user.id}`, 5, 15 * 60_000));
    if (limited) return limited;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = profileChangeRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json({ error: "Proverite unete podatke." }, { status: 400 });
    }
    const { note, ...values } = parsed.data;
    const next = { ...values, department: values.department?.trim() || null };
    const changes = diffProfile(user, next);
    if (Object.keys(changes).length === 0) {
      return Response.json({ error: "Nema izmena u odnosu na trenutne podatke." }, { status: 400 });
    }

    const [pending] = await db
      .select({ id: profileChangeRequests.id })
      .from(profileChangeRequests)
      .where(and(
        eq(profileChangeRequests.userId, user.id),
        eq(profileChangeRequests.status, "pending"),
      ))
      .limit(1);
    if (pending) {
      return Response.json({ error: "Već imate zahtev koji čeka odobrenje." }, { status: 409 });
    }

    const [row] = await db
      .insert(profileChangeRequests)
      .values({
        userId: user.id,
        changes: changes as never,
        note: note || null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: user.id,
      action: "profile_change_requested",
      entityType: "profile_change_request",
      entityId: row.id,
      newValue: { fields: Object.keys(changes) } as never,
    });

    return Response.json(row, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
