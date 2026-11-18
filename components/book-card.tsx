import Link from "next/link";
import Image from "next/image";
import type { Book } from "@/db/schema";
import { display, type Script } from "@/lib/translit";

export function BookCard({ book, script, availableCount }: { book: Book; script: Script; availableCount?: number }) {
  const authors: string[] = JSON.parse(book.authors || "[]");
  return (
    <Link
      href={`/katalog/${book.id}`}
      className="card group flex gap-3 overflow-hidden p-3 transition-shadow hover:shadow-md"
    >
      <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-school-50 dark:bg-slate-800">
        {book.coverUrl ? (
          <Image src={book.coverUrl} alt="" fill sizes="80px" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-3xl" aria-hidden>📖</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold leading-snug group-hover:text-school-700 dark:group-hover:text-school-300">
          {display(book.title, script)}
        </h3>
        <p className="mt-1 line-clamp-1 text-xs text-slate-500">
          {display(authors.join(", ") || "Nepoznat autor", script)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {book.publishYear ?? "—"} · {display(book.category ?? "", script)}
        </p>
        {availableCount !== undefined && (
          <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${
            availableCount > 0 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" : "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
          }`}>
            {availableCount > 0
              ? `${display("Dostupno", script)} (${availableCount})`
              : display("Nema slobodnih primeraka", script)}
          </span>
        )}
      </div>
    </Link>
  );
}
