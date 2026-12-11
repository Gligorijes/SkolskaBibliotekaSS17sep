"use client";

import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/** Prekidači: pismo, tema i režim „Lako korišćenje“. Izbor se pamti u kolačiću. */
export function Preferences({
  script,
  theme,
  comfort,
}: {
  script: Script;
  theme: "light" | "dark";
  comfort: boolean;
}) {
  const router = useRouter();

  function setCookie(name: string, value: string) {
    document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  const iconButton =
    "grid h-11 w-11 place-items-center rounded-xl border border-transparent text-navy-600 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft hover:-translate-y-px hover:border-navy-200 hover:bg-navy-50 hover:shadow-card dark:text-navy-300 dark:hover:bg-navy-800";

  // Axe traži da vidljivi tekst dugmeta bude deo pristupačnog imena.
  // Tekst dugmeta je namerno suprotan aktivnom pismu, pa se ne sme translitlovati.
  const scriptVisible = script === "latin" ? "Ћир" : "Lat";
  const scriptAction = display(
    script === "latin" ? "prebaci na ćirilicu" : "prebaci na latinicu",
    script,
  );

  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={display("Podešavanja prikaza", script)}>
      <button
        type="button"
        onClick={() => setCookie("sb_script", script === "latin" ? "cyrillic" : "latin")}
        className={cn(
          "min-h-touch rounded-xl border border-transparent px-2.5 text-xs font-semibold text-navy-600 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft hover:-translate-y-px hover:border-navy-200 hover:bg-navy-50 hover:shadow-card dark:text-navy-300 dark:hover:bg-navy-800",
        )}
        aria-label={`${scriptVisible} – ${scriptAction}`}
        aria-pressed={script === "cyrillic"}
      >
        {scriptVisible}
      </button>
      <button
        type="button"
        onClick={() => setCookie("sb_comfort", comfort ? "0" : "1")}
        className={cn(
          iconButton,
          comfort && "border-brand-300/80 bg-brand-50 text-brand-700 shadow-card dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300",
        )}
        aria-label={`A+ – ${display(comfort ? "Isključi lako korišćenje" : "Uključi lako korišćenje", script)}`}
        aria-pressed={comfort}
        title={display("Lako korišćenje – veći tekst i dugmad", script)}
      >
        <span aria-hidden className="text-sm font-bold tracking-tight">A+</span>
      </button>
      <button
        type="button"
        onClick={() => setCookie("sb_theme", theme === "light" ? "dark" : "light")}
        className={iconButton}
        aria-label={display(theme === "light" ? "Uključi tamni režim" : "Uključi svetli režim", script)}
        aria-pressed={theme === "dark"}
      >
        {theme === "light" ? <Moon size={18} aria-hidden /> : <Sun size={18} aria-hidden />}
      </button>
    </div>
  );
}
