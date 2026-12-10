---
name: Izdanje i changelog
description: Koristi kad pripremas izdanje, verziju, tag ili changelog
---
- Jedno izdanje = jedna proverena celina; nemoj mesati nevezane izmene.
- Podigni verziju u `package.json` (i `package-lock.json` ako postoji) i dodaj unos `## X.Y.Z — datum` u `CHANGELOG.md`.
- Changelog navodi sta je promenjeno i kako je provereno; bez duplih stavki i bez prepisivanja istorije.
- Ne spustaj `npm audit` prag/pravila bez jasnog obrazlozenja u changelogu/commit poruci.
- Commit `Izdanje X.Y.Z: kratak opis`, anotiran tag `vX.Y.Z`, push sa `--follow-tags`, pa GitHub Release sa naslovom `Izdanje X.Y.Z: ...` i telom = unos iz changeloga (preko weba ako `gh` nije dostupan). Proveri da release postoji preko API-ja.
