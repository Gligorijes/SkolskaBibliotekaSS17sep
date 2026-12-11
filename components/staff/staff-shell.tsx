"use client";

import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import type { Role } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import { isNavItemActive, visibleStaffNavGroups } from "./nav-items";
import { useStaffBadges } from "./staff-badges";
import { StaffDrawer } from "./staff-drawer";
import { StaffNav } from "./staff-nav";
import { PageTransition } from "../page-transition";
import { buttonVariants } from "../ui/button";

/**
 * Zajednička leva navigacija za osoblje. Prikazuje se globalno (svuda) kad je
 * korisnik osoblje, i može se uvući/minimizovati u levu stranu.
 * Desktop: sticky traka. Telefon: drawer preko istih podataka.
 */
export function StaffShell({
  role,
  script,
  children,
}: {
  role: Role;
  script: Script;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const groups = visibleStaffNavGroups(role);
  const badges = useStaffBadges(true);
  const [collapsed, setCollapsed] = useState(false);

  const activeItem = groups.flatMap((group) => group.items).find((item) => isNavItemActive(item.href, pathname, item.exact));
  const currentLabel = display(activeItem?.label ?? "Panel osoblja", script);
  const toggleLabel = display(collapsed ? "Prikaži meni" : "Uvuci meni", script);

  return (
    <div
      className={cn(
        "mx-auto max-w-[96rem] px-4 py-6 sm:py-8 lg:grid lg:items-start lg:gap-6",
        collapsed
          ? "lg:grid-cols-[3.25rem_minmax(0,1fr)]"
          : "lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]",
      )}
    >
      <aside className="hidden lg:block print:hidden">
        <div className="sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100vh-var(--header-h)-2rem)] overflow-y-auto rounded-2xl border border-navy-200/70 bg-cream-50/90 p-2 shadow-card backdrop-blur-xl dark:border-navy-800 dark:bg-navy-900/90">
          <div className={cn("flex items-center", collapsed ? "justify-center" : "justify-between gap-2 px-1 pb-1")}>
            {!collapsed && (
              <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.14em] text-navy-500 dark:text-navy-400">
                {display("Panel osoblja", script)}
              </p>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className={buttonVariants({ variant: "ghost", className: "grid h-10 w-10 shrink-0 place-items-center rounded-xl p-0" })}
              aria-label={toggleLabel}
              aria-expanded={!collapsed}
              aria-controls="staff-side-nav"
              title={toggleLabel}
            >
              {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
            </button>
          </div>
          {!collapsed && (
            <div id="staff-side-nav">
              <StaffNav groups={groups} script={script} badges={badges} pathname={pathname} />
            </div>
          )}
        </div>
      </aside>

      {/* Cilj „Preskoči na sadržaj” je kolona sa sadržajem. */}
      <main id="glavni-sadrzaj" tabIndex={-1} className="min-w-0 focus-visible:outline-none">
        <StaffDrawer
          groups={groups}
          script={script}
          badges={badges}
          pathname={pathname}
          currentLabel={currentLabel}
        />
        <PageTransition>{children}</PageTransition>
      </main>
    </div>
  );
}
