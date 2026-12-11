import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "ui-button inline-flex min-h-touch select-none items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 disabled:hover:translate-y-0 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-disabled:hover:translate-y-0",
  {
    variants: {
      variant: {
        /* Tamnija nijansa brenda zadržava izgled škole, a beli tekst ima ≥ 4.5:1 kontrast. */
        default:
          "bg-brand-700 text-white shadow-brand-glow hover:bg-brand-800 hover:shadow-lift dark:bg-brand-400 dark:text-navy-950 dark:hover:bg-brand-300",
        gold: "bg-gold-300 text-navy-950 shadow-card hover:bg-gold-400",
        /* Turkiz sa logotipa; tamni tekst daje ≥ 4.5:1 kontrast. */
        accent: "bg-accent-400 text-brand-950 shadow-glow hover:bg-accent-300",
        outline:
          "border border-navy-200 bg-cream-50 text-navy-800 hover:border-brand-300 hover:bg-brand-50 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:hover:bg-navy-800",
        ghost:
          "text-navy-700 hover:bg-navy-100 dark:text-navy-200 dark:hover:bg-navy-800",
        danger: "bg-red-600 text-white shadow-card hover:bg-red-700",
      },
      size: {
        default: "px-4 py-2",
        sm: "px-3 py-1.5 min-h-touch",
        lg: "px-6 py-3 text-base",
        icon: "w-11 h-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingText?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, loadingText, disabled, onClick, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      // U loading stanju NE koristimo `disabled` (gubio bi fokus i tab red) —
      // koristimo aria-disabled + blokadu klika, dugme ostaje fokusirano.
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => {
        if (loading) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {loading ? (loadingText ?? children) : children}
    </button>
  ),
);
Button.displayName = "Button";
