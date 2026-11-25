"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { display, type Script } from "@/lib/translit";

/** Meseci iz SQL-a (`to_char(..., 'Mon')`) → srpski nazivi. */
const MONTHS: Record<string, string> = {
  Jan: "Jan", Feb: "Feb", Mar: "Mar", Apr: "Apr", May: "Maj", Jun: "Jun",
  Jul: "Jul", Aug: "Avg", Sep: "Sep", Oct: "Okt", Nov: "Nov", Dec: "Dec",
};

/** Samo grafikon – učitava se dinamički, bez blocking-a na stranicama bez podataka. */
export function LoansChartInner({ data, script }: { data: Array<{ mesec: string; broj: number }>; script: Script }) {
  const rows = data.map((r) => ({ ...r, mesec: display(MONTHS[r.mesec] ?? r.mesec, script) }));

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
