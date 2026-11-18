"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type TranslationKey } from "@/lib/i18n";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

const navItems: Array<{ href: string; key: TranslationKey }> = [
  { href: "/", key: "home" },
  { href: "/katalog", key: "catalog" },
  { href: "/moje-pozajmice", key: "myLoans" },
  { href: "/rezervacije", key: "reservations" },
  { href: "/o-biblioteci", key: "about" },
];

export function DesktopNav({ script }: { script: Script }) {
  const pathname = usePathname();
  return (
    <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label={display("Glavna navigacija", script)}>
      {navItems.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "min-h-touch rounded-lg px-3 py-2 text-sm font-medium hover:bg-school-50 dark:hover:bg-slate-800",
              active && "bg-school-50 font-semibold text-school-800 dark:bg-slate-800 dark:text-school-300",
            )}
          >
            {t(item.key, script)}
          </Link>
        );
      })}
    </nav>
  );
}
