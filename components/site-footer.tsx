import Link from "next/link";
import { display, type Script } from "@/lib/translit";

const SCHOOL_SITE = "https://tehnika.edu.rs/";

export function SiteFooter({ script }: { script: Script }) {
  return (
    <footer className="mt-12 border-t bg-school-50 py-8 dark:bg-slate-900">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <h2 className="font-bold text-school-800 dark:text-school-300">
            {display("Srednja škola „17. septembar“", script)}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Vuka Karadžića 19<br />14224 Lajkovac
          </p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            <a href="tel:+381143431145" className="hover:underline">+381 (14) 3431-145</a>
            <br />
            <a href="mailto:skolalajkovac@gmail.com" className="hover:underline">skolalajkovac@gmail.com</a>
          </p>
        </div>
        <div>
          <h2 className="font-bold">{display("Korisni linkovi", script)}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link href="/o-biblioteci" className="hover:underline">{display("O biblioteci", script)}</Link></li>
            <li><Link href="/politika-privatnosti" className="hover:underline">{display("Politika privatnosti", script)}</Link></li>
            <li><Link href="/moji-podaci" className="hover:underline">{display("Moji podaci", script)}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-bold">{display("Društvene mreže", script)}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li><a href="https://instagram.com/srednjaskolalajkovac" target="_blank" rel="noopener noreferrer" className="hover:underline">Instagram @srednjaskolalajkovac</a></li>
            <li><a href="https://facebook.com/ss17septembar" target="_blank" rel="noopener noreferrer" className="hover:underline">Facebook ss17septembar</a></li>
            <li><a href="https://twitter.com/ss17septembar" target="_blank" rel="noopener noreferrer" className="hover:underline">Twitter ss17septembar</a></li>
          </ul>
        </div>
        <div>
          <a
            href={SCHOOL_SITE}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-touch items-center rounded-xl bg-school-700 px-4 py-2 text-sm font-medium text-white"
          >
            {display("Nazad na sajt škole", script)} ↗
          </a>
          <p className="mt-4 text-xs text-slate-500">
            © {new Date().getFullYear()} {display("Sva prava zadržana", script)}.
          </p>
        </div>
      </div>
    </footer>
  );
}
