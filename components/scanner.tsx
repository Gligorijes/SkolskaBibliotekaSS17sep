"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";

/**
 * Skeniranje barkoda/QR koda kamerom telefona (@zxing/browser).
 * USB barkod čitači rade kao tastatura – polje za ručni unos prihvata Enter.
 * Kamera se pokreće samo kada korisnik klikne „Pokreni kameru“.
 */
export function Scanner({
  script,
  label,
  onScan,
  disabled = false,
  placeholder,
}: {
  script: Script;
  label: string;
  onScan: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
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
    <div className="card space-y-3 p-4">
      <Label htmlFor={inputId}>{display(label, script)}</Label>
      <div className={`relative ${active ? "" : "hidden"}`}>
        <video ref={videoRef} className="w-full rounded-lg bg-black" playsInline muted aria-label={display("Prikaz kamere", script)} />
        <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-accent-400" />
      </div>
      <div className="flex flex-wrap gap-2">
        {active ? (
          <Button variant="outline" onClick={stop}>{display("Zaustavi kameru", script)}</Button>
        ) : (
          <Button variant="accent" onClick={start} disabled={disabled}>{display("Pokreni kameru", script)}</Button>
        )}
      </div>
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
      <p aria-live="polite" className="sr-only">{announcement}</p>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
