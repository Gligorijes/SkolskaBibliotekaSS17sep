"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/** Prekidač pismo (latinica/ćirilica) i tema. Izbor se pamti u kolačiću. */
export function Preferences({
  script,
  theme,
}: {
  script: "latin" | "cyrillic";
  theme: "light" | "dark";
}) {
  const router = useRouter();

  function setCookie(name: string, value: string) {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1" aria-label="Podešavanja prikaza">
      <button
        type="button"
        onClick={() => setCookie("sb_script", script === "latin" ? "cyrillic" : "latin")}
        className={cn("min-h-touch rounded-lg px-2.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800")}
        aria-label="Promeni pismo"
      >
        {script === "latin" ? "Ћир" : "Lat"}
      </button>
      <button
        type="button"
        onClick={() => setCookie("sb_theme", theme === "light" ? "dark" : "light")}
        className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-label={theme === "light" ? "Uključi tamni režim" : "Uključi svetli režim"}
      >
        {theme === "light" ? <span aria-hidden>🌙</span> : <span aria-hidden>☀️</span>}
      </button>
    </div>
  );
}
