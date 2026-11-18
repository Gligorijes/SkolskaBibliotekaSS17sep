"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, BookOpen, CalendarClock, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/** Donja navigacija na telefonu (min. 44px dodirne zone). */
export function BottomNav({ script }: { script: Script }) {
  const pathname = usePathname();
  const items = [
    { href: "/", label: display("Početna", script), icon: Home },
    { href: "/katalog", label: display("Katalog", script), icon: Search },
    { href: "/moje-pozajmice", label: display("Pozajmice", script), icon: BookOpen },
    { href: "/rezervacije", label: display("Rezervacije", script), icon: CalendarClock },
    { href: "/profil", label: display("Profil", script), icon: User },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-white pb-[env(safe-area-inset-bottom)] dark:bg-slate-950 md:hidden"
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
              "flex min-h-touch flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px]",
              active ? "text-school-700 dark:text-school-300" : "text-slate-500",
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={20} aria-hidden />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
