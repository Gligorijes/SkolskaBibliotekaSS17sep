<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Izdanja (releases)

Svaka isporučena izmena je izdanje. Redosled je obavezan:

1. Podigni verziju u `package.json` (i `package-lock.json` ako postoji).
2. Dodaj unos u `CHANGELOG.md` („## X.Y.Z — datum“, kratko šta je promenjeno i kako je provereno).
3. Commit sa porukom `Izdanje X.Y.Z: kratak opis`.
4. Anotiran tag `vX.Y.Z` i `git push origin main --follow-tags`.
5. **GitHub Release** za isti tag: naslov `Izdanje X.Y.Z: kratak opis`, opis = unos iz `CHANGELOG.md`. Releases se prave kroz pregledač (GitHub → Releases → Draft a new release), jer `gh` CLI nije instaliran; posle objavljivanja proveri `https://api.github.com/repos/Gligorijes/SkolskaBibliotekaSS17sep/releases/tags/vX.Y.Z`.

Ako je GitHub prikazao grešku pri objavljivanju, proveri API — release je često ipak napravljen.
