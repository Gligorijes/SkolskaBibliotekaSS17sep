import { resolveScript } from "@/lib/translit";
/**
 * Server-side zaštita administratorskih stranica.
 * RBAC se uvek proverava i na serveru, ne samo u klijentskom UI-ju.
 */
import { cookies } from "next/headers";
import type { User } from "@/db/schema";
import { getCurrentUser } from "./auth";
import { can, type Permission } from "./rbac";
import type { Script } from "./translit";

export interface AdminPageContext {
  user: User;
  script: Script;
}

/** Pismo iz kolačića za server stranice (koristi se i za poruke o zabrani pristupa). */
export async function pageScript(): Promise<Script> {
  const store = await cookies();
  return resolveScript(store.get("sb_script")?.value);
}

/** Vraća kontekst samo za administratorsku ulogu (i opcionu dozvolu). */
export async function requireAdminPage(permission?: Permission): Promise<AdminPageContext | null> {
  const script = await pageScript();
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return null;
  if (permission && !can(user.role, permission)) return null;
  return { user, script };
}
