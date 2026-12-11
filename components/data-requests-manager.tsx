"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { display, type Script } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/dates";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface RequestRow {
  request: {
    id: string;
    type: string;
    detail: string | null;
    status: string;
    dueAt: string;
    resolvedAt: string | null;
    createdAt: string;
  };
  user: { id: string; firstName: string; lastName: string; email: string };
}

const typeLabels: Record<string, string> = {
  access: "Pristup podacima",
  correction: "Ispravka podataka",
  deletion: "Brisanje podataka",
  restriction: "Ograničenje obrade",
  objection: "Prigovor na obradu",
};

export function DataRequestsManager({ script }: { script: Script }) {
  const [items, setItems] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/data-requests");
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

  async function update(id: string, status: string) {
    setError("");
    const res = await apiFetch("/api/admin/data-requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "Greška.");
    else await load();
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}
      <section className="card divide-y overflow-hidden">
        <h2 className="p-5 text-lg font-bold">{display("Zahtevi za ostvarivanje prava", script)}</h2>
        {loading && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Učitava se...", script)}</p>}
        {!loading && items.length === 0 && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Nema zahteva.", script)}</p>}
        {items.map(({ request: r, user }) => (
          <div key={r.id} className="space-y-2 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{display(typeLabels[r.type] ?? r.type, script)}</span>
              <span className="text-xs rounded bg-slate-200 px-2 py-1 dark:bg-slate-700">{statusLabel(r.status, script)}</span>
            </div>
            <p className="text-xs text-navy-600 dark:text-navy-300">
              {user.firstName} {user.lastName} ({user.email}) · {formatDateTime(r.createdAt)}
            </p>
            <p className="text-xs text-navy-500 dark:text-navy-400">
              {display("Rok", script)}: {formatDate(r.dueAt)} · {display("Podnet", script)}: {formatDateTime(r.createdAt)}
            </p>
            {r.detail && <p className="rounded-lg bg-slate-100 p-2 text-xs dark:bg-slate-800">{r.detail}</p>}
            {r.status !== "resolved" && r.status !== "rejected" && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => update(r.id, "in_progress")}>
                  {display("U obradi", script)}
                </Button>
                <Button variant="default" size="sm" onClick={() => update(r.id, "resolved")}>
                  {display("Reši zahtev", script)}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => update(r.id, "rejected")}>
                  {display("Odbij", script)}
                </Button>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
