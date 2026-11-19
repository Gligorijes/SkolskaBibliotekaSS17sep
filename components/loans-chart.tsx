"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
    return <p className="py-8 text-center text-sm text-navy-500 dark:text-navy-400">{display("Nema podataka.", script)}</p>;
  }
  return (
    <>
      <div className="h-56 w-full" role="img" aria-label={display("Broj pozajmica po mesecima", script)}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
            <XAxis dataKey="mesec" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip cursor={{ fill: "rgba(30,64,175,0.06)" }} />
            <Bar dataKey="broj" name={display("Pozajmice", script)} fill="#1d4ed8" radius={[6, 6, 0, 0]} />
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
