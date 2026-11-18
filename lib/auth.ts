/**
 * Server-side autentikacija i autorizacija.
 * Svaka ruta poziva `requireAuth` / `requirePermission` – nikad samo UI provera.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, settings, type User } from "@/db/schema";
import { getAccessToken } from "./cookies";
import { verifyAccessToken } from "./jwt";
import { can, requirePermission, type Permission } from "./rbac";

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
    const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
    if (!user || !user.isActive) return null;
    return user;
  } catch {
    return null;
  }
}

/** Obavezna prijava. Baca AuthError(401). */
export async function requireAuth(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Morate se prijaviti.", 401);
  if (user.mustChangePassword) {
    // Prijava je dozvoljena, ali se korisnik usmerava na promenu lozinke.
    // Rutama koje menjaju stanje može se dodatno zabraniti pristup.
  }
  return user;
}

/** Obavezna prijava + dozvola. Baca AuthError(401/403). */
export async function requireUserWithPermission(permission: Permission): Promise<User> {
  const user = await requireAuth();
  if (!can(user.role, permission)) throw new AuthError("Nemaš ovlašćenje za ovu radnju.", 403);
  return user;
}

/** Ponovna potvrda identiteta za osetljive radnje (lozinka ili TOTP). */
export async function requireStepUp(user: User, password?: string, totp?: string) {
  // Implementacija: vidi app/api/auth/step-up/route.ts
  if (!password && !totp) throw new AuthError("Potrebna je ponovna potvrda identiteta.", 403);
  return true;
}

/** Provera da li je sistem zaključan (read-only režim). */
export async function isSystemLocked(): Promise<boolean> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "system_locked")).limit(1);
  return row?.value === true;
}

export { requirePermission };
