"use client";

import { apiFetch } from "@/lib/api-client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { BookForm, type BookFormValues } from "@/components/book-form";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { statusLabel } from "@/lib/i18n";

export interface ManagedCopy {
  id: string;
  inventoryNumber: string;
  barcode: string;
  status: string;
}

export interface ManagedBook {
  form: BookFormValues;
  discarded: boolean;
  copies: ManagedCopy[];
}

const STATUSES = [
  "available", "loaned", "reserved", "repair", "lost", "discarded",
] as const;

function newCopyDraft() {
  const seed = Date.now().toString(36).toUpperCase().slice(-6);
  return { inventoryNumber: `INV-${seed}`, barcode: `BAR-${seed}`, note: "" };
}

/**
 * lista fonda sa svim alatkama: izmena podataka, dodavanje primerka,
 * promena statusa primerka i trajno brisanje knjige.
 */
export function BookManager({ items, script }: { items: ManagedBook[]; script: Script }) {
  const { request, challenge, confirm, cancel, busy, error } = useStepUpRequest();
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({ inventoryNumber: "", barcode: "", note: "" });
  const [localError, setLocalError] = useState("");
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null);

  // Potvrda brisanja ističe sama od sebe posle 6 s (ako korisnik ne klikne ponovo).
  useEffect(() => {
    if (!confirmPurgeId) return;
    const timer = setTimeout(() => setConfirmPurgeId(null), 6000);
    return () => clearTimeout(timer);
  }, [confirmPurgeId]);

  function close() {
    setOpen(null);
    setLocalError("");
  }

  function refresh() {
    // `router.refresh()` na ovom build-u ne osvežava server podatke pouzdano;
    // pun reload garantuje da lista prikazuje stanje baze posle izmene.
    window.location.reload();
  }

  function openCopyForm(book: ManagedBook) {
    setDraft(newCopyDraft());
    setLocalError("");
    setOpen(`copy:${book.form.id}`);
  }

  async function saveCopy(book: ManagedBook) {
    setLocalError("");
    try {
      const res = await apiFetch(`/api/books/${book.form.id}/copies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      refresh();
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Greška.");
    }
  }

  function changeStatus(copyId: string, status: string) {
    setLocalError("");
    void request(
      () =>
        apiFetch(`/api/copies/${copyId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }),
      () => refresh(),
    );
  }

  function purge(book: ManagedBook) {
    // Dvoklik potvrda umesto window.confirm (nema ga na mobilnim pregledačima,
    // blokiraju ga popup-blockeri i čitači ekrana ga čitaju loše).
    if (confirmPurgeId !== book.form.id) {
      setConfirmPurgeId(book.form.id);
      return;
    }
    setConfirmPurgeId(null);
    setLocalError("");
    void request(
      () => apiFetch(`/api/books/${book.form.id}/purge`, { method: "DELETE" }),
      () => refresh(),
    );
  }

  if (items.length === 0) {
    return (
      <div className="card p-6 text-center text-navy-500 dark:text-navy-400">
        {display("Fond je prazan. Dodajte prvu knjigu obrascem iznad.", script)}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="status-error">{display(error, script)}</p>}

      <ul className="space-y-3">
        {items.map((book) => {
          const available = book.copies.filter((c) => c.status === "available").length;
          const key = book.form.id;
          return (
            <li key={key} className="card card-hover p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900 dark:text-navy-50">
                    {display(book.form.title, script)}
                  </p>
                  <p className="text-sm text-navy-500 dark:text-navy-400">
                    {display(book.form.authors.join(", "), script)}
                    {book.form.isbn && <span className="ml-2 opacity-70">ISBN {book.form.isbn}</span>}
                  </p>
                  <p className="mt-1 text-xs text-navy-500 dark:text-navy-400">
                    {display("Primerci", script)}: {available} / {book.copies.length}
                    {book.discarded && (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                        {display("Otpisana", script)}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => (open === `edit:${key}` ? close() : (setLocalError(""), setOpen(`edit:${key}`)))}
                  >
                    {display("Izmeni", script)}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => (open === `copy:${key}` ? close() : openCopyForm(book))}
                  >
                    {display("Dodaj primerak", script)}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => purge(book)}
                    disabled={busy}
                    aria-label={
                      confirmPurgeId === book.form.id
                        ? display(
                            `Potvrdi trajno brisanje knjige „${book.form.title}“ i svih njenih primeraka — ovo se ne može poništiti.`,
                            script,
                          )
                        : display(`Trajno obrisati knjigu „${book.form.title}“`, script)
                    }
                  >
                    {confirmPurgeId === book.form.id
                      ? display("Klikni ponovo: trajno brišem", script)
                      : display("Obriši", script)}
                  </Button>
                </div>
              </div>

              {book.copies.length > 0 && (
                <div className="mt-3 rounded-xl border border-navy-100 p-3 dark:border-navy-800">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-500 dark:text-navy-400">
                    {display("Fizički primerci", script)}
                  </p>
                  <ul className="space-y-2">
                    {book.copies.map((copy) => (
                      <li key={copy.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-mono text-xs text-navy-700 dark:text-navy-200">
                          {copy.inventoryNumber} · {copy.barcode}
                        </span>
                        <label className="flex items-center gap-2">
                          <span className="sr-only">{display("Status primerka", script)}</span>
                          <select
                            value={copy.status}
                            onChange={(e) => changeStatus(copy.id, e.target.value)}
                            className="input min-h-touch rounded-xl px-2 py-1.5 text-xs"
                          >
                            {STATUSES.map((value) => (
                              <option key={value} value={value}>{statusLabel(value, script)}</option>
                            ))}
                          </select>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {localError && open?.includes(key) && (
                <p role="alert" className="status-error mt-3">{display(localError, script)}</p>
              )}

              {open === `edit:${key}` && (
                <div className="mt-4">
                  <BookForm
                    script={script}
                    initial={book.form}
                    onSaved={refresh}
                    onCancel={close}
                  />
                </div>
              )}

              {open === `copy:${key}` && (
                <form
                  className="mt-4 space-y-3 rounded-xl border bg-slate-50 p-4 dark:bg-slate-800"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveCopy(book);
                  }}
                >
                  <p className="font-semibold">{display("Novi primerak", script)}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor={`inv-${key}`}>{display("Inventarni broj", script)}</Label>
                      <Input
                        id={`inv-${key}`}
                        required
                        maxLength={64}
                        value={draft.inventoryNumber}
                        onChange={(e) => setDraft((d) => ({ ...d, inventoryNumber: e.target.value }))}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`bar-${key}`}>{display("Barkod", script)}</Label>
                      <Input
                        id={`bar-${key}`}
                        required
                        maxLength={64}
                        value={draft.barcode}
                        onChange={(e) => setDraft((d) => ({ ...d, barcode: e.target.value }))}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor={`note-${key}`}>{display("Napomena", script)}</Label>
                      <Input
                        id={`note-${key}`}
                        maxLength={1000}
                        value={draft.note}
                        onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm">{display("Dodaj primerak", script)}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={close}>
                      {display("Otkaži", script)}
                    </Button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
