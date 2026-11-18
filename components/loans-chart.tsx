"use client";

import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Jednostavan, čitljiv grafikon prilagođen telefonu. */
export function LoansChart({ data }: { data: Array<{ mesec: string; broj: number }> }) {
  if (!data.length) return <p className="py-8 text-center text-sm text-slate-500">Nema podataka.</p>;
  return (
    <div className="h-56 w-full" role="img" aria-label="Broj pozajmica po mesecima">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
          <XAxis dataKey="mesec" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip cursor={{ fill: "rgba(30,64,175,0.06)" }} />
          <Bar dataKey="broj" name="Pozajmice" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
