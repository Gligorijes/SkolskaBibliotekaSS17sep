"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Bookmark, ChevronDown, LayoutGrid, List, Loader2, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

export type CatalogParams = {
  q: string;
  category: string;
  author: string;
  language: string;
  available: string;
  reading: string;
  sort: string;
  view: string;
};

const sortLabels: Array<{ value: string; label: string }> = [
  { value: "recent", label: "Najnovije" },
  { value: "title", label: "Naslov A–Ž" },
  { value: "year", label: "Godina izdanja" },
];

const FILTER_KEYS: Array<keyof CatalogParams> = [
  "q", "category", "author", "language", "available", "reading", "sort", "view",
];

function isCatalogParams(value: unknown): value is CatalogParams {
  if (!value || typeof value !== "object") return false;
  return FILTER_KEYS.every((key) => typeof (value as Record<string, unknown>)[key] === "string");
}

const SAVED_FILTERS_KEY = "sb_catalog_filters";

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readSavedFilters(): string | null {
  return window.localStorage.getItem(SAVED_FILTERS_KEY);
}

function serverSavedFilters(): string | null {
  return null;
}

/** Sticky traka sa filterima, sortiranjem i izborom prikaza. */
export function CatalogToolbar({
  script,
  params,
  categories,
  total,
}: {
  script: Script;
  params: CatalogParams;
  categories: string[];
  total: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [savedNote, setSavedNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [localVersion, setLocalVersion] = useState(0);
  const rawSaved = useSyncExternalStore(subscribeToStorage, readSavedFilters, serverSavedFilters);
  // Refovi za details/dropdown: pri zatvaranju (Esc ili klik van) fokus se vraća na summary.
  const advancedRef = useRef<HTMLDetailsElement>(null);
  const advancedSummaryRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLDetailsElement>(null);
  const moreSummaryRef = useRef<HTMLElement>(null);

  // Native <details> ne zatvara se na Esc ni na klik van; oba dropdown-a dobijaju
  // isto ponašanje i vraćaju fokus na svoj summary.
  useEffect(() => {
    const dropdowns = [
      [advancedRef, advancedSummaryRef],
      [moreRef, moreSummaryRef],
    ] as const;

    const closeOpen = (target: Node) => {
      // Klik na drugi dropdown zatvara prvi, ali ne krade fokus sa summary-ja
      // na koji je korisnik upravo kliknuo.
      const insideAnother = dropdowns.some(([detailsRef]) => detailsRef.current?.contains(target));
      for (const [detailsRef, summaryRef] of dropdowns) {
        const details = detailsRef.current;
        if (details?.open && !details.contains(target)) {
          details.open = false;
          if (!insideAnother) summaryRef.current?.focus();
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const [detailsRef, summaryRef] of dropdowns) {
        if (detailsRef.current?.open) {
          detailsRef.current.open = false;
          summaryRef.current?.focus();
        }
      }
    };

    const handlePointerDown = (event: MouseEvent) => closeOpen(event.target as Node);
    const handleTouchEnd = (event: TouchEvent) => {
      if (event.target instanceof Node) closeOpen(event.target);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchend", handleTouchEnd);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  // Na malim ekranima (~375px) vidljivo je svega par kategorija — ostatak ide u „Više…“.
  const MAX_VISIBLE_CATEGORIES = 5;
  const visibleCategories = categories.slice(0, MAX_VISIBLE_CATEGORIES);
  const hiddenCategories = categories.slice(MAX_VISIBLE_CATEGORIES);

  const saved = useMemo<CatalogParams | null>(() => {
    void localVersion; // lokalna izmena (storage događaj se ne pali u istom tabu)
    if (!rawSaved) return null;
    try {
      const parsed: unknown = JSON.parse(rawSaved);
      return isCatalogParams(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }, [rawSaved, localVersion]);

  const base: CatalogParams = { ...params, sort: params.sort || "recent", view: params.view === "list" ? "list" : "grid" };

  function buildHref(merged: CatalogParams) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (!value) continue;
      if (key === "sort" && value === "recent") continue;
      if (key === "view" && value === "grid") continue;
      search.set(key, value);
    }
    const qs = search.toString();
    return qs ? `/katalog?${qs}` : "/katalog";
  }

  function href(overrides: Partial<CatalogParams>) {
    return buildHref({ ...base, ...overrides });
  }

  function saveFilters() {
    if (saving) return; // brzi uzastopni klikovi ne smeju duplirati upis
    setSaving(true);
    // Na deljenom školskom računaru NE čuvamo slobodni tekst pretrage (q) —
    // to može biti lični upit; ostali filteri (kategorija, jezik...) su neutralni.
    window.localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify({ ...base, q: "" }));
    setLocalVersion((v) => v + 1);
    setSavedNote(display("Sačuvano", script));
    requestAnimationFrame(() => setSaving(false));
  }

  function restoreFilters() {
    if (!saved) return;
    startTransition(() => router.push(buildHref(saved)));
  }

  const active: Array<{ key: keyof CatalogParams; label: string }> = [];
  if (base.q) active.push({ key: "q", label: `„${base.q}“` });
  if (base.category) active.push({ key: "category", label: display(base.category, script) });
  if (base.author) active.push({ key: "author", label: display(base.author, script) });
  if (base.language) active.push({ key: "language", label: display(base.language, script) });
  if (base.available === "true") active.push({ key: "available", label: display("Samo dostupne", script) });
  if (base.reading === "true") active.push({ key: "reading", label: display("Samo lektira", script) });
  if (base.sort && base.sort !== "recent") {
    active.push({ key: "sort", label: display(sortLabels.find((s) => s.value === base.sort)?.label ?? base.sort, script) });
  }

  const hasFilters = active.length > 0;

  return (
    <div
      className={cn(
        "sticky top-[var(--header-h)] z-30 rounded-2xl border border-navy-200/80 bg-cream-50/90 p-2 shadow-card backdrop-blur-xl transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 dark:border-navy-800/80 dark:bg-navy-950/90",
        pending && "opacity-80",
      )}
      aria-label={display("Filteri kataloga", script)}
    >
      <div className="flex items-center gap-1.5">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          <Link
            href={href({ category: "", available: "", reading: "" })}
            aria-current={!base.category && !base.available && !base.reading ? "true" : undefined}
            className={cn("chip shrink-0", !base.category && !base.available && !base.reading && "chip-active")}
          >
            {display("Sve", script)}
          </Link>
          <Link
            href={href({ available: base.available === "true" ? "" : "true" })}
            aria-current={base.available === "true" ? "true" : undefined}
            className={cn("chip shrink-0", base.available === "true" && "chip-active")}
          >
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {display("Dostupne", script)}
          </Link>
          <Link
            href={href({ reading: base.reading === "true" ? "" : "true" })}
            aria-current={base.reading === "true" ? "true" : undefined}
            className={cn("chip shrink-0", base.reading === "true" && "chip-active")}
          >
            {display("Lektira", script)}
          </Link>
          {categories.length > 0 && (
            <>
              <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-navy-100 dark:bg-navy-800" />
              {visibleCategories.map((category) => (
                <Link
                  key={category}
                  href={href({ category: base.category === category ? "" : category })}
                  aria-current={base.category === category ? "true" : undefined}
                  className={cn("chip shrink-0", base.category === category && "chip-active")}
                >
                  {display(category, script)}
                </Link>
              ))}
            </>
          )}
        </div>

        {hiddenCategories.length > 0 && (
          <details
            ref={moreRef}
            className="group relative shrink-0"
            onToggle={(e) => {
              if (!e.currentTarget.open) moreSummaryRef.current?.focus();
            }}
          >
            <summary
              ref={moreSummaryRef}
              className="chip flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden"
              aria-label={display("Više kategorija", script)}
            >
              {display("Više", script)}
              <ChevronDown size={12} aria-hidden className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="menu-in absolute right-0 top-full z-40 mt-1 flex max-h-64 w-52 flex-col gap-1 overflow-y-auto rounded-lg border border-navy-200 bg-white p-1.5 shadow-card dark:border-navy-800 dark:bg-navy-900">
              {hiddenCategories.map((category) => (
                <Link
                  key={category}
                  href={href({ category: base.category === category ? "" : category })}
                  aria-current={base.category === category ? "true" : undefined}
                  className={cn("chip w-full justify-start", base.category === category && "chip-active")}
                >
                  {display(category, script)}
                </Link>
              ))}
            </div>
          </details>
        )}

        <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-navy-100 bg-navy-50/70 p-0.5 dark:border-navy-800 dark:bg-navy-900/70 sm:flex">
          <Link
            href={href({ view: "grid" })}
            aria-label={display("Prikaz mreže", script)}
            aria-current={base.view !== "list" ? "true" : undefined}
            className={cn(
              "grid h-11 w-11 place-items-center rounded-lg text-navy-500 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft hover:text-navy-900 dark:hover:text-navy-100",
              base.view !== "list" && "bg-brand-700 text-white shadow-brand-glow dark:bg-brand-400 dark:text-navy-950",
            )}
          >
            <LayoutGrid size={15} aria-hidden />
          </Link>
          <Link
            href={href({ view: "list" })}
            aria-label={display("Prikaz liste", script)}
            aria-current={base.view === "list" ? "true" : undefined}
            className={cn(
              "grid h-11 w-11 place-items-center rounded-lg text-navy-500 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out-soft hover:text-navy-900 dark:hover:text-navy-100",
              base.view === "list" && "bg-brand-700 text-white shadow-brand-glow dark:bg-brand-400 dark:text-navy-950",
            )}
          >
            <List size={15} aria-hidden />
          </Link>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-navy-100/80 px-1 pt-1.5 dark:border-navy-800/80">
        <p className="text-xs text-navy-500 dark:text-navy-400" aria-live="polite" aria-atomic="true">
          {display("Pronađeno", script)}:{" "}
          <span className="font-semibold text-navy-800 dark:text-navy-100">{total}</span>
        </p>

        <div className="flex items-center gap-1.5">
          {hasFilters && (
            <button
              type="button"
              onClick={saveFilters}
              disabled={saving}
              aria-busy={saving || undefined}
              aria-label={display("Sačuvaj ove filtere", script)}
              title={display("Sačuvaj ove filtere", script)}
              className="flex min-h-touch items-center gap-1 rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs font-medium text-navy-700 transition hover:border-brand-300 disabled:opacity-60 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
            >
              {saving ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Bookmark size={13} aria-hidden />}
              <span className="hidden sm:inline" aria-live="polite">
                {savedNote || display("Sačuvaj", script)}
              </span>
            </button>
          )}
          {saved && (
            <button
              type="button"
              onClick={restoreFilters}
              aria-label={display("Vrati sačuvane filtere", script)}
              title={display("Vrati sačuvane filtere", script)}
              className="flex min-h-touch items-center gap-1 rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs font-medium text-navy-700 transition hover:border-brand-300 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
            >
              <RotateCcw size={13} aria-hidden />
              <span className="hidden sm:inline">{display("Moji filteri", script)}</span>
            </button>
          )}
          <label className="sr-only" htmlFor="catalog-sort">
            {display("Sortiranje", script)}
          </label>
          <select
            id="catalog-sort"
            value={base.sort}
            onChange={(event) => {
              const next = event.target.value;
              startTransition(() => router.push(href({ sort: next })));
            }}
            className="min-h-touch rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs font-medium text-navy-700 outline-none transition hover:border-brand-300 focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
          >
            {sortLabels.map((option) => (
              <option key={option.value} value={option.value}>
                {display(option.label, script)}
              </option>
            ))}
          </select>

          <details
            ref={advancedRef}
            className="group/advanced relative"
            onToggle={(e) => {
              // Esc ili klik van zatvara details — fokus se mora vratiti na summary.
              if (!e.currentTarget.open) advancedSummaryRef.current?.focus();
            }}
          >
            <summary
              ref={advancedSummaryRef}
              aria-label={display("Detaljni filteri", script)}
              className="flex min-h-touch cursor-pointer list-none items-center gap-1 rounded-lg border border-navy-200 bg-white px-2 py-1 text-xs font-medium text-navy-700 transition hover:border-brand-300 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 [&::-webkit-details-marker]:hidden"
            >
              <SlidersHorizontal size={13} aria-hidden />
              {display("Filteri", script)}
            </summary>
            <form
              method="get"
              className="menu-in absolute right-0 top-full z-40 mt-2 w-[min(88vw,24rem)] rounded-lg border border-navy-200 bg-white p-3 shadow-card dark:border-navy-800 dark:bg-navy-900"
            >
              <input type="hidden" name="q" value={base.q} />
              <input type="hidden" name="category" value={base.category} />
              <input type="hidden" name="available" value={base.available} />
              <input type="hidden" name="reading" value={base.reading} />
              <input type="hidden" name="sort" value={base.sort} />
              <input type="hidden" name="view" value={base.view} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-navy-600 dark:text-navy-300">
                  {display("Autor", script)}
                  <input
                    name="author"
                    defaultValue={base.author}
                    placeholder={display("Ime autora", script)}
                    className="input mt-1 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-navy-600 dark:text-navy-300">
                  {display("Jezik", script)}
                  <select name="language" defaultValue={base.language} className="input mt-1 py-2 text-sm">
                    <option value="">{display("Svi jezici", script)}</option>
                    <option value="srpski">{display("Srpski", script)}</option>
                    <option value="engleski">{display("Engleski", script)}</option>
                    <option value="nemački">{display("Nemački", script)}</option>
                    <option value="francuski">{display("Francuski", script)}</option>
                  </select>
                </label>
              </div>
              <Button type="submit" className="mt-3 w-full py-2">
                {display("Primeni", script)}
              </Button>
            </form>
          </details>

          {hasFilters && (
            <Link
              href="/katalog"
              aria-label={display("Obriši sve filtere", script)}
              className="flex min-h-touch items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/10"
            >
              <X size={13} aria-hidden />
              {display("Obriši sve filtere", script)}
            </Link>
          )}
        </div>
      </div>

      {hasFilters && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-navy-100/80 px-1 pt-1.5 dark:border-navy-800/80">
          {active.map((item) => (
            <Link
              key={item.key}
              href={href({ [item.key]: "" } as Partial<CatalogParams>)}
              className="inline-flex min-h-touch items-center gap-1 rounded-full bg-brand-50 px-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300"
              aria-label={`${display("Ukloni filter", script)}: ${item.label}`}
            >
              {item.label}
              <X size={11} aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
