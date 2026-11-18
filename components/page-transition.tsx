"use client";

import { usePathname } from "next/navigation";

/**
 * Ponovo pokreće ulaznu animaciju sadržaja pri promeni rute.
 * Poštuje `prefers-reduced-motion` preko CSS-a (vidi globals.css).
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
