"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, BookOpen, CalendarClock, User, BookUp, LayoutDashboard } from "lucide-react";
import type { Role } from "@/db/schema";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/** Donja navigacija na telefonu (min. 44px dodirne zone). */
export function BottomNav({ script, role }: { script: Script; role?: Role }) {
  const pathname = usePathname();
  const staff = role === "librarian" || role === "admin";
  const items = staff
    ? [
        { href: "/", label: display("Početna", script), icon: Home },
        { href: "/katalog", label: display("Katalog", script), icon: Search },
        role === "admin"
          ? { href: "/admin", label: display("Admin", script), icon: LayoutDashboard }
          : { href: "/bibliotekar", label: display("Panel", script), icon: LayoutDashboard },
        { href: "/bibliotekar/knjige", label: display("Knjige", script), icon: BookUp },
        { href: "/profil", label: display("Profil", script), icon: User },
      ]
    : [
        { href: "/", label: display("Početna", script), icon: Home },
        { href: "/katalog", label: display("Katalog", script), icon: Search },
        { href: "/moje-pozajmice", label: display("Pozajmice", script), icon: BookOpen },
        { href: "/rezervacije", label: display("Rezervacije", script), icon: CalendarClock },
        { href: "/profil", label: display("Profil", script), icon: User },
      ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-navy-200/80 bg-cream-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-navy-800 dark:bg-navy-950/95 md:hidden"
      aria-label={display("Donja navigacija", script)}
    >
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-h-touch flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition",
              active ? "text-brand-700 dark:text-brand-300" : "text-navy-600 dark:text-navy-400",
            )}
            aria-current={active ? "page" : undefined}
          >
            <span
              className={cn(
                "grid h-7 w-11 place-items-center rounded-full transition",
                active && "bg-brand-50 dark:bg-brand-500/15",
              )}
            >
              <Icon size={19} aria-hidden strokeWidth={active ? 2.4 : 1.9} />
            </span>
            <span className="bottom-nav-label truncate px-0.5">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
