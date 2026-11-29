/**
 * Čitanje JSON tela sa stvarnim ograničenjem veličine.
 *
 * `Content-Length` se lako zaobiđe chunked prenosom, pa se broje stvarno
 * pročitani bajtovi. Koristi se na rutama koje primaju korisnički unos.
 */
export type JsonBodyResult =
  | { ok: true; data: unknown }
  | { ok: false; response: Response };

export async function readJsonBody(
  req: Request,
  maxBytes = 64 * 1024,
): Promise<JsonBodyResult> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge();

  if (!req.body) {
    return { ok: true, data: {} };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return tooLarge();
      }
      chunks.push(value);
    }
  } catch {
    return {
      ok: false,
      response: Response.json({ error: "Neispravan zahtev." }, { status: 400 }),
    };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const text = new TextDecoder().decode(bytes);
    return { ok: true, data: text.length ? JSON.parse(text) : {} };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: "Neispravan JSON." }, { status: 400 }),
    };
  }
}

function tooLarge(): JsonBodyResult {
  return {
    ok: false,
    response: Response.json({ error: "Zahtev je prevelik." }, { status: 413 }),
  };
}
