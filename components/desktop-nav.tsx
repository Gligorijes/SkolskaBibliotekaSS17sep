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
  const items: Array<{ href: string; key: TranslationKey; staffOnly?: boolean }> = [...baseItems];
  if (staff) {
    items.push({ href: "/bibliotekar", key: "librarianPanel", staffOnly: true });
    items.push({ href: "/bibliotekar/pomoc", key: "help", staffOnly: true });
  }
  if (role === "admin") {
    items.push({ href: "/admin", key: "adminPanel", staffOnly: true });
  }

  return (
    <nav
      className="-ml-1 flex flex-wrap items-center gap-x-0.5 gap-y-0.5 py-1 md:gap-x-1"
      aria-label={display("Glavna navigacija", script)}
    >
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-touch shrink-0 items-center whitespace-nowrap rounded-xl px-2.5 py-2 text-sm font-medium text-navy-600 transition-all duration-150 ease-out-soft hover:-translate-y-px hover:bg-navy-50 hover:text-navy-900 xl:px-3 dark:text-navy-300 dark:hover:bg-navy-800/80 dark:hover:text-white",
              // Na tabletama (md) samo javne stavke; panel je dostupan preko dugmadi u zaglavlju.
              item.staffOnly && "hidden lg:inline-flex",
              active &&
                "bg-brand-50/90 font-semibold text-brand-700 shadow-[inset_0_-2px_0_0_theme(colors.accent.400)] hover:bg-brand-50 hover:text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/15 dark:hover:text-brand-200",
            )}
          >
            {t(item.key, script)}
          </Link>
        );
      })}
    </nav>
  );
}
