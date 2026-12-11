"use client";

import Link from "next/link";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import { StaffBadge, type StaffBadges } from "./staff-badges";
import { isNavItemActive, type StaffNavGroup, type BadgeKey } from "./nav-items";

const WARNING_BADGES: BadgeKey[] = ["overdue", "openIncidents"];

export function StaffNav({
  id,
  groups,
  script,
  badges,
  pathname,
  onNavigate,
}: {
  id?: string;
  groups: StaffNavGroup[];
  script: Script;
  badges: StaffBadges;
  pathname: string | null;
  onNavigate?: () => void;
}) {
  return (
    <nav id={id} aria-label={display("Navigacija osoblja", script)}>
      {groups.map((group, index) => (
        <div key={group.id}>
          {index > 0 && <div className="rule my-2" aria-hidden />}
          <p className="eyebrow px-3 pb-1 pt-3">{display(group.label, script)}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isNavItemActive(item.href, pathname, item.exact);
              const Icon = item.icon;
              const count = item.badge ? badges[item.badge] : undefined;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                    className={cn(
                      "flex min-h-touch items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150",
                      active
                        ? "bg-brand-50/90 font-semibold text-brand-700 shadow-[inset_3px_0_0_0_theme(colors.accent.400)] dark:bg-brand-500/15 dark:text-brand-300"
                        : "text-navy-600 hover:bg-navy-50 hover:text-navy-900 dark:text-navy-300 dark:hover:bg-navy-800 dark:hover:text-white",
                    )}
                  >
                    <Icon size={18} strokeWidth={active ? 2.2 : 1.9} aria-hidden className="shrink-0" />
                    <span className="min-w-0 truncate">{display(item.label, script)}</span>
                    {item.badge && (
                      <StaffBadge
                        value={count}
                        tone={WARNING_BADGES.includes(item.badge) ? "warning" : "info"}
                        label={display(item.label, script)}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
