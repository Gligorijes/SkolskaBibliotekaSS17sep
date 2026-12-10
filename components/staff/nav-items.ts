/**
 * Model leve navigacije osoblja — jedan izvor istine za oba panela.
 *
 * Pravila filtriranja:
 * 1. Samo librarian i admin uopšte dobijaju navigaciju.
 * 2. Grupa sa `adminOnly` se prikazuje isključivo administratoru (ne samo po
 *    dozvoli, jer bibliotekar ima `copies:write` i `users:import`, pa bi mu
 *    „Inventura” i „Uvoz” vodili na stranice koje ga odbijaju).
 * 3. Unutar vidljive grupe stavka se filtrira preko `can(role, permission)`.
 *
 * Ovo je samo UI: server stranice i API rute i dalje rade pravu proveru.
 */
import {
  AlarmClock,
  ArrowDownUp,
  BarChart3,
  CalendarClock,
  CircleHelp,
  ClipboardList,
  Home,
  Info,
  LayoutDashboard,
  LibraryBig,
  MailQuestion,
  ScanLine,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPen,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/db/schema";
import { can, type Permission } from "@/lib/rbac";
import { isStaffRole } from "@/lib/staff-area";

export { isStaffRole };

/** Ključevi brojača koje puni GET /api/staff/badges. */
export type BadgeKey = "overdue" | "pendingProfileRequests" | "openIncidents" | "newDataRequests";

export interface StaffNavItem {
  href: string;
  /** Latinični izvor; prikaz ide kroz display(label, script). */
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  badge?: BadgeKey;
  /** Aktivno samo na tačnoj putanji (npr. /bibliotekar, /admin). */
  exact?: boolean;
}

export interface StaffNavGroup {
  id: "rad" | "administracija" | "javno";
  label: string;
  items: StaffNavItem[];
  adminOnly?: boolean;
}

export const STAFF_NAV_GROUPS: StaffNavGroup[] = [
  {
    id: "rad",
    label: "Bibliotekarski rad",
    items: [
      { href: "/bibliotekar", label: "Pregled", icon: LayoutDashboard, exact: true },
      { href: "/bibliotekar#brze-akcije", label: "Izdaj / vrati", icon: ScanLine, permission: "loan:create" },
      { href: "/bibliotekar/kasnjenja", label: "Kašnjenja", icon: AlarmClock, permission: "loan:read:all", badge: "overdue" },
      { href: "/bibliotekar/zahtevi", label: "Zahtevi za izmenu", icon: UserPen, permission: "users:write", badge: "pendingProfileRequests" },
      { href: "/bibliotekar/korisnici", label: "Korisnici", icon: Users, permission: "users:read:all" },
      { href: "/bibliotekar/knjige", label: "Knjige i fond", icon: LibraryBig, permission: "catalog:write" },
      { href: "/izvestaji", label: "Izveštaji", icon: BarChart3, permission: "reports:read" },
      { href: "/bibliotekar/pomoc", label: "Pomoć", icon: CircleHelp },
    ],
  },
  {
    id: "administracija",
    label: "Administracija",
    adminOnly: true,
    items: [
      { href: "/admin", label: "Pregled administracije", icon: ShieldCheck, exact: true },
      { href: "/admin/godina", label: "Školska godina", icon: CalendarClock, permission: "year:manage" },
      { href: "/admin/podesavanja", label: "Podešavanja", icon: Settings, permission: "settings:read" },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText, permission: "audit:read" },
      { href: "/admin/incidenti", label: "Incidenti", icon: ShieldAlert, permission: "incidents:manage", badge: "openIncidents" },
      { href: "/admin/zahtevi", label: "Zahtevi lica (ZZPL)", icon: MailQuestion, permission: "data:export:all", badge: "newDataRequests" },
      { href: "/admin/uvoz", label: "Uvoz i izvoz", icon: ArrowDownUp, permission: "users:import" },
      { href: "/admin/inventura", label: "Inventura", icon: ClipboardList, permission: "copies:write" },
      { href: "/admin/retencija", label: "Retencija", icon: Trash2, permission: "settings:write" },
    ],
  },
  {
    id: "javno",
    label: "Javni deo",
    items: [
      { href: "/", label: "Početna", icon: Home },
      { href: "/katalog", label: "Katalog", icon: Search },
      { href: "/o-biblioteci", label: "O biblioteci", icon: Info },
    ],
  },
];

/** Vraća grupe i stavke koje data uloga sme da vidi. */
export function visibleStaffNavGroups(role: Role | undefined): StaffNavGroup[] {
  if (!isStaffRole(role)) return [];
  const effectiveRole = role as Role;

  return STAFF_NAV_GROUPS.filter((group) => !group.adminOnly || effectiveRole === "admin")
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || can(effectiveRole, item.permission)),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Aktivna stavka: tačno poklapanje za `exact`, u suprotnom i sve podputanje.
 * Stavke sa hešom (npr. #brze-akcije) nikad nisu „aktivna stranica”.
 */
export function isNavItemActive(href: string, pathname: string | null | undefined, exact?: boolean): boolean {
  if (!pathname || href.includes("#")) return false;
  if (href === "/") return pathname === "/";
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
