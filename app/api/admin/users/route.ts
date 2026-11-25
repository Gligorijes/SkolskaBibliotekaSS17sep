/** POST /api/admin/users – pojedinačna pozivnica za novi nalog (step-up obavezan). */
import { z } from "zod";
import { requireUserWithPermission } from "@/lib/auth";
import { consumeStepUp } from "@/lib/step-up";
import { apiError, stepUpResponse } from "@/lib/api";
import { getEnv } from "@/lib/env";
import { createInvite, OnboardingError } from "@/services/onboarding";
import { sendUserInvite } from "@/services/mail";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { educationalProfiles } from "@/db/schema";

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
