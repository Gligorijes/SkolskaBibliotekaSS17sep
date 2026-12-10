import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { resolveScript, type Script } from "@/lib/translit";
import { StaffShell } from "@/components/staff/staff-shell";
import { StaffDenied } from "@/components/staff/staff-denied";

/** Administracija je dostupna isključivo ulozi `admin`. */
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    return <StaffDenied script={script} area="admin" signedIn={Boolean(user)} />;
  }

  return (
    <StaffShell role={user.role} script={script} area="admin">
      {children}
    </StaffShell>
  );
}
