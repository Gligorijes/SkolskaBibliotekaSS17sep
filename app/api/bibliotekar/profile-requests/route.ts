/**
 * /api/bibliotekar/profile-requests – pregled i odluka o zahtevima za izmenu
 * ličnih podataka. Odluka traži step-up i upisuje se u audit log; izmena
 * podataka se primenjuje isključivo pri odobrenju.
 */
import { desc, eq } from "drizzle-orm";
import { readJsonBody } from "@/lib/http";
import { db } from "@/db";
import { auditLogs, profileChangeRequests, users, type User } from "@/db/schema";
import { requireUserWithPermission } from "@/lib/auth";
import { apiError, forbid, stepUpResponse } from "@/lib/api";
import { hashIp } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { consumeStepUp } from "@/lib/step-up";
import { parseChanges } from "@/lib/profile-change";
import { profileRequestDecisionSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireUserWithPermission("users:read:all");
    const items = await db
      .select({
        request: profileChangeRequests,
        user: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
          memberNumber: users.memberNumber,
          role: users.role,
          grade: users.grade,
          department: users.department,
        },
      })
      .from(profileChangeRequests)
      .innerJoin(users, eq(profileChangeRequests.userId, users.id))
      .orderBy(desc(profileChangeRequests.createdAt))
      .limit(100);
    return Response.json({ items });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const reviewer = await requireUserWithPermission("users:write");
    const blocked = stepUpResponse(await consumeStepUp(reviewer));
    if (blocked) return blocked;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = profileRequestDecisionSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json({ error: "Nevažeća odluka." }, { status: 400 });
    }
    const { id, decision, decisionNote } = parsed.data;

    const [row] = await db
      .select()
      .from(profileChangeRequests)
      .where(eq(profileChangeRequests.id, id))
      .limit(1);
    if (!row) return Response.json({ error: "Zahtev nije pronađen." }, { status: 404 });
    if (row.status !== "pending") {
      return Response.json({ error: "O zahtevu je već odlučeno." }, { status: 409 });
    }
    if (row.userId === reviewer.id) {
      return forbid("Svoj zahtev ne možete sami da odobrite.");
    }

    const changes = parseChanges(row.changes);
    if (decision === "approved" && !changes) {
      return Response.json({ error: "Zahtev sadrži nevažeće izmene." }, { status: 400 });
    }

    const [subject] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
    if (!subject) return Response.json({ error: "Korisnik nije pronađen." }, { status: 404 });

    const before: Partial<Pick<User, "firstName" | "lastName" | "grade" | "department">> = {};
    const update: Partial<Pick<User, "firstName" | "lastName" | "grade" | "department">> = {};
    if (decision === "approved" && changes) {
      if (changes.firstName !== undefined) {
        before.firstName = subject.firstName;
        update.firstName = String(changes.firstName);
      }
      if (changes.lastName !== undefined) {
        before.lastName = subject.lastName;
        update.lastName = String(changes.lastName);
      }
      if (changes.grade !== undefined) {
        before.grade = subject.grade;
        update.grade = typeof changes.grade === "number" ? changes.grade : null;
      }
      if (changes.department !== undefined) {
        before.department = subject.department;
        update.department = changes.department === null ? null : String(changes.department);
      }
    }

    const ipHash = hashIp(clientIp(req) ?? undefined);
    await db.transaction(async (tx) => {
      if (decision === "approved") {
        await tx
          .update(users)
          .set({ ...update, updatedAt: new Date() })
          .where(eq(users.id, subject.id));
      }
      await tx
        .update(profileChangeRequests)
        .set({
          status: decision,
          decidedAt: new Date(),
          decidedBy: reviewer.id,
          decisionNote: decisionNote || null,
        })
        .where(eq(profileChangeRequests.id, row.id));
      await tx.insert(auditLogs).values({
        actorId: reviewer.id,
        action: decision === "approved" ? "profile_change.approved" : "profile_change.rejected",
        entityType: "profile_change_request",
        entityId: row.id,
        // Ne upisujemo lične podatke u append-only audit log – samo imena polja.
        oldValue: decision === "approved" ? ({ fields: Object.keys(before ?? {}) } as never) : null,
        newValue: decision === "approved"
          ? ({ fields: Object.keys(changes ?? {}) } as never)
          : ({ hasNote: Boolean(decisionNote) } as never),
        ipHash,
      });
    });

    return Response.json({ ok: true, status: decision });
  } catch (error) {
    return apiError(error);
  }
}
