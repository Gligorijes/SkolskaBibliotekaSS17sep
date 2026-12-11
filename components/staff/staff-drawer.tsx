"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { StaffNav } from "./staff-nav";
import { buttonVariants } from "../ui/button";
import type { StaffBadges } from "./staff-badges";
import type { StaffNavGroup } from "./nav-items";

/**
 * Na telefonu leva traka postaje drawer (Radix Dialog):
 * focus trap, Esc, overlay, zaključan skrol i vraćanje fokusa na trigger.
 */
export function StaffDrawer({
  groups,
  script,
  badges,
  pathname,
  currentLabel,
}: {
  groups: StaffNavGroup[];
  script: Script;
  badges: StaffBadges;
  pathname: string | null;
  currentLabel: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="mb-4 flex items-center gap-2 lg:hidden print:hidden">
        <Dialog.Trigger
          className={buttonVariants({ variant: "outline", className: "min-h-touch gap-2 px-3 text-sm" })}
          aria-controls={open ? "staff-drawer-nav" : undefined}
        >
          <Menu size={18} aria-hidden />
          {display("Meni", script)}
        </Dialog.Trigger>
        <span className="min-w-0 truncate text-sm font-semibold text-navy-700 dark:text-navy-200">
          {currentLabel}
        </span>
      </div>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy-950/50 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="menu-in fixed inset-y-0 left-0 z-50 flex w-80 max-w-[85vw] flex-col overflow-y-auto border-r border-navy-200/70 bg-cream-50 p-4 shadow-lift dark:border-navy-800 dark:bg-navy-950"
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="section-title">{display("Meni osoblja", script)}</Dialog.Title>
            <Dialog.Close
              className={buttonVariants({ variant: "ghost", className: "min-h-touch px-2" })}
              aria-label={display("Zatvori meni", script)}
            >
              <X size={20} aria-hidden />
            </Dialog.Close>
          </div>
          <div className="mt-2">
            <StaffNav
              id={open ? "staff-drawer-nav" : undefined}
              groups={groups}
              script={script}
              badges={badges}
              pathname={pathname}
              onNavigate={() => setOpen(false)}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
