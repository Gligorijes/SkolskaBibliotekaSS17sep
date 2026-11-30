import { pageMetadata } from "@/lib/metadata";
import { cookies } from "next/headers";
import { BookMarked, BookOpen, ShieldCheck } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { LoginForm } from "@/components/login-form";
import { getEnv } from "@/lib/env";

export const metadata = pageMetadata("Prijava");

const googleErrors: Record<string, string> = {
  google_domen: "Dozvoljeni su samo školski Google nalozi.",
  google_nalog: "Nalog sa tom adresom ne postoji u biblioteci.",
  google_state: "Prijava nije uspela. Pokušaj ponovo.",
  google_token: "Prijava nije uspela. Pokušaj ponovo.",
  google_greska: "Prijava nije uspela. Pokušaj ponovo.",
  google_nedostupno: "Google prijava trenutno nije dostupna.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const store = await cookies();
  const script: Script = store.get("sb_script")?.value === "cyrillic" ? "cyrillic" : "latin";
  const env = getEnv();
  const params = await searchParams;
  const error = params.error ? googleErrors[params.error] : undefined;
  // Dozvoli samo relativne putanje unutar sajta (ne //evil.com niti http://).
  const next = params.next?.startsWith("/") && !params.next.startsWith("//") && !params.next.includes("\\")
    ? params.next
    : undefined;

  const benefits = [
    { icon: BookMarked, text: display("Pregledaj fond i rezerviši knjige", script) },
    { icon: BookOpen, text: display("Lektira prilagođena tvom razredu", script) },
    { icon: ShieldCheck, text: display("Tvoji podaci ostaju zaštićeni", script) },
  ];

  return (
    <div className="mx-auto max-w-5xl py-6 sm:py-10">
      <div className="overflow-hidden rounded-2xl border border-navy-200/70 bg-white shadow-card dark:border-navy-800 dark:bg-navy-900 lg:grid lg:grid-cols-[1fr_1fr]">
        <aside className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 p-6 text-white sm:p-9">
          <div aria-hidden className="brand-grid pointer-events-none absolute inset-0 opacity-[0.06]" />

          <div className="relative">
            <div className="flex items-center gap-2.5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/95 ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element -- CSP blokira inline stilove koje next/image ubacuje */}
                <img
                  src="/skola-logo.png"
                  alt=""
                  width={36}
                  height={36}
                  aria-hidden
                  className="h-8 w-8 object-contain"
                />
              </span>
              <span className="font-display text-sm font-bold leading-tight">
                {display("Srednja škola „17. septembar“", script)}
              </span>
            </div>

            <p className="eyebrow mt-8 text-accent-300">{display("Školska biblioteka", script)}</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
              {display("Prijava u biblioteku", script)}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-navy-300">
              {display("Prijavi se školskim nalogom i nastavi tamo gde si stao — katalog, pozajmice i rezervacije na jednom mestu.", script)}
            </p>

            <ul className="mt-7 hidden space-y-3 sm:block">
              {benefits.map((b) => {
                const Icon = b.icon;
                return (
                  <li key={b.text} className="flex items-start gap-2.5 text-sm text-navy-200">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-accent-300">
                      <Icon size={13} aria-hidden />
                    </span>
                    {b.text}
                  </li>
                );
              })}
            </ul>

            <p className="mt-8 hidden text-xs text-navy-500 sm:block">
              {display("Vuka Karadžića 19, 14224 Lajkovac", script)}
            </p>
          </div>
        </aside>

        <div className="p-6 sm:p-9">
          <div className="mb-6">
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-navy-50">
              {display("Podaci za pristup", script)}
            </h2>
            <p className="mt-1 text-sm text-navy-500 dark:text-navy-300">
              {display("Unesite školski email i lozinku.", script)}
            </p>
          </div>
          {error && (
            <p role="alert" className="status-error mb-5">
              {display(error, script)}
            </p>
          )}
          <LoginForm script={script} next={next} googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)} />
          <p className="mt-5 text-center text-xs leading-relaxed text-navy-500 dark:text-navy-300">
            {display("Pri prvoj prijavi na ručno kreiran nalog obavezna je promena lozinke.", script)}
          </p>
        </div>
      </div>
    </div>
  );
}

