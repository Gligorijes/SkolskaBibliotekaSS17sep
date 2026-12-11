"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { display, type Script } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";
import { formatDateTime } from "@/lib/dates";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface Incident {
  id: string;
  reportedAt: string;
  description: string;
  dataCategories: string;
  affectedCount: number;
  measures: string | null;
  status: string;
  notifiedCommissionerAt: string | null;
  notifiedSubjectsAt: string | null;
  closedAt: string | null;
}

export function IncidentsManager({ script }: { script: Script }) {
  const [items, setItems] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [description, setDescription] = useState("");
  const [categories, setCategories] = useState("");
  const [affected, setAffected] = useState("0");
  const [measures, setMeasures] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/incidents");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setItems(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }, []);

  useDeferredEffect(load);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await apiFetch("/api/admin/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          dataCategories: categories.split(",").map((c) => c.trim()).filter(Boolean),
          affectedCount: Number(affected),
          measures: measures || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setDescription(""); setCategories(""); setAffected("0"); setMeasures("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setError("");
    const res = await apiFetch("/api/admin/incidents", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "Greška.");
    else await load();
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}

      <form onSubmit={create} className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{display("Novi incident", script)}</h2>
        <div>
          <Label htmlFor="desc">{display("Opis incidenta", script)}</Label>
          <textarea
            id="desc"
            className="input min-h-24 w-full"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="cats">{display("Kategorije podataka (zarez)", script)}</Label>
            <Input id="cats" value={categories} onChange={(e) => setCategories(e.target.value)} required placeholder="ime, email, istorija pozajmica" />
          </div>
          <div>
            <Label htmlFor="aff">{display("Broj pogođenih", script)}</Label>
            <Input id="aff" type="number" min={0} value={affected} onChange={(e) => setAffected(e.target.value)} required />
          </div>
        </div>
        <div>
          <Label htmlFor="meas">{display("Preduzete mere", script)}</Label>
          <textarea
            id="meas"
            className="input min-h-20 w-full"
            value={measures}
            onChange={(e) => setMeasures(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={saving}>
          {saving ? display("Čuvam...", script) : display("Evidentiraj incident", script)}
        </Button>
      </form>

      <section className="card divide-y overflow-hidden">
        <h2 className="p-5 text-lg font-bold">{display("Registar incidenata", script)}</h2>
        {loading && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Učitava se...", script)}</p>}
        {!loading && items.length === 0 && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Nema incidenata.", script)}</p>}
        {items.map((i) => (
          <div key={i.id} className="space-y-2 p-4 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{formatDateTime(i.reportedAt)}</span>
              <span className="text-xs rounded bg-slate-200 px-2 py-1 dark:bg-slate-700">{statusLabel(i.status, script)}</span>
            </div>
            <p>{i.description}</p>
            <p className="text-xs text-navy-500 dark:text-navy-400">
              {display("Kategorije", script)}: {i.dataCategories} · {display("Pogođenih", script)}: {i.affectedCount}
            </p>
            {i.measures && <p className="text-xs text-navy-500 dark:text-navy-400">{display("Mere", script)}: {i.measures}</p>}
            <div className="flex flex-wrap gap-2">
              {i.status !== "resolved" && i.status !== "closed" && (
                <Button variant="outline" size="sm" onClick={() => updateStatus(i.id, "in_progress")}>
                  {display("U toku", script)}
                </Button>
              )}
              {i.status !== "closed" && (
                <>
                  <Button variant="outline" size="sm" onClick={() => updateStatus(i.id, "resolved")}>
                    {display("Rešeno", script)}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => updateStatus(i.id, "closed")}>
                    {display("Zatvori", script)}
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
