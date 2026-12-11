/** Zajednički helperi za API rute (konzistentne greške na srpskom). */
export function apiError(error: unknown): Response {
  const status = (error as Error & { status?: number }).status ?? 500;
  // Samo očekivani klijentski statusi smeju da proslede poruku (to su namenski
  // bacane greške sa statusom, npr. LoanError); sve ostalo (neočekivana greška
  // koja slučajno ima .status, ili 5xx) dobija generičku poruku — bez curenja
  // internih detalja (putanje fajlova, SQL, stack).
  const expectedClientStatus = new Set([400, 401, 403, 404, 409, 422, 423, 429]);
  const message =
    status >= 500 || !expectedClientStatus.has(status)
      ? "Došlo je do greške na serveru. Pokušaj ponovo."
      : (error as Error).message;
  return Response.json({ error: message }, { status });
}

export function forbid(message = "Nemaš ovlašćenje za ovu radnju."): Response {
  return Response.json({ error: message, stepUpRequired: false }, { status: 403 });
}

/** Zahteva nedavnu step-up potvrdu; vraća odgovor ili null. */
export function stepUpResponse(hasStepUp: boolean): Response | null {
  if (hasStepUp) return null;
  return Response.json(
    {
      error: "Potrebna je ponovna potvrda identiteta (lozinka ili TOTP kod).",
      stepUpRequired: true,
    },
    { status: 403 },
  );
}
