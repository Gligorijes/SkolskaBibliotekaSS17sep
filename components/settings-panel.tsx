"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { StepUpPrompt } from "@/components/step-up-prompt";
import { useStepUpRequest } from "@/lib/use-step-up";
import { display, type Script } from "@/lib/translit";
import { DEFAULT_LOAN_RULES, type LoanRules } from "@/services/loan-rules";
import { useDeferredEffect } from "@/lib/use-deferred-effect";

interface SettingRow {
  key: string;
  value: unknown;
  updatedAt?: string;
}

const SETTING_LABELS: Record<string, string> = {
  library_hours: "Radno vreme biblioteke",
  system_locked: "Sistem zaključan",
};

const DAYS: Array<[key: string, label: string]> = [
  ["ponedeljak", "Ponedeljak"],
  ["utorak", "Utorak"],
  ["sreda", "Sreda"],
  ["cetvrtak", "Četvrtak"],
  ["petak", "Petak"],
  ["subota", "Subota"],
  ["nedelja", "Nedelja"],
];

function asRecord(value: unknown): Partial<LoanRules> {
  return value && typeof value === "object" ? (value as Partial<LoanRules>) : {};
}

function SettingValue({ settingKey, value }: { settingKey: string; value: unknown }) {
  if (settingKey === "library_hours" && value && typeof value === "object") {
    const hours = value as Record<string, unknown>;
    return (
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[8rem_auto]">
        {DAYS.filter(([key]) => key in hours).map(([key, label]) => (
          <div key={key} className="contents">
            <dt className="text-navy-500 dark:text-navy-400">{label}</dt>
            <dd className="font-medium text-navy-800 dark:text-navy-100">
              {String(hours[key]).replace("-", "–")}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  if (typeof value === "boolean") return <span>{value ? "Da" : "Ne"}</span>;
  if (typeof value === "string") return <span>{value}</span>;
  if (value === null || value === undefined) return <span className="text-navy-400">—</span>;
  return <span className="break-all font-mono text-xs">{JSON.stringify(value)}</span>;
}

export function SettingsPanel({ script }: { script: Script }) {
  const { request, challenge, confirm, cancel, busy, error, setError } = useStepUpRequest();
  const [items, setItems] = useState<SettingRow[]>([]);
  const [rules, setRules] = useState<LoanRules>(DEFAULT_LOAN_RULES);
  const [domains, setDomains] = useState("ss17sep.edu.rs");
  const [emailDomains, setEmailDomains] = useState("ss17sep.edu.rs");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Greška.");
      const rows = (data.items ?? []) as SettingRow[];
      setItems(rows);
      const found = rows.find((r) => r.key === "loan_rules");
      if (found) setRules({ ...DEFAULT_LOAN_RULES, ...asRecord(found.value) });
      const dom = rows.find((r) => r.key === "allowed_google_domains");
      if (dom && Array.isArray(dom.value)) setDomains((dom.value as string[]).join(", "));
      const mailDom = rows.find((r) => r.key === "allowed_email_domains");
      if (mailDom && Array.isArray(mailDom.value)) setEmailDomains((mailDom.value as string[]).join(", "));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Greška.");
    }
  }, [setError]);

  useDeferredEffect(load);

  function save(key: string, value: unknown, done?: () => void) {
    setMessage("");
    void request(
      () =>
        fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, value }),
        }),
      () => {
        setMessage(display("Podešavanje je sačuvano.", script));
        done?.();
        void load();
      },
    );
  }

  const num = (k: keyof LoanRules) => ({
    type: "number" as const,
    min: 0,
    value: String(rules[k] ?? 0),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setRules((r) => ({ ...r, [k]: Number(e.target.value) })),
  });

  return (
    <div className="space-y-5">
      {challenge && (
        <StepUpPrompt script={script} busy={busy} error={error} onConfirm={confirm} onCancel={cancel} />
      )}
      {!challenge && error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{display(error, script)}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Pravila pozajmica", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Izmena zahteva ponovnu potvrdu identiteta i upisuje se u audit log.", script)}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="studentDays">{display("Rok za učenike (dani)", script)}</Label>
            <Input id="studentDays" {...num("studentDays")} />
          </div>
          <div>
            <Label htmlFor="studentMaxBooks">{display("Maks. knjiga za učenika", script)}</Label>
            <Input id="studentMaxBooks" {...num("studentMaxBooks")} />
          </div>
          <div>
            <Label htmlFor="teacherDays">{display("Rok za nastavnike (dani)", script)}</Label>
            <Input id="teacherDays" {...num("teacherDays")} />
          </div>
          <div>
            <Label htmlFor="teacherMaxBooks">{display("Maks. knjiga za nastavnika", script)}</Label>
            <Input id="teacherMaxBooks" {...num("teacherMaxBooks")} />
          </div>
          <div>
            <Label htmlFor="maxRenewals">{display("Broj produženja", script)}</Label>
            <Input id="maxRenewals" {...num("maxRenewals")} />
          </div>
          <div>
            <Label htmlFor="renewalDays">{display("Produženje (dani)", script)}</Label>
            <Input id="renewalDays" {...num("renewalDays")} />
          </div>
          <div>
            <Label htmlFor="reservationPickupDays">{display("Preuzimanje rezervacije (dani)", script)}</Label>
            <Input id="reservationPickupDays" {...num("reservationPickupDays")} />
          </div>
          <div className="flex items-end gap-2 pb-1">
            <input
              id="blockIfOverdue"
              type="checkbox"
              className="h-5 w-5"
              checked={Boolean(rules.blockIfOverdue)}
              onChange={(e) => setRules((r) => ({ ...r, blockIfOverdue: e.target.checked }))}
            />
            <Label htmlFor="blockIfOverdue" className="mb-0">
              {display("Blokiraj pozajmicu dok postoji kašnjenje", script)}
            </Label>
          </div>
        </div>
        <Button className="mt-4" onClick={() => save("loan_rules", rules)} disabled={busy}>
          {display("Sačuvaj pravila", script)}
        </Button>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Dozvoljeni domeni za Google prijavu", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Razdvojite domene zarezom. Samo postojeći nalozi sa ovih domena mogu da se prijave.", script)}
        </p>
        <div className="mt-4">
          <Label htmlFor="domains">{display("Domeni", script)}</Label>
          <Input
            id="domains"
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            placeholder="ss17sep.edu.rs, skola.ss17sep.edu.rs"
          />
        </div>
        <Button
          className="mt-4"
          onClick={() =>
            save(
              "allowed_google_domains",
              domains.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean),
            )
          }
          disabled={busy}
        >
          {display("Sačuvaj domene", script)}
        </Button>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">{display("Dozvoljeni domeni za školske mejlove", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Važi za nove naloge i uvoz iz CSV-a. Postojeći nalozi se ne menjaju.", script)}
        </p>
        <div className="mt-4">
          <Label htmlFor="emailDomains">{display("Domeni", script)}</Label>
          <Input
            id="emailDomains"
            value={emailDomains}
            onChange={(e) => setEmailDomains(e.target.value)}
            placeholder="ss17sep.edu.rs"
          />
        </div>
        <Button
          className="mt-4"
          onClick={() =>
            save(
              "allowed_email_domains",
              emailDomains.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean),
            )
          }
          disabled={busy}
        >
          {display("Sačuvaj domene", script)}
        </Button>
      </section>

      <section className="card p-5 text-sm">
        <h2 className="text-lg font-bold">{display("Ostala podešavanja", script)}</h2>
        <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">
          {display("Vrednosti koje sistem trenutno koristi.", script)}
        </p>
        <div className="mt-3 divide-y">
          {items.filter((i) => i.key !== "loan_rules" && i.key !== "allowed_google_domains").map((i) => (
            <div key={i.key} className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
              <p className="font-medium text-navy-700 dark:text-navy-200">
                {display(SETTING_LABELS[i.key] ?? i.key.replaceAll("_", " "), script)}
              </p>
              <div className="text-navy-600 dark:text-navy-300">
                <SettingValue settingKey={i.key} value={i.value} />
              </div>
            </div>
          ))}
          {items.length === 0 && <p className="py-3 text-navy-500 dark:text-navy-400">{display("Nema podešavanja.", script)}</p>}
        </div>
      </section>
    </div>
  );
}
