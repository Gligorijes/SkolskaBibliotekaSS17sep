"use client";

import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/** Prekidač pismo (latinica/ćirilica) i tema. Izbor se pamti u kolačiću. */
export function Preferences({
  script,
  theme,
}: {
  script: Script;
  theme: "light" | "dark";
}) {
  const router = useRouter();

  function setCookie(name: string, value: string) {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1" role="group" aria-label={display("Podešavanja prikaza", script)}>
      <button
        type="button"
        onClick={() => setCookie("sb_script", script === "latin" ? "cyrillic" : "latin")}
        className={cn(
          "min-h-touch rounded-lg border border-transparent px-2.5 text-xs font-semibold text-navy-600 transition-colors hover:border-navy-200 hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800",
        )}
        aria-label={display(script === "latin" ? "Prebaci na ćirilicu" : "Prebaci na latinicu", script)}
        aria-pressed={script === "cyrillic"}
      >
        {script === "latin" ? "Ћир" : "Lat"}
      </button>
      <button
        type="button"
        onClick={() => setCookie("sb_theme", theme === "light" ? "dark" : "light")}
        className="grid h-11 w-11 place-items-center rounded-lg border border-transparent text-navy-600 transition-colors hover:border-navy-200 hover:bg-navy-50 dark:text-navy-300 dark:hover:bg-navy-800"
        aria-label={display(theme === "light" ? "Uključi tamni režim" : "Uključi svetli režim", script)}
        aria-pressed={theme === "dark"}
      >
        {theme === "light" ? <Moon size={18} aria-hidden /> : <Sun size={18} aria-hidden />}
      </button>
    </div>
  );
}
