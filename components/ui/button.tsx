import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-touch items-center justify-center gap-2 rounded-xl text-sm font-semibold transition duration-200 ease-spring active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "btn-primary bg-gradient-to-br from-brand-600 to-brand-700 text-white shadow-glow hover:from-brand-700 hover:to-brand-800",
        gold: "bg-gold-300 text-navy-950 hover:bg-gold-400",
        outline:
          "border border-navy-200 bg-white text-navy-800 hover:border-brand-300 hover:bg-brand-50 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:hover:bg-navy-800",
        ghost:
          "text-navy-700 hover:bg-navy-100 dark:text-navy-200 dark:hover:bg-navy-800",
        danger: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        default: "px-4 py-2",
        sm: "px-3 py-1.5 min-h-touch",
        icon: "w-11 h-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = "Button";
