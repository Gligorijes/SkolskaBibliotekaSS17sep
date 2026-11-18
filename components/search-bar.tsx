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
    <form onSubmit={submit} role="search" className="flex w-full items-center gap-2 rounded-2xl border bg-white p-1.5 shadow-sm dark:bg-slate-900">
      <Search className="ml-2 shrink-0 text-slate-400" size={20} aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={display("Naslov, autor, ISBN...", script)}
        aria-label={display("Pretraga kataloga", script)}
        className="min-h-touch w-full bg-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-gold-700 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
      />
      {q && (
        <button type="button" onClick={() => setQ("")} aria-label={display("Obriši pretragu", script)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
          <X size={16} aria-hidden />
        </button>
      )}
      <button type="submit" className="btn min-h-touch shrink-0 rounded-xl bg-school-700 px-4 text-sm text-white">
        {display("Traži", script)}
      </button>
    </form>
  );
}
