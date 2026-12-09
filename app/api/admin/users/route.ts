/** POST /api/admin/users – kreiranje naloga (bibliotekar-first, lokalni režim). */
import { z } from "zod";
import { readJsonBody } from "@/lib/http";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { createUserDirect, adminSetPassword, OnboardingError } from "@/services/onboarding";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, educationalProfiles, users } from "@/db/schema";
import { clientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/crypto";

export const runtime = "nodejs";

const createSchema = z.object({
  email: z.string().trim().max(320).optional().or(z.literal("")),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  role: z.enum(["student", "teacher", "librarian", "admin"]),
  grade: z.number().int().min(1).max(4).nullable().optional(),
  department: z.string().trim().max(40).nullable().optional(),
  profileId: z.string().uuid().nullable().optional(),
  memberNumber: z.string().trim().max(32).nullable().optional(),
  password: z.string().max(128).optional().nullable(),
});

const withdrawSchema = z.object({
  action: z.literal("withdraw"),
  userId: z.string().uuid(),
});

const resetPasswordSchema = z.object({
  action: z.literal("reset_password"),
  userId: z.string().uuid(),
  password: z.string().min(1).max(128),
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
    const ipHash = hashIp(clientIp(req) ?? undefined);
    const blocked = stepUpResponse(await consumeStepUp(user, {
      operation: "user.create",
      ipHash,
    }));
    if (blocked) return blocked;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = createSchema.safeParse(bodyResult.data);
    if (!parsed.success) return Response.json({ error: "Proveri unete podatke." }, { status: 400 });

    const { memberNumber, password, ...input } = parsed.data;
    const result = await createUserDirect(
      { ...input, email: input.email ?? "", memberNumber, password: password || null },
      user.role,
      user.id,
    );
    return Response.json({
      ok: true,
      email: result.user.email,
      memberNumber: result.user.memberNumber,
      generatedEmail: result.generatedEmail,
      hasPassword: Boolean(password && password.trim()),
    });
  } catch (error) {
    if (error instanceof OnboardingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}

/** PATCH /api/admin/users – povlačenje naloga ili ručni reset lozinke (step-up). */
export async function PATCH(req: Request) {
  try {
    const actor = await requireUserWithPermission("users:write");
    const ipHash = hashIp(clientIp(req));
    const blocked = stepUpResponse(await consumeStepUp(actor, {
      operation: "user.update",
      ipHash,
    }));
    if (blocked) return blocked;

    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) return bodyResult.response;
    const body = (bodyResult.data ?? {}) as Record<string, unknown>;
    const reset = resetPasswordSchema.safeParse(body);
    if (reset.success) {
      await adminSetPassword(reset.data.userId, reset.data.password, actor.id, actor.role);
      return Response.json({ ok: true, passwordReset: true });
    }

    const parsed = withdrawSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Neispravan zahtev." }, { status: 400 });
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
    const auditIpHash = hashIp(clientIp(req));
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
        ipHash: auditIpHash,
      });
    });

    if (!changed) {
      return Response.json({ error: "Status naloga je izmenjen. Osveži stranicu." }, { status: 409 });
    }
    return Response.json({ ok: true, status: "withdrawn" });
  } catch (error) {
    if (error instanceof OnboardingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return apiError(error);
  }
}
