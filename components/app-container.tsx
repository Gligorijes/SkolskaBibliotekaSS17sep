"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isStaffArea, isStaffRole } from "@/lib/staff-area";
import type { Role } from "@/db/schema";

/**
 * Kontejner zaglavlja i podnožja: isti max-width kao sadržaj.
 * Za osoblje (role) širi je svuda (da se poravna sa staff shell-om).
 */
export function AppContainer({
  children,
  className,
  wide,
  role,
}: {
  children: React.ReactNode;
  className?: string;
  wide?: boolean;
  role?: Role;
}) {
  const pathname = usePathname();
  const isWide = wide ?? (isStaffRole(role) || isStaffArea(pathname));

  return (
    <div className={cn("mx-auto w-full", isWide ? "max-w-[96rem]" : "max-w-7xl", className)}>
      {children}
    </div>
  );
}
