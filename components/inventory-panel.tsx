"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { display, type Script } from "@/lib/translit";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface Summary {
  sessionId: string;
  startedAt: string;
  expected: number;
  scanned: number;
  found: number;
  missing: number;
  unknown: Array<{ barcode: string; bookTitle: string | null }>;
  recent: Array<{ barcode: string; bookTitle: string | null; at: string }>;
}

export function InventoryPanel({ script }: { script: Script }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [barcode, setBarcode] = useState("");
  const [last, setLast] = useState<{ known: boolean; duplicate: boolean; title: string | null } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (id?: string | null) => {
    try {
      const res = await apiFetch(`/api/admin/inventory${id ? `?sessionId=${encodeURIComponent(id)}` : ""}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setSummary(data.sessionId ? (data as Summary) : null);
      if (data.sessionId) setSessionId(data.sessionId as string);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Greška.");
    }
  }, []);
  useDeferredEffect(() => { void load(); });

  async function start() {
    setBusy(true); setMessage("");
    try {
      const res = await apiFetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setSessionId(data.sessionId);
      setLast(null);
      await load(data.sessionId);
      inputRef.current?.focus();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Greška.");
    } finally { setBusy(false); }
  }

  async function scan() {
    if (!sessionId || !barcode.trim()) return;
    setBusy(true); setMessage("");
    try {
      const res = await apiFetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "scan", sessionId, barcode: barcode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setLast(data);
      setBarcode("");
      await load(sessionId);
      inputRef.current?.focus();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Greška.");
    } finally { setBusy(false); }
  }

  async function finish() {
    if (!sessionId) return;
    setBusy(true); setMessage("");
    try {
      const res = await apiFetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finish", sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setSessionId(null); setSummary(null); setLast(null);
      setMessage(display("Inventura je završena i zabeležena u audit logu.", script));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Greška.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      {message && <p role="status" className={message.includes("završena") ? "status-ok" : "status-error"}>{message}</p>}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Režim inventure", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Skeniranje ne menja stanje primeraka. Svaki sken se upisuje u audit log.", script)}
        </p>
        {!sessionId ? (
          <Button className="mt-4" onClick={start} disabled={busy}>
            {display("Pokreni inventuru", script)}
          </Button>
        ) : (
          <>
            <div className="mt-4">
              <Label htmlFor="inventory-barcode">{display("Barkod primerka", script)}</Label>
              <div className="mt-1 flex gap-2">
                <Input
                  ref={inputRef}
                  id="inventory-barcode"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void scan(); } }}
                  placeholder={display("Skeniraj ili unesi barkod", script)}
                  autoComplete="off"
                />
                <Button onClick={scan} disabled={busy || !barcode.trim()}>
                  {display("Evidenciraj", script)}
                </Button>
              </div>
            </div>
            {last && (
              <p role="status" className={`mt-3 text-sm ${last.known ? (last.duplicate ? "status-error" : "status-ok") : "status-error"}`}>
                {last.duplicate
                  ? display("Duplikat – već skenirano.", script)
                  : last.known
                    ? display(`Pronađeno: ${last.title ?? ""}`, script)
                    : display("Barkod nije u fondu.", script)}
              </p>
            )}
          </>
        )}
      </section>

      {summary && (
        <section className="card p-5 text-sm">
          <h2 className="text-lg font-bold">{display("Tok inventure", script)}</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [display("U fondu", script), summary.expected],
              [display("Skenirano", script), summary.scanned],
              [display("Pronađeno", script), summary.found],
              [display("Nepronađeno", script), summary.missing],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl bg-navy-50 p-3 dark:bg-navy-800">
                <p className="text-xl font-bold">{String(value)}</p>
                <p className="text-xs text-navy-500 dark:text-navy-400">{label}</p>
              </div>
            ))}
          </div>
          {summary.unknown.length > 0 && (
            <p className="mt-3 status-error">
              {display(`Nepoznatih barkodova: ${summary.unknown.length}`, script)}
            </p>
          )}
          <div className="mt-3 divide-y">
            {summary.recent.map((s, i) => (
              <div key={`${s.barcode}-${i}`} className="flex justify-between py-2 text-xs">
                <span>{s.barcode}</span>
                <span className="text-navy-500 dark:text-navy-400">{s.bookTitle ?? display("nepoznat", script)}</span>
              </div>
            ))}
          </div>
          <Button className="mt-4" variant="outline" onClick={finish} disabled={busy}>
            {display("Završi inventuru", script)}
          </Button>
        </section>
      )}
    </div>
  );
}
