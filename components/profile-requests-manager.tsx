"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useState } from "react";
import { Button } from "./ui/button";
import { StepUpPrompt } from "./step-up-prompt";
import { display, type Script } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";
import { formatDateTime } from "@/lib/dates";
import { useStepUpRequest } from "@/lib/use-step-up";
import { useDeferredEffect } from "@/lib/use-deferred-effect";
import {
  fieldLabel,
  formatValue,
  parseChanges,
  profileFields,
  type ProfileValue,
} from "@/lib/profile-change";

type RequestRow = {
  request: {
    id: string;
    userId: string;
    status: "pending" | "approved" | "rejected";
    changes: unknown;
    note: string | null;
    decisionNote: string | null;
    createdAt: string;
    decidedAt: string | null;
  };
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    memberNumber: string;
    role: string;
    grade: number | null;
    department: string | null;
  };
};

const statusStyles: Record<RequestRow["request"]["status"], string> = {
  pending: "badge-warn",
  approved: "badge-ok",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

/** Pregled zahteva za izmenu podataka – odluka traži step-up potvrdu. */
export function ProfileRequestsManager({ script, currentUserId }: { script: Script; currentUserId: string }) {
  const [items, setItems] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { request, challenge, confirm, cancel, busy, error } = useStepUpRequest();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await apiFetch("/api/bibliotekar/profile-requests", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setItems(data.items as RequestRow[]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Greška.");
    } finally {
      setLoading(false);
    }
  }, []);

  useDeferredEffect(load);

  function decide(row: RequestRow, decision: "approved" | "rejected") {
    void request(
      () => apiFetch("/api/bibliotekar/profile-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.request.id, decision, decisionNote: notes[row.request.id] ?? "" }),
      }),
      () => { void load(); },
    );
  }

  const pending = items.filter((item) => item.request.status === "pending");
  const decided = items.filter((item) => item.request.status !== "pending");

  function renderRow(row: RequestRow) {
    const { request: req, user } = row;
    const changes = parseChanges(req.changes) ?? {};
    const own = user.id === currentUserId;

    return (
      <li key={req.id} className="surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-navy-900 dark:text-navy-50">
              {display(`${user.firstName} ${user.lastName}`, script)}
              <span className="ml-2 font-mono text-xs font-normal text-navy-500 dark:text-navy-400">{user.memberNumber}</span>
            </p>
            <p className="mt-0.5 text-xs text-navy-500 dark:text-navy-400">
              {formatDateTime(req.createdAt)} · {user.email}
            </p>
          </div>
          <span className={`badge ${statusStyles[req.status]}`}>{statusLabel(req.status, script)}</span>
        </div>

        <ul className="mt-3 space-y-1.5 text-sm">
          {profileFields.filter((field) => changes[field] !== undefined).map((field) => {
            const before = user[field];
            const after = changes[field] as ProfileValue;
            return (
              <li key={field} className="flex flex-wrap items-center gap-1.5">
                <span className="text-navy-500 dark:text-navy-400">{fieldLabel(field, script)}:</span>
                <span className="text-navy-400 line-through dark:text-navy-500">{formatValue(field, before, script)}</span>
                <span aria-hidden className="text-navy-400">→</span>
                <span className="font-semibold text-navy-900 dark:text-navy-50">{formatValue(field, after, script)}</span>
              </li>
            );
          })}
        </ul>

        {req.note && <p className="mt-3 text-sm text-navy-600 dark:text-navy-300">„{display(req.note, script)}“</p>}
        {req.decisionNote && (
          <p className="mt-2 text-xs text-navy-500 dark:text-navy-400">
            {display("Napomena uz odluku", script)}: {display(req.decisionNote, script)}
          </p>
        )}

        {req.status === "pending" && (
          <div className="mt-4 space-y-3 border-t border-navy-100 pt-4 dark:border-navy-800">
            {own ? (
              <p className="field-hint">{display("Svoj zahtev ne možete sami da odobrite.", script)}</p>
            ) : (
              <>
                <input
                  aria-label={display("Napomena uz odluku", script)}
                  className="input"
                  maxLength={500}
                  placeholder={display("Napomena uz odluku (opciono)", script)}
                  value={notes[req.id] ?? ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => decide(row, "approved")}>
                    {display("Odobri izmenu", script)}
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(row, "rejected")}>
                    {display("Odbij zahtev", script)}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </li>
    );
  }

  if (loading) return <p className="card p-6 text-sm text-navy-500">{display("Učitavam zahteve...", script)}</p>;

  return (
    <div className="space-y-5">
      {loadError && <p role="alert" className="status-error">{display(loadError, script)}</p>}
      {error && <p role="alert" className="status-error">{display(error, script)}</p>}
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}

      <section>
        <h2 className="section-title">{display("Za odobrenje", script)}</h2>
        {pending.length === 0 ? (
          <p className="surface mt-3 p-5 text-sm text-navy-500 dark:text-navy-400">
            {display("Nema zahteva koji čekaju odobrenje.", script)}
          </p>
        ) : (
          <ul className="mt-3 space-y-3">{pending.map(renderRow)}</ul>
        )}
      </section>

      {decided.length > 0 && (
        <section>
          <h2 className="section-title">{display("Prethodne odluke", script)}</h2>
          <ul className="mt-3 space-y-3">{decided.slice(0, 20).map(renderRow)}</ul>
        </section>
      )}
    </div>
  );
}
