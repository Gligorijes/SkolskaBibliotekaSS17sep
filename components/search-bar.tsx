"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { Button } from "./ui/button";

export type SearchPreserve = {
  category?: string;
  available?: string;
  reading?: string;
  sort?: string;
  author?: string;
  language?: string;
  view?: string;
};

/**
 * Pretraga kataloga kao prava GET forma.
 *
 * Namerno bez `onSubmit` + `router.push`: u Next 16 klijentska navigacija
 * pokrenuta iz `submit` događaja zna da se ne komituje (URL ostane nepromenjen),
 * a native GET podnošenje je i robusnije — radi i bez JavaScripta i uvek
 * pošalje tačno ono što je u polju, bez trke sa React state-om.
 * Aktivni filteri se prenose kroz skrivena polja (`preserve`).
 */
export function SearchBar({
  script,
  defaultValue = "",
  preserve,
  variant = "page",
}: {
  script: Script;
  defaultValue?: string;
  preserve?: SearchPreserve;
  variant?: "page" | "hero";
}) {
  const [q, setQ] = useState(defaultValue);
  const hero = variant === "hero";

  return (
    <form
      action="/katalog"
      method="get"
      role="search"
      className={
        hero
          ? "group flex w-full items-center gap-1.5 rounded-2xl border border-white/30 bg-white/10 p-1.5 shadow-lift backdrop-blur-md transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 focus-within:border-accent-300/70 focus-within:bg-white/15 focus-within:ring-4 focus-within:ring-accent-400/20"
          : "group flex w-full items-center gap-1.5 rounded-2xl border border-navy-200/90 bg-cream-50/95 p-1.5 shadow-card backdrop-blur transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 hover:shadow-soft focus-within:border-brand-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/15 dark:border-navy-700 dark:bg-navy-900/95 dark:hover:bg-navy-900 dark:focus-within:bg-navy-900"
      }
    >
      {Object.entries(preserve ?? {}).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Search className={hero ? "ml-2.5 shrink-0 text-accent-200" : "ml-2.5 shrink-0 text-navy-400 transition group-focus-within:text-brand-500 dark:text-navy-500"} size={20} aria-hidden />
      <input
        type="search"
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={display("Naslov, autor, ISBN...", script)}
        aria-label={display("Pretraga kataloga", script)}
        className={
          hero
            ? "min-h-touch w-full bg-transparent text-sm text-white outline-none placeholder:text-navy-200/80"
            : "min-h-touch w-full bg-transparent text-sm text-navy-900 outline-none placeholder:text-navy-500 dark:text-navy-50 dark:placeholder:text-navy-300"
        }
      />
      {q && (
        <button
          type="button"
          onClick={() => setQ("")}
          aria-label={display("Obriši pretragu", script)}
          className={
            hero
              ? "grid h-11 w-11 shrink-0 place-items-center rounded-xl text-navy-100 transition hover:bg-white/15 hover:text-white"
              : "grid h-11 w-11 shrink-0 place-items-center rounded-xl text-navy-400 transition hover:bg-navy-100 hover:text-navy-700 dark:hover:bg-navy-800"
          }
        >
          <X size={16} aria-hidden />
        </button>
      )}
      <Button type="submit" className="shrink-0 px-4">
        {display("Traži", script)}
      </Button>
    </form>
  );
}
