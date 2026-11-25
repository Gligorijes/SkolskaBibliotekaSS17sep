"use client";

import { usePathname } from "next/navigation";

/**
 * Ponovo montira sadržaj pri promeni rute, bez fade animacije.
 * Stabilan kontrast i miran prikaz važniji su dekorativnog pokreta.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  );
}
