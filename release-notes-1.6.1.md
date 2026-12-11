**HOTFIX** — bezbednosne zavisnosti (CI audit):

### Ispravljeno
- **Produkcijski audit je padao** zbog `unzipper` (high, Zip Slip) i `glob` (moderate) koji dolaze kroz `exceljs`. U `package.json` su dodati `overrides` za `unzipper@^0.12.5` i `glob@^15.0.3`, pa `npm audit --omit=dev --audit-level=high` više ne prijavljuje ranjivosti.
- **Regresioni test za XLSX** (`tests/import-xlsx.test.ts`): potvrđuje da ExcelJS i posle override-a čita prvi list, zaglavlja i redove pri uvozu knjiga.

### Provereno
- `npm audit --omit=dev --audit-level=high` → 0 ranjivosti; `typecheck`, `lint`, `npm test` i `build` prolaze.