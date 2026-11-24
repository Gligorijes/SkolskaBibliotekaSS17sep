"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3 } from "lucide-react";
import { display, type Script } from "@/lib/translit";

/** Meseci iz SQL-a (`to_char(..., 'Mon')`) → srpski nazivi. */
const MONTHS: Record<string, string> = {
  Jan: "Jan", Feb: "Feb", Mar: "Mar", Apr: "Apr", May: "Maj", Jun: "Jun",
  Jul: "Jul", Aug: "Avg", Sep: "Sep", Oct: "Okt", Nov: "Nov", Dec: "Dec",
};

/** Jednostavan, čitljiv grafikon prilagođen telefonu + skrivena tabela za čitače ekrana. */
export function LoansChart({ data, script }: { data: Array<{ mesec: string; broj: number }>; script: Script }) {
  const rows = data.map((r) => ({ ...r, mesec: display(MONTHS[r.mesec] ?? r.mesec, script) }));
  if (!rows.length) {
    return (
      <div className="flex h-56 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-navy-200 text-center dark:border-navy-700">
        <BarChart3 size={22} className="text-navy-300 dark:text-navy-500" aria-hidden />
        <p className="text-sm font-medium text-navy-600 dark:text-navy-300">{display("Nema podataka o pozajmicama.", script)}</p>
        <p className="max-w-xs text-xs leading-relaxed text-navy-500 dark:text-navy-400">
          {display("Grafikon se prikazuje kada budu evidentirane pozajmice.", script)}
        </p>
      </div>
    );
  }
  return (
    <>
      <div className="h-56 w-full" role="img" aria-label={display("Broj pozajmica po mesecima", script)}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
            <XAxis dataKey="mesec" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip cursor={{ fill: "rgba(224,69,44,0.06)" }} />
            <Bar dataKey="broj" name={display("Pozajmice", script)} fill="#e0452c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{display("Broj pozajmica po mesecima", script)}</caption>
        <thead><tr><th scope="col">{display("Mesec", script)}</th><th scope="col">{display("Broj pozajmica", script)}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.mesec}><th scope="row">{r.mesec}</th><td>{r.broj}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
