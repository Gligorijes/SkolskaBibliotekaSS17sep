"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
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

const empty = {
  title: "", authors: "", publisher: "", publishYear: "", isbn: "",
  udk: "", category: "", pages: "", description: "", coverUrl: "", language: "srpski",
};

export function BookForm({ script }: { script: Script }) {
  const [form, setForm] = useState({ ...empty });
  const [copies, setCopies] = useState("1");
  const [isbn, setIsbn] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const set = (key: keyof typeof empty, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function lookup() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/isbn?isbn=${encodeURIComponent(isbn)}`);
      const data = (await res.json()) as IsbnResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      if (!data.found || !data.book) {
        setMessage(display("Knjiga sa tim ISBN-om nije pronađena.", script));
        return;
      }
      const b = data.book;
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
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          authors: form.authors
            .split(/[,;]|\s+i\s+/i)
            .map((a) => a.trim())
            .filter(Boolean),
          publishYear: form.publishYear ? Number(form.publishYear) : null,
          pages: form.pages ? Number(form.pages) : null,
          copies: Number(copies) || 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      setMessage(display("Knjiga je dodata u katalog.", script));
      setForm({ ...empty });
      setIsbn("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{display("Nova knjiga", script)}</h2>
      <div className="rounded-xl border bg-slate-50 p-3 dark:bg-slate-800">
        <Label htmlFor="isbn-lookup">{display("Brzo popunjavanje po ISBN-u", script)}</Label>
        <div className="flex gap-2">
          <Input id="isbn-lookup" value={isbn} maxLength={32} onChange={(e) => setIsbn(e.target.value)} placeholder="978-..." />
          <Button type="button" variant="outline" onClick={lookup} disabled={busy || !isbn}>
            {busy ? display("Tražim...", script) : display("Popuni", script)}
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="status-error">{display(error, script)}</p>}
      {message && <p role="status" className="status-ok">{message}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="title">{display("Naslov", script)}</Label>
          <Input id="title" required maxLength={400} value={form.title} onChange={(e) => set("title", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="authors">{display("Autori (razdvojeni zarezom)", script)}</Label>
          <Input id="authors" required value={form.authors} onChange={(e) => set("authors", e.target.value)} />
        </div>
        <div><Label htmlFor="publisher">{display("Izdavač", script)}</Label><Input id="publisher" maxLength={200} value={form.publisher} onChange={(e) => set("publisher", e.target.value)} /></div>
        <div><Label htmlFor="year">{display("Godina", script)}</Label><Input id="year" type="number" min={1000} max={2200} value={form.publishYear} onChange={(e) => set("publishYear", e.target.value)} /></div>
        <div><Label htmlFor="isbn-field">{display("ISBN", script)}</Label><Input id="isbn-field" maxLength={32} value={form.isbn} onChange={(e) => set("isbn", e.target.value)} /></div>
        <div><Label htmlFor="udk">{display("Signatura / UDK", script)}</Label><Input id="udk" maxLength={64} value={form.udk} onChange={(e) => set("udk", e.target.value)} /></div>
        <div><Label htmlFor="category">{display("Kategorija", script)}</Label><Input id="category" maxLength={120} value={form.category} onChange={(e) => set("category", e.target.value)} /></div>
        <div><Label htmlFor="pages">{display("Broj stranica", script)}</Label><Input id="pages" type="number" min={1} max={10000} value={form.pages} onChange={(e) => set("pages", e.target.value)} /></div>
        <div><Label htmlFor="copies">{display("Broj primeraka", script)}</Label><Input id="copies" type="number" min={1} max={50} value={copies} onChange={(e) => setCopies(e.target.value)} /></div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">{display("Opis", script)}</Label>
          <textarea id="description" className="input min-h-20 w-full" value={form.description} onChange={(e) => set("description", e.target.value)} />
        </div>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? display("Snimam...", script) : display("Dodaj knjigu", script)}
      </Button>
    </form>
  );
}
