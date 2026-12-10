import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { display, type Script, resolveScript } from "@/lib/translit";
import { getSetting } from "@/services/settings";

export const metadata = pageMetadata("O biblioteci");

export const dynamic = "force-dynamic";

const hours: Record<string, string> = {
  ponedeljak: "08:00–15:00",
  utorak: "08:00–15:00",
  sreda: "08:00–15:00",
  cetvrtak: "08:00–15:00",
  petak: "08:00–14:00",
  subota: "Zatvoreno",
  nedelja: "Zatvoreno",
};

const dayLabels: Array<[key: string, label: string]> = [
  ["ponedeljak", "Ponedeljak"],
  ["utorak", "Utorak"],
  ["sreda", "Sreda"],
  ["cetvrtak", "Četvrtak"],
  ["petak", "Petak"],
  ["subota", "Subota"],
  ["nedelja", "Nedelja"],
];

/**
 * Obrazovni profili koje škola upisuje.
 * Svaki profil je zasebna stavka (i mehatronika), kao na sajtu škole.
 */
const educationalProfiles = [
  { name: "Elektrotehničar računara", field: "Elektrotehnika", years: 4 },
  { name: "Tehničar mehatronike", field: "Elektrotehnika", years: 4 },
  { name: "Ekonomski tehničar", field: "Ekonomija", years: 4 },
  { name: "Bravar-zavarivač", field: "Mašinstvo i obrada metala", years: 3 },
] as const;

export default async function AboutPage() {
  const store = await cookies();
  const script: Script = resolveScript(store.get("sb_script")?.value);
  const savedHours = await getSetting<Record<string, string>>("library_hours", hours);
  const list: Array<[string, string]> = [
    ...dayLabels
      .filter(([key]) => key in savedHours)
      .map(([key]) => [key, savedHours[key]] as [string, string]),
    ...Object.entries(savedHours).filter(([key]) => !dayLabels.some(([known]) => known === key)),
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="eyebrow">{display("Informacije", script)}</p>
        <h1 className="page-title mt-1">{display("O biblioteci", script)}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-navy-600 dark:text-navy-300">
          {display("Školska biblioteka Srednje škole „17. septembar“ u Lajkovcu podržava nastavu, čitačke navike i istraživački rad učenika.", script)}
        </p>
      </header>

      <section className="card card-hover p-5">
        <h2 className="font-display text-xl font-bold">{display("Kontakt", script)}</h2>
        <address className="mt-3 not-italic text-sm leading-relaxed">
          {display("Srednja škola „17. septembar“", script)}<br />
          {display("Vuka Karadžića 19, 14224 Lajkovac", script)}<br />
          <a href="tel:+381143431145" className="text-brand-700 hover:underline dark:text-brand-300">+381 (14) 3431-145</a><br />
          <a href="mailto:skolalajkovac@gmail.com" className="text-brand-700 hover:underline dark:text-brand-300">skolalajkovac@gmail.com</a><br />
          <a href="https://tehnika.edu.rs/" target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline dark:text-brand-300">tehnika.edu.rs ↗</a>
        </address>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {[
            ["Instagram", "https://instagram.com/srednjaskolalajkovac"],
            ["Facebook", "https://facebook.com/ss17septembar"],
            ["Twitter", "https://twitter.com/ss17septembar"],
          ].map(([label, href]) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-navy-700 underline-offset-4 hover:text-brand-700 hover:underline dark:text-navy-200 dark:hover:text-brand-300"
            >
              {label} ↗
            </a>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-bold">{display("Radno vreme", script)}</h2>
        <ul className="mt-3 divide-y divide-navy-100 text-sm dark:divide-navy-800">
          {list.map(([day, time]) => {
            const label = dayLabels.find(([key]) => key === day)?.[1] ?? day;
            return (
              <li key={day} className="flex justify-between gap-4 py-2.5 transition hover:bg-navy-50/60 dark:hover:bg-navy-800/40">
                <span>{display(label, script)}</span>
                <span className="font-medium">{display(String(time).replace("-", "–"), script)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-bold">{display("Pravila korišćenja", script)}</h2>
        <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-navy-600 dark:text-navy-300">
          {[
            "Učenici mogu istovremeno da pozajme najviše 3 knjige na 14 dana, nastavnici 10 knjiga na 30 dana.",
            "Rok se može produžiti jednom, uz odobrenje bibliotekara.",
            "Knjiga se vraća u istom stanju u kojem je izdata.",
            "Nova pozajmica nije moguća dok postoji knjiga u kašnjenju.",
            "Obavezna lektira se može rezervisati; o dostupnosti dobijate obaveštenje na email.",
          ].map((rule) => (
            <li key={rule} className="flex gap-2.5">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />
              <span>{display(rule, script)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section >
        <h2 className="mb-3 font-display text-xl font-bold">{display("Obrazovni profili", script)}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {educationalProfiles.map((profile) => (
            <div key={profile.name} className="card card-hover p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display font-bold">{display(profile.name, script)}</h3>
                <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  {profile.years} {display("godine", script)}
                </span>
              </div>
              <p className="mt-1 text-sm text-navy-600 dark:text-navy-300">{display(profile.field, script)}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

