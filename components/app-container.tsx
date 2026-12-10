"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isStaffArea } from "@/lib/staff-area";

/**
 * Kontejner zaglavlja i podnožja iste širine kao `<main>`.
 * Na staff panelima sadržaj je širi (96rem), pa se ivice poravnavaju sa trakom.
 */
export function AppContainer({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const staff = isStaffArea(usePathname());

  return (
    <div className={cn("mx-auto w-full", staff ? "max-w-[96rem]" : "max-w-7xl", className)}>
      {children}
    </div>
  );
}
