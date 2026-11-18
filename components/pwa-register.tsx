"use client";

import { useEffect } from "react";

/** Registruje service worker samo u produkciji (dev server kešira agresivno). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Registracija je neobavezna – aplikacija radi i bez nje.
    });
  }, []);
  return null;
}
