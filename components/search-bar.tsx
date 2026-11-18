"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { display, type Script } from "@/lib/translit";

export function SearchBar({ script, defaultValue = "" }: { script: Script; defaultValue?: string }) {
  const [q, setQ] = useState(defaultValue);
  const router = useRouter();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/katalog?q=${encodeURIComponent(q.trim())}` : "/katalog");
      }}
      role="search"
      className="flex w-full items-center gap-2 rounded-2xl border bg-white p-1.5 shadow-sm dark:bg-slate-900"
    >
      <Search className="ml-2 shrink-0 text-slate-400" size={20} aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={display("Naslov, autor, ISBN...", script)}
        aria-label={display("Pretraga kataloga", script)}
        className="min-h-touch w-full bg-transparent text-sm outline-none"
      />
      <button type="submit" className="btn min-h-touch shrink-0 rounded-xl bg-school-700 px-4 text-sm text-white">
        {display("Traži", script)}
      </button>
    </form>
  );
}
