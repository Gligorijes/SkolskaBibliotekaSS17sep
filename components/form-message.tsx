import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Jedinstven prikaz poruka iz obrazaca i API poziva. */
export function FormMessage({
  kind = "info",
  className,
  children,
}: {
  kind?: "error" | "success" | "info";
  className?: string;
  children: ReactNode;
}) {
  const styles =
    kind === "error"
      ? "status-error"
      : kind === "success"
        ? "status-ok"
        : "rounded-lg border border-navy-200 bg-navy-50 p-3 text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-800/60 dark:text-navy-200";

  return (
    <p role={kind === "error" ? "alert" : "status"} className={cn(styles, className)}>
      {children}
    </p>
  );
}
