"use client";

import { usePathname } from "next/navigation";
import type { Role } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import type { StaffArea } from "@/lib/staff-area";
import { isNavItemActive, visibleStaffNavGroups } from "./nav-items";
import { useStaffBadges } from "./staff-badges";
import { StaffDrawer } from "./staff-drawer";
import { StaffNav } from "./staff-nav";

/**
 * Zajednička leva navigacija za /bibliotekar/** i /admin/**.
 * Desktop: sticky traka. Telefon: drawer preko istih podataka.
 */
export function StaffShell({
  role,
  script,
  area,
  children,
}: {
  role: Role;
  script: Script;
  area: StaffArea;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const groups = visibleStaffNavGroups(role);
  const badges = useStaffBadges(true);

  const activeItem = groups.flatMap((group) => group.items).find((item) => isNavItemActive(item.href, pathname, item.exact));
  const currentLabel = display(
    activeItem?.label ?? (area === "admin" ? "Administracija" : "Biblioteka"),
    script,
  );

  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="hidden lg:block print:hidden">
        <div className="sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100vh-var(--header-h)-2rem)] overflow-y-auto rounded-2xl border border-navy-200/70 bg-cream-50/90 p-2.5 shadow-card backdrop-blur-xl dark:border-navy-800 dark:bg-navy-900/90">
          <StaffNav groups={groups} script={script} badges={badges} pathname={pathname} />
        </div>
      </aside>

      {/* Cilj „Preskoči na sadržaj” je kolona sa sadržajem, ne wrapper sa strane. */}
      <div id="glavni-sadrzaj" tabIndex={-1} className="min-w-0 focus-visible:outline-none">
        <StaffDrawer
          groups={groups}
          script={script}
          badges={badges}
          pathname={pathname}
          currentLabel={currentLabel}
        />
        {children}
      </div>
    </div>
  );
}
