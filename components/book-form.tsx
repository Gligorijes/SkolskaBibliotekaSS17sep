"use client";

import { apiFetch } from "@/lib/api-client";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { FormMessage } from "@/components/form-message";
import { display, type Script } from "@/lib/translit";

interface IsbnResult {
  found: boolean;
  book?: {
    title: string;
    subtitle: string | null;
    authors: string[];
    publisher: string | null;
    publishYear: number | null;
    isbn: string;
    pages: number | null;
    category: string | null;
    description: string | null;
    coverUrl: string | null;
    language: string | null;
  };
}

/** Početne vrednosti za izmenu; bez njih obrazac radi kao unos nove knjige. */
export interface BookFormValues {
  id: string;
  title: string;
  subtitle: string;
  authors: string[];
  publisher: string;
  publishYear: number | null;
  isbn: string;
  udk: string;
  category: string;
  language: string;
  pages: number | null;
  description: string;
  coverUrl: string;
}

const empty = {
  title: "", subtitle: "", authors: "", publisher: "", publishYear: "", isbn: "",
  udk: "", category: "", pages: "", description: "", coverUrl: "", language: "srpski",
};

function formFromInitial(initial?: BookFormValues) {
  return {
    ...empty,
    ...(initial && {
      title: initial.title,
      subtitle: initial.subtitle ?? "",
      authors: initial.authors.join(", "),
      publisher: initial.publisher ?? "",
      publishYear: initial.publishYear ? String(initial.publishYear) : "",
      isbn: initial.isbn ?? "",
      udk: initial.udk ?? "",
      category: initial.category ?? "",
      pages: initial.pages ? String(initial.pages) : "",
      description: initial.description ?? "",
      coverUrl: initial.coverUrl ?? "",
      language: initial.language ?? "srpski",
    }),
  };
}

