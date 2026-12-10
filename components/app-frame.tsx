"use client";

import { isStaffRole } from "@/lib/staff-area";
import type { Role } from "@/db/schema";
import type { Script } from "@/lib/translit";
import { AppMain } from "./app-main";
import { ErrorBoundary } from "./error-boundary";
import { StaffShell } from "./staff/staff-shell";

/**
 * Globalni layout sadržaja: za osoblje (na bilo kojoj stranici) prikazuje
 * levi staff meni + sadržaj; za ostale običan main. Tako se meni ne gubi
 * kada osoblje ode na javne stranice, a gornji nav ostaje isti svuda.
 */
export function AppFrame({
  role,
  script,
  children,
}: {
  role?: Role;
  script: Script;
  children: React.ReactNode;
}) {
  const staff = isStaffRole(role);

  // ErrorBoundary hvata klijentske JS greške unutar stranice (npr. SearchBar,
  // QuickLoan, QuickReserve) i prikazuje user-friendly card umesto praznog ekrana.
  if (!staff) {
    return (
      <AppMain>
        <ErrorBoundary>{children}</ErrorBoundary>
      </AppMain>
    );
  }

  return (
    <StaffShell role={role as Role} script={script}>
      <ErrorBoundary>{children}</ErrorBoundary>
    </StaffShell>
  );
}
