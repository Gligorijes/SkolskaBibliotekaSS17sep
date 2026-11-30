/** POST /api/admin/users – pojedinačna pozivnica za novi nalog (step-up obavezan). */
import { z } from "zod";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { createInvite, OnboardingError } from "@/services/onboarding";
import { sendUserInvite } from "@/services/mail";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, educationalProfiles, users } from "@/db/schema";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

const inviteSchema = z.object({
  email: z.string().email().max(320),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  role: z.enum(["student", "teacher", "librarian", "admin"]),
  grade: z.number().int().min(1).max(4).nullable().optional(),
  department: z.string().trim().max(40).nullable().optional(),
  profileId: z.string().uuid().nullable().optional(),
  memberNumber: z.string().trim().max(32).nullable().optional(),
});

/** Povlačenje naloga učenika/nastavnika koji je napustio školu. */
const withdrawSchema = z.object({
  action: z.literal("withdraw"),
  userId: z.string().uuid(),
});

export async function GET() {
  try {
    await requireUserWithPermission("users:read:all");
    const profiles = await db
      .select({ id: educationalProfiles.id, name: educationalProfiles.name })
      .from(educationalProfiles)
      .orderBy(desc(educationalProfiles.name));
    return Response.json({ profiles });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUserWithPermission("users:write");
    const blocked = stepUpResponse(await consumeStepUp(user));
    if (blocked) return blocked;

    const parsed = inviteSchema.safeParse(await req.json());
    if (!parsed.success) return Response.json({ error: "Proveri unete podatke." }, { status: 400 });

    const { memberNumber, ...input } = parsed.data;
    const result = await createInvite(
      { ...input, memberNumber },
      user.role,
      user.id,
    );
    const link = `${getEnv().APP_URL.replace(/\/$/, "")}/promena-lozinke?token=${encodeURIComponent(result.token)}`;
    await sendUserInvite(result.user.email, `${result.user.firstName} ${result.user.lastName}`, link);
    return Response.json({
      ok: true,
      email: result.user.email,
      memberNumber: result.user.memberNumber,
      // Link se vraće u odgovoru samo u razvoju; u produkciji ide e-mailom.
      inviteLink: process.env.NODE_ENV === "production" ? undefined : link,
    });
  } catch (error) {
    if (error instanceof OnboardingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}

/** PATCH /api/admin/users – povlačenje naloga (`withdrawn`, step-up obavezan). */
export async function PATCH(req: Request) {
  try {
    const actor = await requireUserWithPermission("users:write");
    const blocked = stepUpResponse(await consumeStepUp(actor));
    if (blocked) return blocked;

    const parsed = withdrawSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return Response.json({ error: "Neispravan zahtev za povlačenje naloga." }, { status: 400 });
    }
    const { userId } = parsed.data;
    if (userId === actor.id) {
      return Response.json({ error: "Ne možete povući sopstveni nalog." }, { status: 409 });
    }

    const [subject] = await db
      .select({
        id: users.id,
        role: users.role,
        accountStatus: users.accountStatus,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!subject) return Response.json({ error: "Korisnik nije pronađen." }, { status: 404 });
    if (subject.role === "admin" || subject.role === "librarian" || subject.role === "teacher") {
      return Response.json({ error: "Nalozi zaposlenih se ne mogu povući." }, { status: 409 });
    }
    if (subject.accountStatus === "withdrawn" || subject.accountStatus === "anonymized") {
      return Response.json({ ok: true, status: subject.accountStatus, already: true });
    }

    const now = new Date();
    const ipHash = hashIp(clientIp(req));
    let changed = false;
    await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(users)
        .set({
          accountStatus: "withdrawn",
          withdrawnAt: now,
          isActive: false,
          updatedAt: now,
        })
        .where(and(eq(users.id, userId), ne(users.accountStatus, "anonymized")))
        .returning({ id: users.id });
      if (!updated) return;
      changed = true;
      await tx.insert(auditLogs).values({
        actorId: actor.id,
        action: "user.withdrawn",
        entityType: "user",
        entityId: userId,
        oldValue: { accountStatus: subject.accountStatus, isActive: subject.isActive } as never,
        newValue: { accountStatus: "withdrawn", isActive: false } as never,
        ipHash,
      });
    });

    if (!changed) {
      return Response.json({ error: "Status naloga je izmenjen. Osvježi stranicu." }, { status: 409 });
    }
    return Response.json({ ok: true, status: "withdrawn" });
  } catch (error) {
    return apiError(error);
  }
}
