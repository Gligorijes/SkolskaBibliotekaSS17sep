"use client";

import { apiFetch } from "@/lib/api-client";
import { useState } from "react";
import { Button } from "./ui/button";
import { Label } from "./ui/input";
import { display, type Script } from "@/lib/translit";

const types = [
  ["access", "Pristup i kopija podataka"],
  ["correction", "Ispravka podataka"],
  ["deletion", "Brisanje podataka"],
  ["restriction", "Ograničenje obrade"],
  ["objection", "Prigovor na obradu"],
] as const;

export function DataRequestForm({ script }: { script: Script }) {
  const [type, setType] = useState<string>("access");
  const [detail, setDetail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch("/api/data-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, detail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(display("Zahtev je primljen. Odgovorićemo u roku od 30 dana.", script));
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <Label htmlFor="type">{display("Vrsta zahteva", script)}</Label>
      <select id="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
        {types.map(([v, label]) => <option key={v} value={v}>{display(label, script)}</option>)}
      </select>
      <Label htmlFor="detail">{display("Obrazloženje (opciono)", script)}</Label>
      <textarea id="detail" className="input min-h-28" maxLength={2000} value={detail} onChange={(e) => setDetail(e.target.value)} />
      <Button type="submit" disabled={loading}>
        {loading ? display("Šaljem...", script) : display("Podnesi zahtev", script)}
      </Button>
      {error && <p role="alert" className="status-error">{error}</p>}
      {message && <p role="status" className="status-ok">{message}</p>}
    </form>
  );
}
