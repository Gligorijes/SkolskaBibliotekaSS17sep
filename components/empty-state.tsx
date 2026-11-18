import Link from "next/link";
import { BookX } from "lucide-react";
import { display, type Script } from "@/lib/translit";

/** Prazno stanje sa jasnom sledećom akcijom. */
export function EmptyState({
  script,
  title,
  description,
  actionHref,
  actionLabel,
}: {
  script: Script;
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span
        aria-hidden
        className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-gold-50 text-brand-600 ring-1 ring-brand-100 dark:from-brand-500/10 dark:to-gold-500/10 dark:text-brand-300 dark:ring-brand-500/20"
      >
        <BookX size={26} />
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
