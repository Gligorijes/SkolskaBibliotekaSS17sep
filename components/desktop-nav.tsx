"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type TranslationKey } from "@/lib/i18n";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import type { Role } from "@/db/schema";

const baseItems: Array<{ href: string; key: TranslationKey }> = [
  { href: "/", key: "home" },
  { href: "/katalog", key: "catalog" },
  { href: "/moje-pozajmice", key: "myLoans" },
  { href: "/rezervacije", key: "reservations" },
  { href: "/o-biblioteci", key: "about" },
];

export function DesktopNav({ script, role }: { script: Script; role?: Role }) {
  const pathname = usePathname();
  const staff = role === "librarian" || role === "admin";
  const items = [...baseItems];
  if (staff) {
    items.push({ href: "/bibliotekar", key: "librarianPanel" });
  }
  if (role === "admin") {
    items.push({ href: "/admin", key: "adminPanel" });
  }

  return (
    <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label={display("Glavna navigacija", script)}>
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative min-h-touch rounded-full px-3.5 py-2 text-sm font-medium text-navy-600 transition duration-200 ease-spring hover:-translate-y-px hover:bg-navy-50 hover:text-navy-900 dark:text-navy-300 dark:hover:bg-navy-800 dark:hover:text-white",
              active &&
                "bg-brand-50 font-semibold text-brand-700 hover:bg-brand-50 hover:text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-200",
            )}
          >
            {t(item.key, script)}
          </Link>
        );
      })}
    </nav>
  );
}
