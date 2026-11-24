import Link from "next/link";
import { BookX } from "lucide-react";

/** Prazno stanje sa jasnom sledećom akcijom. */
export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span
        aria-hidden
        className="grid h-12 w-12 place-items-center rounded-xl bg-navy-100 text-navy-500 ring-1 ring-navy-200/70 dark:bg-navy-800 dark:text-navy-400 dark:ring-navy-700"
      >
        <BookX size={24} />
      </span>
      <p className="font-display text-base font-bold text-navy-900 dark:text-navy-50">{title}</p>
      {description && (
        <p className="max-w-md text-sm text-navy-500 dark:text-navy-400">{description}</p>
      )}
      {actionHref && actionLabel && (
        <Link href={actionHref} className="btn btn-outline mt-1">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
