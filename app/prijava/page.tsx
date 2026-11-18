import { cookies } from "next/headers";
import { BookMarked, ShieldCheck, Sparkles } from "lucide-react";
import { display, type Script } from "@/lib/translit";
import { LoginForm } from "@/components/login-form";
import { getEnv } from "@/lib/env";

export const metadata = { title: "Prijava" };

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
    { icon: Sparkles, text: display("Lektira prilagođena tvom razredu", script) },
    { icon: ShieldCheck, text: display("Tvoji podaci ostaju zaštićeni", script) },
  ];

  return (
    <div className="mx-auto max-w-5xl py-6 sm:py-10">
      <div className="animate-scale-in overflow-hidden rounded-4xl border border-navy-100 bg-white shadow-lift dark:border-navy-800 dark:bg-navy-900 lg:grid lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative overflow-hidden bg-navy-950 p-7 text-white sm:p-10">
          <div aria-hidden className="animate-float pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand-500/30 blur-3xl" />
          <div aria-hidden className="animate-float-slow pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-gold-300/15 blur-3xl" />

          <div className="stagger relative">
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

            <p className="eyebrow mt-8 text-gold-300">{display("Školska biblioteka", script)}</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
              {display("Prijava u biblioteku", script)}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-navy-300">
              {display("Prijavi se školskim nalogom i nastavi tamo gde si stao — katalog, pozajmice i rezervacije na jednom mestu.", script)}
            </p>

            <ul className="stagger mt-7 space-y-3">
              {benefits.map((b) => {
                const Icon = b.icon;
                return (
                  <li key={b.text} className="flex items-start gap-2.5 text-sm text-navy-200">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-gold-300">
                      <Icon size={13} aria-hidden />
                    </span>
                    {b.text}
                  </li>
                );
              })}
            </ul>

            <p className="mt-8 text-xs text-navy-500">
              {display("Vuka Karadžića 19, 14224 Lajkovac", script)}
            </p>
          </div>
        </aside>

        <div className="animate-fade-up p-6 [animation-delay:120ms] sm:p-10">
          {error && (
            <p role="alert" className="status-error mb-5">
              {display(error, script)}
            </p>
          )}
          <LoginForm script={script} next={next} googleEnabled={Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)} />
          <p className="mt-5 text-center text-xs leading-relaxed text-navy-400 dark:text-navy-500">
            {display("Pri prvoj prijavi na ručno kreiran nalog obavezna je promena lozinke.", script)}
          </p>
        </div>
      </div>
    </div>
  );
}
