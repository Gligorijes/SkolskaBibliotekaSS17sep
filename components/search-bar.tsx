"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { display, type Script } from "@/lib/translit";

export type SearchPreserve = {
  category?: string;
  available?: string;
  reading?: string;
  sort?: string;
  author?: string;
  language?: string;
  view?: string;
};

export function SearchBar({
  script,
  defaultValue = "",
  preserve,
}: {
  script: Script;
  defaultValue?: string;
  preserve?: SearchPreserve;
}) {
  const [q, setQ] = useState(defaultValue);
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(preserve ?? {})) {
      if (value) params.set(key, value);
    }
    if (q.trim()) params.set("q", q.trim());
    const query = params.toString();
    router.push(query ? `/katalog?${query}` : "/katalog");
  }

  return (
    <form
      action="/katalog"
      method="get"
      onSubmit={submit}
      role="search"
      className="group flex w-full items-center gap-1.5 rounded-2xl border border-white/60 bg-white/95 p-1.5 shadow-soft backdrop-blur transition duration-300 focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-500/15 dark:border-navy-700 dark:bg-navy-900/90"
    >
      {Object.entries(preserve ?? {}).map(([key, value]) =>
        value ? <input key={key} type="hidden" name={key} value={value} /> : null,
      )}
      <Search className="ml-2 shrink-0 text-navy-400 transition duration-300 group-focus-within:scale-110 group-focus-within:text-brand-500" size={20} aria-hidden />
      <input
        type="search"
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={display("Naslov, autor, ISBN...", script)}
        aria-label={display("Pretraga kataloga", script)}
        className="min-h-touch w-full bg-transparent text-sm text-navy-900 outline-none placeholder:text-navy-400 dark:text-navy-50"
      />
      {q && (
        <button
          type="button"
          onClick={() => setQ("")}
          aria-label={display("Obriši pretragu", script)}
          className="animate-pop grid h-9 w-9 shrink-0 place-items-center rounded-xl text-navy-400 transition hover:bg-navy-100 hover:text-navy-700 dark:hover:bg-navy-800"
        >
          <X size={16} aria-hidden />
        </button>
      )}
      <button type="submit" className="btn btn-primary min-h-touch shrink-0 px-4">
        {display("Traži", script)}
      </button>
    </form>
  );
}
