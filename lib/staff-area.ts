/**
 * Detekcija staff panela na osnovu putanje.
 * Bez zavisnosti od React-a ili baze – koristi se i u klijentskim komponentama
 * (širina sadržaja, skip-link) i u modelu navigacije.
 */
import type { Role } from "@/db/schema";

export type StaffArea = "bibliotekar" | "admin";

export function isStaffRole(role: Role | undefined | null): boolean {
  return role === "librarian" || role === "admin";
}

export function isStaffArea(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return (
    pathname === "/bibliotekar" ||
    pathname.startsWith("/bibliotekar/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  );
}
