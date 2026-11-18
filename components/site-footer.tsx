import Link from "next/link";
import { display, type Script } from "@/lib/translit";

const SCHOOL_SITE = "https://tehnika.edu.rs/";

export function SiteFooter({ script }: { script: Script }) {
  return (
    <footer className="relative mt-16 overflow-hidden bg-navy-950 text-navy-200">
      <div aria-hidden className="h-1 w-full bg-gradient-to-r from-brand-500 via-gold-300 to-brand-500" />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/10 blur-3xl"
      />
      <div className="relative mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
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
            <h2 className="font-display text-base font-bold leading-snug text-white">
              {display("Srednja škola „17. septembar“", script)}
            </h2>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-navy-300">
            {display("Vuka Karadžića 19", script)}
            <br />
            {display("14224 Lajkovac", script)}
          </p>
          <p className="mt-3 text-sm leading-relaxed">
            <a href="tel:+381143431145" className="transition hover:text-gold-300" aria-label={display("Pozovi školu telefonom", script)}>
              +381 (14) 3431-145
            </a>
            <br />
            <a href="mailto:skolalajkovac@gmail.com" className="transition hover:text-gold-300" aria-label={display("Pošalji email školi", script)}>
              skolalajkovac@gmail.com
            </a>
          </p>
        </div>

        <div>
          <h2 className="eyebrow text-gold-300">{display("Korisni linkovi", script)}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/o-biblioteci" className="transition hover:text-white">
                {display("O biblioteci", script)}
              </Link>
            </li>
            <li>
              <Link href="/politika-privatnosti" className="transition hover:text-white">
                {display("Politika privatnosti", script)}
              </Link>
            </li>
            <li>
              <Link href="/moji-podaci" className="transition hover:text-white">
                {display("Moji podaci", script)}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="eyebrow text-gold-300">{display("Društvene mreže", script)}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <a
                href="https://instagram.com/srednjaskolalajkovac"
                target="_blank"
                rel="noopener noreferrer"
                className="transition hover:text-white"
              >
                Instagram @srednjaskolalajkovac
              </a>
            </li>
            <li>
              <a
                href="https://facebook.com/ss17septembar"
                target="_blank"
                rel="noopener noreferrer"
                className="transition hover:text-white"
              >
                Facebook ss17septembar
              </a>
            </li>
          </ul>
        </div>

        <div>
          <a href={SCHOOL_SITE} target="_blank" rel="noopener noreferrer" className="btn btn-gold">
            {display("Nazad na sajt škole", script)} ↗
          </a>
          <p className="mt-4 text-xs text-navy-400">
            © {new Date().getFullYear()} {display("Sva prava zadržana", script)}.
          </p>
        </div>
      </div>
    </footer>
  );
}
