import Link from "next/link";
import { BookX, Plus } from "lucide-react";

/** Prazno stanje sa jasnom sledećom akcijom. */
export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
  variant = "outline",
  icon: CustomIcon,
}: {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
  variant?: "primary" | "outline" | "accent";
  icon?: React.ReactNode;
}) {
  const variantClass = variant === "primary" ? "btn-primary" : variant === "accent" ? "btn-accent" : "btn-outline";
  const iconNode = CustomIcon ?? <BookX size={24} />;
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span
        aria-hidden
        className="grid h-12 w-12 place-items-center rounded-xl bg-navy-100 text-navy-500 ring-1 ring-navy-200/70 dark:bg-navy-800 dark:text-navy-400 dark:ring-navy-700"
      >
        {iconNode}
      </span>
      <p className="font-display text-base font-bold text-navy-900 dark:text-navy-50">{title}</p>
      {description && (
        <p className="max-w-md text-sm text-navy-500 dark:text-navy-400">{description}</p>
      )}
      {actionHref && actionLabel && (
        <Link href={actionHref} className={`btn ${variantClass} mt-1 min-w-[160px] flex items-center justify-center gap-2`}>
          {variant === "primary" && <Plus size={16} aria-hidden />}
          {actionLabel}
        </Link>
      )}
    </div>
  );
}