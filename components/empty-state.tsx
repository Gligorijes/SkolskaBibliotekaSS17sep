import Link from "next/link";
import { BookX, Plus } from "lucide-react";
import { buttonVariants } from "./ui/button";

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
  const styleVariant = variant === "primary" ? "default" : variant;
  const iconNode = CustomIcon ?? <BookX size={24} />;
  return (
    <div className="card relative flex flex-col items-center gap-3 overflow-hidden px-6 py-12 text-center">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-accent-400/10 blur-2xl"
      />
      <span
        aria-hidden
        className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-accent-50 text-brand-700 shadow-card ring-1 ring-navy-200/70 animate-pop dark:from-navy-800 dark:to-navy-900 dark:text-brand-300 dark:ring-navy-700"
      >
        {iconNode}
      </span>
      <p className="font-display text-base font-bold text-navy-900 dark:text-navy-50">{title}</p>
      {description && (
        <p className="max-w-md text-sm leading-relaxed text-navy-500 dark:text-navy-400">{description}</p>
      )}
      {actionHref && actionLabel && (
        <Link href={actionHref} className={buttonVariants({ variant: styleVariant, className: "mt-1 min-w-[160px] gap-2" })}>
          {variant === "primary" && <Plus size={16} aria-hidden />}
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
