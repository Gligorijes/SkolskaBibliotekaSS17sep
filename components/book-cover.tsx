import Image from "next/image";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/**
 * Korica knjige: prava slika ako postoji, inače deterministički generisana
 * korica (boja zavisi od naslova) — bez spoljnih slika i bez inline stilova
 * (CSP dozvoljava samo `style-src 'self' 'nonce-...'`).
 *
 * Generisane korice koriste mirnu, platnenu paletu i tipografiju nalik
 * izdanjima školske lektire: bez sjajnih gradijenata i efekata.
 */
export type CoverBook = {
  title: string;
  authors: string;
  coverUrl?: string | null;
};

const palettes = [
  { bg: "bg-navy-900", fg: "text-navy-50", muted: "text-navy-300", rule: "bg-accent-300/80", frame: "border-white/15" },
  { bg: "bg-brand-800", fg: "text-cream-100", muted: "text-brand-100", rule: "bg-accent-300/80", frame: "border-white/15" },
  { bg: "bg-emerald-900", fg: "text-emerald-50", muted: "text-emerald-200", rule: "bg-accent-300/80", frame: "border-white/15" },
  { bg: "bg-accent-500", fg: "text-brand-950", muted: "text-brand-900", rule: "bg-brand-950/45", frame: "border-brand-950/15" },
  { bg: "bg-slate-700", fg: "text-slate-50", muted: "text-slate-300", rule: "bg-accent-300/80", frame: "border-white/15" },
  { bg: "bg-rose-900", fg: "text-rose-50", muted: "text-rose-200", rule: "bg-accent-300/80", frame: "border-white/15" },
] as const;

const sizes = {
  sm: {
    frame: "inset-y-[5%] left-[12%] right-[5%]",
    content: "py-[7%] pl-[16%] pr-[8%]",
    title: "text-[10px] leading-[1.2]",
    author: "text-[7px]",
    rule: "mb-1.5 h-px w-4",
  },
  md: {
    frame: "inset-y-[5%] left-[12%] right-[5%]",
    content: "py-[7%] pl-[16%] pr-[8%]",
    title: "text-base leading-snug",
    author: "text-[9px]",
    rule: "mb-2 h-0.5 w-5",
  },
  lg: {
    frame: "inset-y-[5%] left-[12%] right-[5%]",
    content: "py-[7%] pl-[16%] pr-[8%]",
    title: "text-2xl leading-tight sm:text-[26px]",
    author: "text-xs",
    rule: "mb-3 h-0.5 w-8",
  },
} as const;

function hash(text: string) {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(value);
}

export function BookCover({
  book,
  script,
  size = "md",
  className,
  sizes: imageSizes = "200px",
  priority,
}: {
  book: CoverBook;
  script: Script;
  size?: keyof typeof sizes;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const authors: string[] = (() => {
    try {
      const parsed = JSON.parse(book.authors || "[]");
      return Array.isArray(parsed) ? parsed.filter((a): a is string => typeof a === "string") : [];
    } catch {
      return [];
    }
  })();

  if (book.coverUrl) {
    return (
      <Image
        src={book.coverUrl}
        alt=""
        width={400}
        height={600}
        sizes={imageSizes}
        priority={priority}
        // Bez `fill`: Next bi ubacio inline `position/inset`, koje CSP blokira.
        className={cn("absolute inset-0 h-full w-full object-cover", className)}
      />
    );
  }

  const palette = palettes[hash(book.title) % palettes.length];
  const scale = sizes[size];

  return (
    <span
      aria-hidden
      className={cn("relative flex h-full w-full overflow-hidden", palette.bg, palette.fg, className)}
    >
      {/* Hrbat knjige */}
      <span aria-hidden className="absolute inset-y-0 left-0 w-[7%] bg-black/20" />
      <span aria-hidden className="absolute inset-y-0 left-[7%] w-px bg-white/20" />

      {/* Tanki okvir nalik platnenom povezu */}
      <span aria-hidden className={cn("absolute rounded-[1px] border", palette.frame, scale.frame)} />

      <span className={cn("relative flex h-full w-full flex-col", scale.content)}>
        <span className="mt-auto min-w-0">
          <span aria-hidden className={cn("block shrink-0 rounded-full", palette.rule, scale.rule)} />
          <span className={cn("line-clamp-4 font-serif font-semibold", scale.title)}>
            {display(book.title, script)}
          </span>
          {authors.length > 0 && (
            <span className={cn("mt-1.5 block truncate font-medium", palette.muted, scale.author)}>
              {display(authors.join(", "), script)}
            </span>
          )}
        </span>
      </span>
    </span>
  );
}