export function BookForm({
  script,
  initial,
  onSaved,
  onCancel,
}: {
  script: Script;
  initial?: BookFormValues;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState(() => formFromInitial(initial));
  const [savedForm, setSavedForm] = useState(() => formFromInitial(initial));
  const [copies, setCopies] = useState("1");
  const [isbn, setIsbn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const set = (key: keyof typeof empty, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const editing = Boolean(initial);
  const dirty = JSON.stringify(form) !== JSON.stringify(savedForm) || (!editing && copies !== "1");

  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Više instanci forme može biti na stranici (unos + izmena) – ID-jevi moraju biti jedinstveni.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  async function lookup() {
    const clean = isbn.replace(/[^0-9X]/gi, "");
    if (clean.length < 10) {
      setError(display("Unesite validan ISBN (10 ili 13 cifara).", script));
      return;
    }
    setIsbn(clean);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch(`/api/isbn?isbn=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as IsbnResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      if (!data.found || !data.book) {
        setMessage(display("Knjiga sa tim ISBN-om nije pronađena. Unesite podatke ručno.", script));
        return;
      }
      const b = data.book;
      setIsbn(b.isbn || clean);
      setForm((f) => ({
        ...f,
        title: b.title || f.title,
        subtitle: b.subtitle ?? "",
        authors: b.authors.join(", ") || f.authors,
        publisher: b.publisher ?? "",
        publishYear: b.publishYear ? String(b.publishYear) : "",
        isbn: b.isbn || f.isbn,
        pages: b.pages ? String(b.pages) : "",
        category: b.category ?? "",
        description: b.description ?? "",
        coverUrl: b.coverUrl ?? "",
        language: b.language ?? "srpski",
      }));
      setMessage(display("Podaci su popunjeni. Proverite ih pre snimanja.", script));
    } catch (e) {
      setError(e instanceof Error ? display(e.message, script) : display("Greška.", script));
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...form,
        authors: form.authors
          .split(/[,;]|\s+i\s+/i)
          .map((a) => a.trim())
          .filter(Boolean),
        publishYear: form.publishYear ? Number(form.publishYear) : null,
        pages: form.pages ? Number(form.pages) : null,
        // Prazan string nije validan URL za zod šemu.
        coverUrl: form.coverUrl.trim() || null,
      };
      const res = editing
        ? await apiFetch(`/api/books/${initial!.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await apiFetch("/api/books", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payload, copies: Number(copies) || 1 }),
          });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      if (editing) setSavedForm({ ...form });
      setMessage(
        display(editing ? "Knjiga je ažurirana." : "Knjiga je dodata u katalog.", script),
      );
      if (!editing) {
        setForm({ ...empty });
        setIsbn("");
        // Lista fonda je server komponenta – osveži je punim reload-om.
        window.location.reload();
      }
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <h2 className="section-title">
        {display(editing ? "Izmena knjige" : "Nova knjiga", script)}
      </h2>
      {!editing && (
        <div className="surface rounded-xl p-3">
          <Label htmlFor={fid("isbn-lookup")}>{display("Brzo popunjavanje po ISBN-u", script)}</Label>
          <div className="flex gap-2">
            <Input id={fid("isbn-lookup")} value={isbn} maxLength={32} onChange={(e) => setIsbn(e.target.value)} placeholder="978-..." />
            <Button type="button" variant="outline" onClick={lookup} disabled={busy || !isbn}>
              {busy ? display("Tražim...", script) : display("Popuni", script)}
            </Button>
          </div>
        </div>
      )}
      {error && <FormMessage kind="error">{display(error, script)}</FormMessage>}
      {message && <FormMessage kind="success">{message}</FormMessage>}
      {dirty && !message && (
        <p role="status" className="text-xs font-medium text-gold-700 dark:text-gold-300">
          {display("Izmene još nisu snimljene.", script)}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={fid("title")}>{display("Naslov", script)}</Label>
          <Input id={fid("title")} required maxLength={400} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={fid("authors")}>{display("Autori (razdvojeni zarezom)", script)}</Label>
          <Input id={fid("authors")} required value={form.authors} onChange={(e) => set("authors", e.target.value)} />
        </div>
        <div><Label htmlFor={fid("publisher")}>{display("Izdavač", script)}</Label><Input id={fid("publisher")} maxLength={200} value={form.publisher} onChange={(e) => set("publisher", e.target.value)} /></div>
        <div><Label htmlFor={fid("year")}>{display("Godina", script)}</Label><Input id={fid("year")} type="number" min={1000} max={2200} value={form.publishYear} onChange={(e) => set("publishYear", e.target.value)} /></div>
        <div><Label htmlFor={fid("isbn-field")}>{display("ISBN", script)}</Label><Input id={fid("isbn-field")} maxLength={32} value={form.isbn} onChange={(e) => set("isbn", e.target.value)} /></div>
        <div><Label htmlFor={fid("udk")}>{display("Signatura / UDK", script)}</Label><Input id={fid("udk")} maxLength={64} value={form.udk} onChange={(e) => set("udk", e.target.value)} /></div>
        <div><Label htmlFor={fid("category")}>{display("Kategorija", script)}</Label><Input id={fid("category")} maxLength={120} value={form.category} onChange={(e) => set("category", e.target.value)} /></div>
        <div><Label htmlFor={fid("pages")}>{display("Broj stranica", script)}</Label><Input id={fid("pages")} type="number" min={1} max={10000} value={form.pages} onChange={(e) => set("pages", e.target.value)} /></div>
        {!editing && (
          <div><Label htmlFor={fid("copies")}>{display("Broj primeraka", script)}</Label><Input id={fid("copies")} type="number" min={1} max={50} value={copies} onChange={(e) => setCopies(e.target.value)} /></div>
        )}
        <div className="sm:col-span-2">
          <Label htmlFor={fid("description")}>{display("Opis", script)}</Label>
          <textarea id={fid("description")} className="input min-h-20 w-full" value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} loadingText={display("Snimam...", script)}>
          {display(editing ? "Sačuvaj izmene" : "Dodaj knjigu", script)}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            {display("Otkaži", script)}
          </Button>
        )}
      </div>
    </form>
  );
}
