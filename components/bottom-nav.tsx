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
      className="fixed inset-x-3 bottom-3 z-40 rounded-3xl border border-navy-200/80 bg-cream-50/90 shadow-lift backdrop-blur-xl pb-[env(safe-area-inset-bottom)] dark:border-navy-800 dark:bg-navy-950/90 md:hidden"
      aria-label={display("Donja navigacija", script)}
    >
      <div className="grid grid-cols-5 px-1.5 py-1.5">
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-touch flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-semibold transition-all duration-150 ease-out-soft",
                active
                  ? "text-brand-700 dark:text-brand-300"
                  : "text-navy-500 hover:bg-navy-50 hover:text-navy-800 dark:text-navy-400 dark:hover:bg-navy-800/80 dark:hover:text-white",
              )}
              aria-current={active ? "page" : undefined}
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition-all duration-200 ease-spring",
                  active && "scale-105 bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-brand-glow",
                )}
              >
                <Icon size={19} aria-hidden strokeWidth={active ? 2.4 : 1.9} className={cn(active && "text-white")} />
              </span>
              <span className="bottom-nav-label truncate px-0.5">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
