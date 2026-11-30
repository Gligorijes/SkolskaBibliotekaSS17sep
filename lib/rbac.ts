/**
 * Centralizovani RBAC modul (zabrani po defaultu).
 * Koristi se na SVAKOj API ruti i server akciji – nikad samo u UI-ju.
 */
import type { Role } from "@/db/schema";

export type Permission =
  | "catalog:read"
  | "catalog:write"
  | "catalog:purge"
  | "copies:write"
  | "loan:create"
  | "loan:return"
  | "loan:read:own"
  | "loan:read:all"
  | "reservation:create"
  | "reservation:read:own"
  | "reservation:read:all"
  | "reservation:manage"
  | "suggestion:create"
  | "suggestion:read:own"
  | "suggestion:manage"
  | "users:read:all"
  | "users:write"
  | "users:import"
  | "readinglist:read:own"
  | "readinglist:manage"
  | "reports:read"
  | "settings:read"
  | "settings:write"
  | "audit:read"
  | "year:manage"
  | "incidents:manage"
  | "data:export:all"
  | "system:lock";

/** Matrica uloga → dozvole. Admin nasleđuje sve. */
const rolePermissions: Record<Role, ReadonlySet<Permission>> = {
  student: new Set<Permission>([
    "catalog:read",
    "loan:create",
    "loan:read:own",
    "reservation:create",
    "reservation:read:own",
    "suggestion:create",
    "suggestion:read:own",
    "readinglist:read:own",
  ]),
  teacher: new Set<Permission>([
    "catalog:read",
    "loan:create",
    "loan:read:own",
    "reservation:create",
    "reservation:read:own",
    "suggestion:create",
    "suggestion:read:own",
    "readinglist:read:own",
    "readinglist:manage", // preporuka lektire
  ]),
  librarian: new Set<Permission>([
    "catalog:read",
    "catalog:write",
    "copies:write",
    "loan:create",
    "loan:return",
    "loan:read:all",
    "reservation:read:all",
    "reservation:manage",
    "suggestion:manage",
    "users:read:all",
    "users:write",
    "users:import",
    "readinglist:manage",
    "reports:read",
  ]),
  admin: new Set<Permission>([
    "catalog:read",
    "catalog:write",
    "catalog:purge",
    "copies:write",
    "loan:create",
    "loan:return",
    "loan:read:all",
    "reservation:read:all",
    "reservation:manage",
    "suggestion:manage",
    "users:read:all",
    "users:write",
    "users:import",
    "readinglist:manage",
    "reports:read",
    "settings:read",
    "settings:write",
    "audit:read",
    "year:manage",
    "incidents:manage",
    "data:export:all",
    "system:lock",
  ]),
};

export function can(role: Role | undefined, permission: Permission): boolean {
  if (!role) return false;
  return rolePermissions[role]?.has(permission) ?? false;
}

export function requirePermission(role: Role | undefined, permission: Permission): void {
  if (!can(role, permission)) {
    const err = new Error("Nemaš ovlašćenje za ovu radnju.") as Error & { status: number };
    err.status = 403;
    throw err;
  }
}

/**
 * Izdavanje tuđoj članskoj kartici sme samo osoblje koje ima uvid u korisnike.
 * Učenici i nastavnici imaju `loan:create` isključivo za samopozajmicu.
 */
export function canIssueLoansForOthers(role: Role | undefined): boolean {
  return can(role, "loan:create") && can(role, "users:read:all");
}

/** Da li osoblje sme da vidi tuđi profil (uz obavezan audit zapis). */
export function canViewOthers(role: Role): boolean {
  return role === "librarian" || role === "admin";
}

/** Nastavnici i razredne starešine vide SAMO status kašnjenja, ne istoriju. */
export function canViewFullHistory(viewerRole: Role, ownerId: string, viewerId: string): boolean {
  return viewerId === ownerId || viewerRole === "librarian" || viewerRole === "admin";
}
