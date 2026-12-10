"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { BadgeKey } from "./nav-items";

export type StaffBadges = Partial<Record<BadgeKey, number>>;

/**
 * Brojači se osvežavaju pri svakoj promeni rute.
 * Layout se ne re-renderuje pri klijentskoj navigaciji, pa podatke vučemo ovde.
 */
export function useStaffBadges(enabled: boolean): StaffBadges {
  const pathname = usePathname();
  const [badges, setBadges] = useState<StaffBadges>({});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    fetch("/api/staff/badges", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: StaffBadges | null) => {
        if (!cancelled && data) setBadges(data);
      })
      .catch(() => {
        // Brojači su dekorativni — bez njih navigacija i dalje radi.
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, enabled]);

  return badges;
}

/** Bedž se prikazuje samo kada ima šta da prijavi. */
export function StaffBadge({ value, tone }: { value: number | undefined; tone: "warning" | "info" }) {
  if (!value || value <= 0) return null;
  return (
    <span
      className={cn("badge ml-auto shrink-0 tabular-nums", tone === "warning" ? "badge-warning" : "badge-info")}
      aria-label={`${value}`}
    >
      {value > 99 ? "99+" : value}
    </span>
  );
}
