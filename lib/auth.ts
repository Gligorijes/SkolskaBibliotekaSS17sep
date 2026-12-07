/**
 * Server-side autentikacija i autorizacija.
 * Svaka ruta poziva `requireAuth` / `requirePermission` – nikad samo UI provera.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, settings, type User } from "@/db/schema";
import { getAccessToken } from "./cookies";
import { verifyAccessToken } from "./jwt";
import { isSessionActive } from "./session";
import { can, requirePermission, type Permission } from "./rbac";
import { getEnv } from "./env";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/** Vraća trenutnog korisnika na osnovu access tokena ili null. */
export async function getCurrentUser(): Promise<User | null> {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const payload = await verifyAccessToken(token);
    // Access token po važenju proverava i sesiju – odjava/rotacija stupa na snagu odmah.
    if (!(await isSessionActive(payload.sessionId, payload.sub))) return null;
    const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
    if (!user || !user.isActive) return null;
    return user;
  } catch {
    return null;
  }
}

export interface AuthGuardOptions {
  /** Dozvoli rutama za otključavanje/odjavu da rade i u read-only režimu. */
  allowWhenLocked?: boolean;
  /** Dozvoli promenu lozinke i prikaz sopstvenih podataka pre promene lozinke. */
  allowWithoutPasswordChange?: boolean;
  /** Samo za tok uključivanja 2FA, step-up i pomoćne rute (me/logout). */
  allowWithoutTwoFactor?: boolean;
}

/** Provera da li je sistem zaključan (read-only režim). */
export async function isSystemLocked(): Promise<boolean> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "system_locked")).limit(1);
  return row?.value === true;
}

/** Obavezna prijava. Baca AuthError(401/403/423/503). */
export async function requireAuth(options: AuthGuardOptions = {}): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Morate se prijaviti.", 401);
  if (user.mustChangePassword && !options.allowWithoutPasswordChange) {
    throw new AuthError("Pre korišćenja naloga morate promeniti privremenu lozinku.", 423);
  }
  // 2FA je obavezna za bibliotekare/administratore kada je uključen strogi režim.
  // Single-machine/lokalni režim (podrazumevano): ALLOW_STAFF_WITHOUT_2FA=true -> dozvoljeno bez 2FA.
  // Javni/online režim: ALLOW_STAFF_WITHOUT_2FA=false -> osoblje mora imati 2FA.
  const env = getEnv();
  const privileged = user.role === "librarian" || user.role === "admin";
  if (
    privileged &&
    !user.twoFactorEnabled &&
    !options.allowWithoutTwoFactor &&
    !env.ALLOW_STAFF_WITHOUT_2FA
  ) {
    throw new AuthError(
      "Pre rada morate uključiti dvofaktorsku autentikaciju na stranici /dvofaktorska.",
      403,
    );
  }
  if (!options.allowWhenLocked && (await isSystemLocked())) {
    throw new AuthError("Sistem je privremeno zaključan. Pokušaj ponovo kasnije.", 503);
  }
  return user;
}

/** Obavezna prijava + dozvola. Baca AuthError(401/403/423/503). */
export async function requireUserWithPermission(
  permission: Permission,
  options: AuthGuardOptions = {},
): Promise<User> {
  const user = await requireAuth(options);
  if (!can(user.role, permission)) throw new AuthError("Nemaš ovlašćenje za ovu radnju.", 403);
  return user;
}

export { requirePermission };
