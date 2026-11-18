import Image from "next/image";
import { cn } from "@/lib/utils";
import { display, type Script } from "@/lib/translit";

/**
 * Korica knjige: prava slika ako postoji, inače deterministički generisana
 * korica (boja zavisi od naslova) — bez spoljnih slika i bez inline stilova
 * (CSP dozvoljava samo `style-src 'self' 'nonce-...'`).
 */
export type CoverBook = {
  title: string;
  authors: string;
  category?: string | null;
  coverUrl?: string | null;
};

const palettes = [
  { bg: "from-brand-600 via-brand-700 to-brand-900", accent: "text-gold-300", rule: "bg-gold-300/80", dark: false },
  { bg: "from-navy-700 via-navy-900 to-navy-950", accent: "text-brand-300", rule: "bg-brand-400/80", dark: false },
  { bg: "from-gold-400 via-gold-500 to-gold-700", accent: "text-navy-950", rule: "bg-navy-950/45", dark: true },
  { bg: "from-emerald-600 via-emerald-700 to-emerald-900", accent: "text-gold-200", rule: "bg-gold-200/70", dark: false },
  { bg: "from-sky-600 via-sky-700 to-sky-900", accent: "text-gold-200", rule: "bg-gold-200/70", dark: false },
  { bg: "from-violet-600 via-violet-700 to-violet-900", accent: "text-gold-200", rule: "bg-gold-200/70", dark: false },
] as const;

const sizes = {
  sm: { pad: "p-2 pl-3", label: "text-[6px] tracking-[0.16em]", title: "text-[10px] leading-[1.15]", author: "text-[7px]", rule: "mt-1.5 h-px w-4" },
  md: { pad: "p-3 pl-4", label: "text-[7px] tracking-[0.18em]", title: "text-[13px] leading-[1.2]", author: "text-[8px]", rule: "mt-2 h-0.5 w-5" },
  lg: { pad: "p-5 pl-7", label: "text-[9px] tracking-[0.22em]", title: "text-xl leading-[1.2] sm:text-2xl", author: "text-[11px]", rule: "mt-3 h-0.5 w-8" },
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
      className={cn(
        "relative flex h-full w-full overflow-hidden bg-gradient-to-br",
        palette.bg,
        palette.dark ? "text-navy-950" : "text-white",
        className,
      )}
    >
      {/* Hrbat i svetlosni odsjaj */}
      <span aria-hidden className="absolute inset-y-0 left-0 w-[7%] bg-black/25" />
      <span aria-hidden className="absolute inset-y-0 left-[7%] w-px bg-white/25" />
      <span aria-hidden className="absolute inset-0 bg-[radial-gradient(130%_85%_at_100%_0%,rgba(255,255,255,0.22),transparent_58%)]" />
      <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/10 to-transparent" />

      <span className={cn("relative flex h-full w-full flex-col", scale.pad)}>
        {book.category && (
          <span className={cn("truncate font-semibold uppercase opacity-70", scale.label)}>
            {display(book.category, script)}
          </span>
        )}
        <span className={cn("mt-auto line-clamp-4 font-serif font-semibold", scale.title)}>
          {display(book.title, script)}
        </span>
        {authors.length > 0 && (
          <span className={cn("mt-1 truncate font-medium opacity-80", scale.author)}>
            {display(authors.join(", "), script)}
          </span>
        )}
        <span className={cn("shrink-0 rounded-full", palette.rule, scale.rule)} />
      </span>
    </span>
  );
}
