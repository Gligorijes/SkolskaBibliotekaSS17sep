"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "./scanner";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { FormMessage } from "./form-message";
import { display, type Script } from "@/lib/translit";
import { formatDate } from "@/lib/dates";
import { normalizeMemberCode } from "@/lib/member-code";

type BookResult = { id: string; title: string; authors: string | null };
type SelectedBook = { id: string; title: string; barcode: string; inventoryNumber: string };
type Member = {
  id: string;
  firstName: string;
  lastName: string;
  memberNumber: string;
  grade: number | null;
  department: string | null;
  role: string;
  accountStatus: string;
  isActive: boolean;
  activeLoans: number;
};

function authorList(raw: string | null): string {
  if (!raw) return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((a): a is string => typeof a === "string").join(", ");
  } catch {
    // Polje može biti i običan tekst iz starijih uvoza.
  }
  return raw;
}

/**
 * Brzo izdavanje: 1) izaberi knjigu, 2) skeniraj člansku karticu učenika,
 * 3) potvrdi. Skeniranje QR-a sa kartice i ručni unos članskog broja rade
 * identično (prefiks SB17SEP: se uklanja na serveru).
 */
export function QuickLoan({ script }: { script: Script }) {
  const [query, setQuery] = useState("");
  const [books, setBooks] = useState<BookResult[]>([]);
  const [selected, setSelected] = useState<SelectedBook | null>(null);
  const [memberCode, setMemberCode] = useState("");
  const [member, setMember] = useState<Member | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Fokus nikad ne sme da ostane na uklonjenom dugmetu (2. i 3. korak).
  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId) stepRef.current?.focus();
  }, [selectedId]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setSearching(true);
    try {
      const url = new URL("/api/books", window.location.origin);
      url.searchParams.set("available", "true");
      url.searchParams.set("limit", "8");
      if (query.trim()) url.searchParams.set("q", query.trim());
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { items: BookResult[] };
      setBooks(data.items);
    } catch {
      setError(display("Pretraga knjiga trenutno nije dostupna.", script));
    } finally {
      setSearching(false);
    }
  }

  async function selectBook(book: BookResult) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(`/api/bibliotekar/izdavanje?bookId=${encodeURIComponent(book.id)}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { copies: Array<{ barcode: string; inventoryNumber: string }> };
      const copy = data.copies[0];
      if (!copy) {
        setError(display("Ova knjiga nema slobodan primerak.", script));
        return;
      }
      setSelected({
        id: book.id,
        title: book.title,
        barcode: copy.barcode,
        inventoryNumber: copy.inventoryNumber,
      });
      setBooks([]);
      setQuery("");
      setAnnouncement(display("Knjiga je izabrana. Skenirajte člansku karticu.", script));
    } catch {
      setError(display("Ne mogu da učitam slobodne primerke. Pokušaj ponovo.", script));
    } finally {
      setBusy(false);
    }
  }

  async function scanMember(raw: string) {
    const code = normalizeMemberCode(raw);
    setMemberCode(code);
    setMember(null);
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/bibliotekar/izdavanje?clan=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? display("Članska kartica nije pronađena.", script));
        setMemberCode("");
        return;
      }
      setMember(data.member as Member);
      setAnnouncement(
        `${display("Pronađen član", script)}: ${(data.member as Member).firstName} ${(data.member as Member).lastName}`,
      );
    } catch {
      setError(display("Provera članske karte nije uspela.", script));
      setMemberCode("");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!selected || !member) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberNumber: memberCode, barcode: selected.barcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? display("Greška pri izdavanju.", script));
        return;
      }
      const successText = `${data.borrower} – ${data.book} · ${display("rok", script)} ${formatDate(data.dueAt)}`;
      setResult({ ok: true, text: successText });
      setSelected(null);
      setMember(null);
      setMemberCode("");
      setAnnouncement(`${display("Knjiga je izdata", script)}. ${successText}`);
      requestAnimationFrame(() => searchRef.current?.focus());
      router.refresh();
    } catch {
      setError(display("Greška pri izdavanju.", script));
    } finally {
      setBusy(false);
    }
  }

  const memberValid = !!member && member.isActive && member.accountStatus === "active";

  return (
    <div className="space-y-3" aria-busy={busy}>
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <Step script={script} n={1} active={!selected} done={!!selected} label={display("Izaberi knjigu", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step script={script} n={2} active={!!selected && !memberValid} done={memberValid} label={display("Članska kartica", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step script={script} n={3} active={!!selected && memberValid} done={false} label={display("Izdaj", script)} />
      </div>
      <p aria-live="polite" className="sr-only">{announcement}</p>

      {!selected ? (
        <div className="card space-y-3 p-4">
          <form onSubmit={search} className="flex flex-wrap gap-2">
            <div className="min-w-0 flex-1">
              <Label htmlFor="izdavanje-pretraga">{display("Knjiga (naslov ili autor)", script)}</Label>
              <Input
                ref={searchRef}
                id="izdavanje-pretraga"
                data-testid="izdavanje-pretraga"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={display("Pretraži fond", script)}
                autoComplete="off"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={searching || busy}>
                {searching ? display("Tražim...", script) : display("Pretraži", script)}
              </Button>
            </div>
          </form>
          {books.length > 0 && (
            <ul className="space-y-2" aria-label={display("Rezultati pretrage", script)}>
              {books.map((book) => (
                <li key={book.id}>
                  <button
                    type="button"
                    data-testid={`izdavanje-rezultat-${book.id}`}
                    onClick={() => void selectBook(book)}
                    disabled={busy}
                    className="w-full rounded-lg border border-navy-200 p-3 text-left transition hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-none dark:border-navy-700 dark:hover:bg-navy-800"
                  >
                    <span className="block font-medium text-navy-900 dark:text-navy-50">{display(book.title, script)}</span>
                    {authorList(book.authors) && (
                      <span className="mt-0.5 block text-sm text-navy-500 dark:text-navy-400">{authorList(book.authors)}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {query && books.length === 0 && !searching && (
            <p className="text-sm text-navy-500 dark:text-navy-400">
              {display("Nema slobodnih primeraka za taj pojam.", script)}
            </p>
          )}
        </div>
      ) : (
        <div ref={stepRef} tabIndex={-1} className="card space-y-2 p-4 outline-none">
          <p className="eyebrow">{display("Izabrana knjiga", script)}</p>
          <p className="font-medium text-navy-900 dark:text-navy-50">{display(selected.title, script)}</p>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            {display("Primerak", script)}: {selected.inventoryNumber} · {selected.barcode}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setSelected(null);
              setMember(null);
              setMemberCode("");
            }}
          >
            {display("Promeni knjigu", script)}
          </Button>
        </div>
      )}

      {selected && (
        <div data-testid="izdavanje-clan">
          <Scanner
            script={script}
            label="Članska kartica učenika"
            placeholder={display("UC-0001 ili skeniraj QR sa kartice", script)}
            disabled={busy}
            onScan={(value) => void scanMember(value)}
          />
          {member && (
            <p className="mt-2 text-sm" role="status">
              <strong>{display("Učenik", script)}:</strong> {member.firstName} {member.lastName}
              {" · "}{display("članski broj", script)} {member.memberNumber}
              {member.grade ? ` · ${member.grade}. ${display("razred", script)}` : ""}
              {member.department ? ` · ${member.department}` : ""}
            </p>
          )}
          {member && !memberValid && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400" role="alert">
              {display("Član nije aktivan za nove pozajmice.", script)}
            </p>
          )}
          {memberValid && member.activeLoans > 0 && (
            <p className="mt-2 text-sm text-navy-500 dark:text-navy-400">
              {display("Trenutne pozajmice", script)}: {member.activeLoans}
            </p>
          )}
        </div>
      )}

      {selected && memberValid && (
        <Button data-testid="izdavanje-potvrdi" onClick={() => void confirm()} disabled={busy} className="w-full">
          {busy ? display("Izdajem...", script) : display("Potvrdi pozajmicu", script)}
        </Button>
      )}

      {error && <FormMessage kind="error">{error}</FormMessage>}
      {result && <FormMessage kind={result.ok ? "success" : "error"}>{result.text}</FormMessage>}
    </div>
  );
}

function Step({ n, active, done, label, script }: { n: number; active: boolean; done: boolean; label: string; script: Script }) {
  const state = done ? "završeno" : active ? "trenutno" : "predstojeći";
  return (
    <span
      aria-current={active ? "step" : undefined}
      aria-label={`${n}. ${label} – ${display(state, script)}`}
      className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs ${active ? "bg-school-700 text-white" : done ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" : "bg-slate-100 text-navy-500 dark:text-navy-400 dark:bg-slate-800"}`}
    >
      {done ? "✓" : n}. <span aria-hidden>{label}</span>
    </span>
  );
}
