"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { Button } from "./ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "sb_pwa_dismissed";

/** Neobavezan, jednokratni predlog za instalaciju na telefon. Ne koristi inline stilove. */
export function PwaInstall({ script }: { script: Script }) {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    if (window.localStorage.getItem(DISMISSED_KEY) === "1") return;

    function onPrompt(event: Event) {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    }

    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible || !installEvent) return null;

  async function install() {
    const event = installEvent;
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "dismissed") window.localStorage.setItem(DISMISSED_KEY, "1");
    setInstallEvent(null);
    setVisible(false);
  }

  function dismiss() {
    window.localStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={display("Instalacija aplikacije", script)}
      className="no-print fixed bottom-20 right-3 z-40 flex max-w-[min(22rem,calc(100vw-1.5rem))] items-start gap-3 rounded-xl border border-navy-200 bg-white p-3 shadow-card dark:border-navy-700 dark:bg-navy-900 md:bottom-4 md:right-4"
    >
      <Download size={18} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-navy-900 dark:text-navy-50">
          {display("Dodajte biblioteku na početni ekran", script)}
        </p>
        <p className="mt-0.5 text-xs text-navy-500 dark:text-navy-400">
          {display("Brži pristup katalogu i članskoj kartici.", script)}
        </p>
        <div className="mt-2 flex gap-2">
          <Button type="button" onClick={install} className="px-3 py-1.5 text-xs">
            {display("Instaliraj", script)}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={dismiss}
            className="px-3 py-1.5 text-xs"
            aria-label={display("Ne prikazuj ponudu", script)}
          >
            {display("Ne sada", script)}
          </Button>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={display("Zatvori ponudu", script)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-navy-400 transition hover:bg-navy-50 hover:text-navy-700 dark:hover:bg-navy-800 dark:hover:text-navy-100"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
