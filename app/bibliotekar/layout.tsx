import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { resolveScript, type Script } from "@/lib/translit";
import { StaffDenied } from "@/components/staff/staff-denied";

/** Layout nosi samo proveru pristupa; okvir (sidebar) je globalan u root layout-u. */
export const dynamic = "force-dynamic";

export default async function BibliotekarLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const user = await getCurrentUser();

  if (!user || (user.role !== "librarian" && user.role !== "admin")) {
    return <StaffDenied script={script} area="bibliotekar" signedIn={Boolean(user)} />;
  }

  return children;
}
