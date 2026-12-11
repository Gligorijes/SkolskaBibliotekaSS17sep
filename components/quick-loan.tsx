"use client";

import { apiFetch } from "@/lib/api-client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, QrCode, Type } from "lucide-react";
import { Scanner } from "./scanner";
import { Button } from "./ui/button";
import { Input, Label } from "./ui/input";
import { FormMessage } from "./form-message";
import { display, type Script } from "@/lib/translit";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/dates";
import { normalizeMemberCode } from "@/lib/member-code";

type BookResult = { id: string; title: string; authors: string | null };
type SelectedBook = {
  id: string;
  title: string;
  barcode: string;
  inventoryNumber: string;
  copies?: Array<{ barcode: string; inventoryNumber: string }>;
};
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
  // Provera prisustva: ko izdaje mora da potvrdi da je član fizički prisutan.
  const [presenceConfirmed, setPresenceConfirmed] = useState(false);
  // Način unosa članske kartice: kamera (QR) ili ručni unos — razdvojeni tabovi
  // da korisnik uvek zna šta se od njega očekuje.
  const [memberTab, setMemberTab] = useState<"scan" | "manual">("scan");
  const searchRef = useRef<HTMLInputElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const memberTabs = [
    { id: "scan", label: display("Skeniraj QR", script), icon: QrCode },
    { id: "manual", label: display("Unesi ručno", script), icon: Type },
  ] as const;

  // Fokus nikad ne sme da ostane na uklonjenom dugmetu (2. i 3. korak).
  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId) stepRef.current?.focus();
  }, [selectedId]);

  // Na desktopu bez kamere „Skeniraj QR“ je prazan panel — odmah otvori ručni unos.
  useEffect(() => {
    let cancelled = false;
    const setManual = () => {
      if (!cancelled) setMemberTab("manual");
    };
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

    // Bez mediaDevices nema ni kamere; odlazak u manual ide kroz mikro-zadatak
    // da se setState ne poziva sinhrono unutar efekta.
    if (!navigator.mediaDevices?.enumerateDevices) {
      queueMicrotask(setManual);
      return () => {
        cancelled = true;
      };
    }

    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return;
        const hasCamera = devices.some((device) => device.kind === "videoinput");
        if (!hasCamera || !coarsePointer) setMemberTab("manual");
      })
      .catch(setManual);
    return () => {
      cancelled = true;
    };
  }, []);

  // Kad je ručni tab aktivan, tastatura odmah može da kuca članski broj.
  useEffect(() => {
    if (memberTab === "manual" && selectedId) {
      const frame = requestAnimationFrame(() => manualInputRef.current?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [memberTab, selectedId]);

  function focusTab(id: (typeof memberTabs)[number]["id"]) {
    requestAnimationFrame(() => document.getElementById(`izdavanje-tab-${id}`)?.focus());
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    switch (event.key) {
      case "ArrowRight":
        nextIndex = (index + 1) % memberTabs.length;
        break;
      case "ArrowLeft":
        nextIndex = (index - 1 + memberTabs.length) % memberTabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = memberTabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const nextId = memberTabs[nextIndex].id;
    setMemberTab(nextId);
    focusTab(nextId);
  }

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
      const res = await apiFetch(url.toString());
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
      const res = await apiFetch(`/api/bibliotekar/izdavanje?bookId=${encodeURIComponent(book.id)}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { copies: Array<{ barcode: string; inventoryNumber: string }> };
      if (!data.copies.length) {
        setError(display("Ova knjiga nema slobodan primerak.", script));
        return;
      }
      // Prikazuje sve slobodne primerke da bibliotekar izabere/skenira konkretan
      setSelected({
        id: book.id,
        title: book.title,
        barcode: "",
        inventoryNumber: "",
        copies: data.copies,
      });
      setBooks([]);
      setQuery("");
      setAnnouncement(display("Izaberite ili skenirajte primerak.", script));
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
      const res = await apiFetch(`/api/bibliotekar/izdavanje?clan=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(display(String(data.error ?? ""), script) || display("Članska kartica nije pronađena.", script));
        setMemberCode("");
        return;
      }
      setMember(data.member as Member);
      setPresenceConfirmed(false);
      setAnnouncement(
        `${display("Pronađen član", script)}: ${display(`${(data.member as Member).firstName} ${(data.member as Member).lastName}`, script)}`,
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
      const res = await apiFetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberNumber: memberCode,
          barcode: selected.barcode,
          presenceConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(display(String(data.error ?? ""), script) || display("Greška pri izdavanju.", script));
        return;
      }
      const successText = `${display(String(data.borrower ?? ""), script)} – ${display(String(data.book ?? ""), script)} · ${display("rok", script)} ${formatDate(data.dueAt)}`;
      setResult({ ok: true, text: successText });
      setSelected(null);
      setMember(null);
      setMemberCode("");
      setPresenceConfirmed(false);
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
        <Step script={script} n={1} active={!selected || !selected?.barcode} done={!!selected?.barcode} label={display("Izaberi knjigu", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step script={script} n={2} active={!!selected?.barcode && !memberValid} done={memberValid} label={display("Članska kartica", script)} />
        <span aria-hidden className="text-navy-300">→</span>
        <Step script={script} n={3} active={!!selected?.barcode && memberValid} done={false} label={display("Izdaj", script)} />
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
          {selected.copies && selected.copies.length > 0 && !selected.barcode ? (
            <div className="space-y-2">
              <p className="text-sm text-navy-600 dark:text-navy-300">
                {display("Dostupni primerci", script)}:
              </p>
              <ul className="space-y-1" role="list" aria-label={display("Izbor primerka", script)}>
                {selected.copies.map((copy) => (
                  <li key={copy.barcode}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected((prev) => prev ? { ...prev, barcode: copy.barcode, inventoryNumber: copy.inventoryNumber } : null);
                        setAnnouncement(display("Primerak je izabran. Skenirajte člansku karticu.", script));
                      }}
                      disabled={busy}
                      className="w-full rounded-lg border border-navy-200 p-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-none dark:border-navy-700 dark:hover:bg-navy-800"
                    >
                      <span className="font-mono text-sm text-navy-900 dark:text-navy-50">{copy.barcode}</span>
                      <span className="text-xs text-navy-500 dark:text-navy-400"> · {copy.inventoryNumber}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-navy-500 dark:text-navy-400">
                {display("Takođe možete skenirati barkod primerka.", script)}
              </p>
              <Scanner
                script={script}
                label="Barkod primerka"
                bare
                hideManual
                disabled={busy}
                onScan={(value) => {
                  const match = selected.copies?.find((c) => c.barcode === value.trim());
                  if (match) {
                    setSelected((prev) => prev ? { ...prev, barcode: match.barcode, inventoryNumber: match.inventoryNumber } : null);
                    setAnnouncement(display("Primerak je izabran. Skenirajte člansku karticu.", script));
                  } else {
                    setError(display("Skenirani barkod ne pripada dostupnim primercima ove knjige.", script));
                  }
                }}
              />
            </div>
          ) : selected.barcode ? (
            <>
              <p className="text-sm text-navy-500 dark:text-navy-400">
                {display("Primerak", script)}: {selected.inventoryNumber} · {selected.barcode}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSelected((prev) => prev ? { ...prev, barcode: "", inventoryNumber: "" } : null);
                }}
              >
                {display("Promeni primerak", script)}
              </Button>
            </>
          ) : (
            <p className="text-sm text-red-600 dark:text-red-400">{display("Nema dostupnih primeraka.", script)}</p>
          )}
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
        <div data-testid="izdavanje-clan" className="card space-y-3 p-4">
          <div
            role="tablist"
            aria-label={display("Način unosa članske kartice", script)}
            className="flex gap-1 rounded-xl border border-navy-100 bg-navy-50/70 p-0.5 dark:border-navy-800 dark:bg-navy-900/70"
          >
            {memberTabs.map((tab, index) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`izdavanje-tab-${tab.id}`}
                aria-selected={memberTab === tab.id}
                aria-controls={`izdavanje-clan-panel-${tab.id}`}
                tabIndex={memberTab === tab.id ? 0 : -1}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                onClick={() => setMemberTab(tab.id)}
                className={cn(
                  "flex min-h-touch flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition",
                  memberTab === tab.id
                    ? "bg-white text-navy-900 shadow-card dark:bg-navy-800 dark:text-navy-50"
                    : "text-navy-500 hover:text-navy-800 dark:text-navy-400 dark:hover:text-navy-100",
                )}
              >
                <tab.icon size={14} aria-hidden />
                {tab.label}
              </button>
            ))}
          </div>

          <div
            role="tabpanel"
            id="izdavanje-clan-panel-scan"
            aria-labelledby="izdavanje-tab-scan"
            hidden={memberTab !== "scan"}
          >
            <Scanner
              script={script}
              label="Članska kartica učenika"
              bare
              hideManual
              disabled={busy}
              onScan={(value) => void scanMember(value)}
            />
          </div>

          <div
            role="tabpanel"
            id="izdavanje-clan-panel-manual"
            aria-labelledby="izdavanje-tab-manual"
            hidden={memberTab !== "manual"}
          >
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const value = memberCode.trim();
                if (value) void scanMember(value);
              }}
            >
              <div className="min-w-0 flex-1">
                <Label htmlFor="izdavanje-clan-rucno">{display("Članski broj", script)}</Label>
                <Input
                  ref={manualInputRef}
                  id="izdavanje-clan-rucno"
                  data-testid="izdavanje-clan-rucno"
                  value={memberCode}
                  onChange={(e) => setMemberCode(e.target.value)}
                  placeholder="UC-0001"
                  inputMode="text"
                  autoComplete="off"
                  disabled={busy}
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={busy || !memberCode.trim()}>
                  {display("Potvrdi", script)}
                </Button>
              </div>
            </form>
          </div>

          {member && (
            <p className="mt-2 text-sm" role="status">
              <strong>{display("Učenik", script)}:</strong> {display(`${member.firstName} ${member.lastName}`, script)}
              {" · "}{display("članski broj", script)} {display(member.memberNumber, script)}
              {member.grade ? ` · ${member.grade}. ${display("razred", script)}` : ""}
              {member.department ? ` · ${display(member.department, script)}` : ""}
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

      {selected && selected.barcode && memberValid && (
        <div className="space-y-2">
          <label className="flex min-h-touch items-start gap-2 rounded-xl border border-navy-200 p-2.5 text-sm dark:border-navy-700">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
              checked={presenceConfirmed}
              onChange={(e) => setPresenceConfirmed(e.target.checked)}
              disabled={busy}
              data-testid="izdavanje-prisustvo"
            />
            <span>{display("Potvrđujem da je član fizički prisutan u biblioteci (provera prisustva).", script)}</span>
          </label>
          <Button
            data-testid="izdavanje-potvrdi"
            onClick={() => void confirm()}
            disabled={busy || !presenceConfirmed}
            className="w-full"
          >
            {busy ? display("Izdajem...", script) : display("Potvrdi pozajmicu", script)}
          </Button>
        </div>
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
      className={`flex items-center gap-1 rounded-full px-2 py-1 text-xs ${active ? "bg-school-700 text-white" : done ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" : "bg-slate-100 text-navy-500 dark:text-navy-400 dark:bg-slate-800"}`}
    >
      {/* Vizuelni znakovi su aria-hidden; čitač ekrana dobija ceo opis preko sr-only teksta (bez čitanja Unicode „✓“). */}
      {done ? <Check size={11} aria-hidden /> : <span aria-hidden>{n}.</span>}
      <span className="sr-only">{`${n}. ${label} – ${display(state, script)}`}</span>
      <span aria-hidden>{label}</span>
    </span>
  );
}
