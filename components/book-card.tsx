import Link from "next/link";
import type { Book } from "@/db/schema";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import { BookCover } from "./book-cover";
import { QuickReserve } from "./quick-reserve";

/**
 * Kartica knjige u dva rasporeda:
 * - `grid`  — korica nosi karticu (katalog, početna)
 * - `list`  — kompaktan red sa koricom levo (lista rezultata)
 */
export function BookCard({
  book,
  script,
  availableCount,
  totalCount,
  canReserve,
  variant = "grid",
  priority,
}: {
  book: Book;
  script: Script;
  availableCount?: number;
  totalCount?: number;
  canReserve?: boolean;
  variant?: "grid" | "list";
  priority?: boolean;
}) {
  const authors: string[] = (() => {
    try {
      const parsed = JSON.parse(book.authors || "[]");
      return Array.isArray(parsed) ? parsed.filter((a): a is string => typeof a === "string") : [];
    } catch {
      return [];
    }
  })();
  const hasCopies = availableCount !== undefined && availableCount > 0;
  const showReserve = canReserve && availableCount === 0;

  const availability = availableCount !== undefined && (
    <span
      className={cn(
        "badge min-w-0 max-w-full border border-white/60 bg-white/90 shadow-sm backdrop-blur dark:border-navy-700 dark:bg-navy-900/90",
        hasCopies ? "text-emerald-700 dark:text-emerald-300" : "text-gold-700 dark:text-gold-300",
      )}
      title={
        hasCopies
          ? `${display("Dostupno", script)}: ${availableCount}${totalCount ? ` / ${totalCount}` : ""}`
          : display("Nema slobodnih primeraka", script)
      }
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", hasCopies ? "bg-emerald-500" : "bg-gold-500")} />
      <span className="truncate">
        {hasCopies ? `${display("Dostupno", script)} (${availableCount})` : display("Nema na stanju", script)}
      </span>
    </span>
  );

  const meta = (
    <p className="text-xs text-navy-500 dark:text-navy-400">
      {book.publishYear ?? "—"}
      {book.category ? ` · ${display(book.category, script)}` : ""}
      {totalCount ? ` · ${totalCount} ${display(totalCount === 1 ? "primerak" : "primeraka", script)}` : ""}
    </p>
  );

  if (variant === "list") {
    return (
      <div className="group relative">
        <Link
          href={`/katalog/${book.id}`}
          className="card card-hover flex gap-4 p-3.5 pr-14 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
        >
          <div className="relative aspect-[2/3] w-[68px] shrink-0 overflow-hidden rounded-xl bg-navy-100 shadow-card ring-1 ring-navy-900/5 transition duration-200 group-hover:scale-[1.03] dark:bg-navy-800 dark:ring-white/5">
            <BookCover book={book} script={script} size="sm" sizes="68px" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="line-clamp-2 font-display text-[15px] font-bold leading-snug text-navy-900 transition group-hover:text-brand-700 dark:text-navy-50 dark:group-hover:text-brand-300">
              {display(book.title, script)}
            </h3>
            <p className="mt-1 line-clamp-1 text-xs text-navy-500 dark:text-navy-400">
              {display(authors.join(", ") || "Nepoznat autor", script)}
            </p>
            {meta}
            {availableCount !== undefined && <span className="mt-auto self-start pt-1.5">{availability}</span>}
          </div>
        </Link>
        {showReserve && (
          <div className="absolute right-3 top-3 z-10">
            <QuickReserve bookId={book.id} script={script} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="group relative flex flex-col">
      <Link
        href={`/katalog/${book.id}`}
        className="flex flex-col rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 focus-visible:ring-offset-2 focus-visible:ring-offset-cream-100 dark:focus-visible:ring-offset-navy-950"
      >
        <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-navy-100 shadow-card ring-1 ring-navy-900/5 transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-200 ease-out-soft group-hover:-translate-y-1 group-hover:shadow-soft group-hover:ring-brand-500/25 dark:bg-navy-800 dark:ring-white/5">
          <BookCover
            book={book}
            script={script}
            size="md"
            sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw"
            priority={priority}
            className="transition-transform duration-300 ease-out-soft group-hover:scale-[1.045]"
          />
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-950/20 via-transparent to-white/10 opacity-0 transition duration-200 group-hover:opacity-100" />
        </div>
        <div className="mt-3 min-w-0 px-0.5">
          <h3 className="line-clamp-2 font-display text-[15px] font-bold leading-snug text-navy-900 transition group-hover:text-brand-700 dark:text-navy-50 dark:group-hover:text-brand-300">
            {display(book.title, script)}
          </h3>
          <p className="mt-1 line-clamp-1 text-xs text-navy-500 dark:text-navy-400">
            {display(authors.join(", ") || "Nepoznat autor", script)}
          </p>
          <div className="mt-0.5">{meta}</div>
          {/* Bedž dostupnosti ide ispod korice — na malim ekranima ne prekriva sliku. */}
          {availableCount !== undefined && <div className="mt-1.5">{availability}</div>}
        </div>
      </Link>
      {showReserve && (
        <div className="absolute right-2 top-2 z-10">
          <QuickReserve bookId={book.id} script={script} />
        </div>
      )}
    </div>
  );
}
