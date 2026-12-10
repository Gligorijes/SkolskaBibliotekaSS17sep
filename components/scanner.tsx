"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";

// Detekcija touch ekrana: kamera ima smisla samo na telefonu/tabletu.
const subscribeCoarse = (onChange: () => void) => {
  const mq = window.matchMedia("(pointer: coarse)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const getCoarse = () => window.matchMedia("(pointer: coarse)").matches;
// SSR: tretiraj kao touch (dugme za kameru vidljivo), klijent odmah uskladi.
const serverCoarse = () => true;

/**
 * Skeniranje barkoda/QR koda kamerom telefona (@zxing/browser).
 * USB barkod čitači rade kao tastatura – polje za ručni unos prihvata Enter.
 * Kamera se pokreće samo kada korisnik klikne „Pokreni kameru“.
 *
 * - `hideManual` — sakriva polje za ručni unos (npr. kad QuickLoan ima svoj tab „Unesi ručno“).
 * - `bare` — bez .card omotača (kada je skener ugrađen u veću karticu/tab).
 */
export function Scanner({
  script,
  label,
  onScan,
  disabled = false,
  placeholder,
  hideManual = false,
  bare = false,
}: {
  script: Script;
  label: string;
  onScan: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  hideManual?: boolean;
  bare?: boolean;
}) {
  // ID mora biti jedinstven jer na panelu ima više skenera istovremeno.
  const inputId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const [active, setActive] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const isTouch = useSyncExternalStore(subscribeCoarse, getCoarse, serverCoarse);

  useEffect(() => {
    return () => controlsRef.current?.stop();
  }, []);

  async function start() {
    setError("");
    try {
      // ZXing se učitava samo kada korisnik zaista pokrene kameru.
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader();
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      const back = devices.find((d) => d.label.toLowerCase().includes("back")) ?? devices[0];
      controlsRef.current = await reader.decodeFromVideoDevice(
        back?.deviceId,
        videoRef.current!,
        (result) => {
          if (result) {
            setAnnouncement(display("Kôd je očitan.", script));
            inputRef.current?.focus();
            onScan(result.getText());
            stop();
          }
        },
      );
      setActive(true);
    } catch {
      setError(display("Kamera nije dostupna. Proverite dozvole.", script));
    }
  }

  function stop() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setActive(false);
  }

  return (
    <div className={cn(bare ? "space-y-3" : "card space-y-3 p-4")}>
      <Label htmlFor={inputId}>{display(label, script)}</Label>
      <div className={`relative ${active ? "" : "hidden"}`}>
        <video ref={videoRef} className="w-full rounded-lg bg-black" playsInline muted aria-label={display("Prikaz kamere", script)} />
        <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-accent-400" />
      </div>
      <div className="flex flex-wrap gap-2">
        {isTouch ? (
          active ? (
            <Button variant="outline" onClick={stop}>{display("Zaustavi kameru", script)}</Button>
          ) : (
            <Button variant="accent" onClick={start} disabled={disabled}>{display("Pokreni kameru", script)}</Button>
          )
        ) : (
          <p className="text-sm text-navy-500 dark:text-navy-400">
            {display("Kamera za skeniranje je dostupna na telefonu — ovde unesite kôd ručno.", script)}
          </p>
        )}
      </div>
      {!hideManual && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = manual.trim();
            if (value) { onScan(value); setManual(""); }
          }}
          className="flex gap-2"
        >
          <Input
            ref={inputRef}
            id={inputId}
            value={manual}
            disabled={disabled}
            onChange={(e) => setManual(e.target.value)}
            placeholder={placeholder ?? display("Ili unesi barkod (USB čitač)", script)}
            aria-label={display(label, script)}
            autoComplete="off"
          />
          <Button type="submit" disabled={disabled}>{display("Potvrdi", script)}</Button>
        </form>
      )}
      <p aria-live="polite" className="sr-only">{announcement}</p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
