import Link from "next/link";
import Image from "next/image";
import { BookOpen } from "lucide-react";
import type { Book } from "@/db/schema";
import { display, type Script } from "@/lib/translit";

export function BookCard({ book, script, availableCount }: { book: Book; script: Script; availableCount?: number }) {
  const authors: string[] = JSON.parse(book.authors || "[]");
  const hasCopies = availableCount !== undefined && availableCount > 0;

  return (
    <Link
      href={`/katalog/${book.id}`}
      className="card card-hover group relative flex gap-4 overflow-hidden p-3.5 focus-visible:outline-none"
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-brand-500 to-brand-700 opacity-0 transition group-hover:opacity-100"
      />
      <div className="tilt relative aspect-[2/3] w-[74px] shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-navy-100 to-navy-200 shadow-soft ring-1 ring-black/5 dark:from-navy-800 dark:to-navy-900">
        {book.coverUrl ? (
          <Image src={book.coverUrl} alt="" fill sizes="74px" className="object-cover transition duration-500 group-hover:scale-[1.04]" />
        ) : (
          <div className="flex h-full items-center justify-center text-navy-400 dark:text-navy-500" aria-hidden>
            <BookOpen size={26} />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 font-display text-[15px] font-bold leading-snug text-navy-900 transition group-hover:text-brand-700 dark:text-navy-50 dark:group-hover:text-brand-300">
          {display(book.title, script)}
        </h3>
        <p className="mt-1 line-clamp-1 text-xs text-navy-500 dark:text-navy-400">
          {display(authors.join(", ") || "Nepoznat autor", script)}
        </p>
        <p className="mt-0.5 text-xs text-navy-400 dark:text-navy-500">
          {book.publishYear ?? "—"} · {display(book.category ?? "", script)}
        </p>

        {availableCount !== undefined && (
          <span className={`badge mt-auto self-start ${hasCopies ? "badge-ok" : "badge-warn"}`}>
            <span
              aria-hidden
              className={`h-1.5 w-1.5 rounded-full ${hasCopies ? "bg-emerald-500" : "bg-gold-500"}`}
            />
            {hasCopies
              ? `${display("Dostupno", script)} (${availableCount})`
              : display("Nema slobodnih primeraka", script)}
          </span>
        )}
      </div>
    </Link>
  );
}
