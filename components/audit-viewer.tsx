"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { display, type Script } from "@/lib/translit";
import { formatDateTime } from "@/lib/dates";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface AuditRow {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  oldValue: unknown;
  newValue: unknown;
  ipHash: string | null;
  createdAt: string;
  actor: { id: string; firstName: string; lastName: string; email: string } | null;
}

export function AuditViewer({ script }: { script: Script }) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (action) params.set("action", action);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await apiFetch(`/api/admin/audit?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setRows(data.items ?? []);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }, [page, action, from, to]);

  useDeferredEffect(load);

  return (
    <div className="space-y-4">
      <form
        className="card grid gap-3 p-4 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void load();
        }}
      >
        <div>
          <Label htmlFor="q-action">{display("Radnja", script)}</Label>
          <Input id="q-action" value={action} onChange={(e) => setAction(e.target.value)} placeholder="npr. loan.issued" />
        </div>
        <div>
          <Label htmlFor="q-from">{display("Od datuma", script)}</Label>
          <Input id="q-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="q-to">{display("Do datuma", script)}</Label>
          <Input id="q-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={loading}>{display("Filtriraj", script)}</Button>
        </div>
      </form>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}

      <div className="card divide-y overflow-hidden">
        {loading && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Učitava se...", script)}</p>}
        {!loading && rows.length === 0 && <p className="p-5 text-sm text-navy-500 dark:text-navy-400">{display("Nema zapisa.", script)}</p>}
        {rows.map((r) => (
          <div key={r.id} className="p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-300">{r.action}</span>
              <span className="text-xs text-navy-500 dark:text-navy-400">{formatDateTime(r.createdAt)}</span>
            </div>
            <p className="mt-1 text-xs text-navy-600 dark:text-navy-300">
              {r.actor ? `${r.actor.firstName} ${r.actor.lastName} (${r.actor.email})` : display("Sistem", script)}
              {r.entityType && ` · ${r.entityType}${r.entityId ? `: ${r.entityId}` : ""}`}
            </p>
            <button
              className="mt-2 text-xs link-brand"
              onClick={() => setExpanded(expanded === r.id ? null : r.id)}
            >
              {expanded === r.id ? display("Sakrij detalje", script) : display("Prikaži detalje", script)}
            </button>
            {expanded === r.id && (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-2 text-xs dark:bg-slate-800">
                {JSON.stringify({ old: r.oldValue, new: r.newValue, ipHash: r.ipHash }, null, 2)}
              </pre>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-navy-500 dark:text-navy-400">{display("Ukupno", script)}: {total}</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {display("Prethodna", script)}
          </Button>
          <span className="px-2 py-2">{page} / {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            {display("Sledeća", script)}
          </Button>
        </div>
      </div>
    </div>
  );
}
