"use client";

import { useEffect, useState } from "react";

/**
 * Brojač koji „odbroji" do vrednosti pri montiranju.
 * Ako korisnik traži smanjenu animaciju, prikazuje konačnu vrednost odmah.
 */
export function CountUp({
  value,
  duration = 850,
  className,
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const [current, setCurrent] = useState(value);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce || value === 0 || !Number.isFinite(value)) {
      setCurrent(value);
      return;
    }

    let frame = 0;
    const start = performance.now();
    setCurrent(0);

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return (
    <span className={className} aria-label={String(value)}>
      {current}
    </span>
  );
}
