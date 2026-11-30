/** GET /api/auth/me – podaci o prijavljenom korisniku. */
import { requireAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";

export async function GET() {
  try {
    const user = await requireAuth({
      allowWhenLocked: true,
      allowWithoutPasswordChange: true,
      allowWithoutTwoFactor: true,
    });
    return Response.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        grade: user.grade,
        department: user.department,
        memberNumber: user.memberNumber,
        profileId: user.profileId,
        mustChangePassword: user.mustChangePassword,
        twoFactorEnabled: user.twoFactorEnabled,
        newBookEmailConsent: user.newBookEmailConsent,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
