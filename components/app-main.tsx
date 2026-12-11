"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isStaffArea } from "@/lib/staff-area";
import { PageTransition } from "./page-transition";

/**
 * <main> mora da zna da li je staff panel i na klijentskoj navigaciji
 * (layout se ne re-renderuje), pa se putanja čita ovde.
 * Na panelima je sadržaj širi (96rem); skip-link cilja kolonu sadržaja koju postavlja StaffShell.
 * `id="glavni-sadrzaj"` postoji uvek, na svakoj stranici (uključujući /prijava i /offline).
 */
export function AppMain({ children }: { children: React.ReactNode }) {
  const staff = isStaffArea(usePathname());

  return (
    <main
      id="glavni-sadrzaj"
      tabIndex={-1}
      className={cn("mx-auto px-4 py-6 sm:py-8", staff ? "max-w-[96rem]" : "max-w-7xl")}
    >
      <PageTransition>{children}</PageTransition>
    </main>
  );
}
