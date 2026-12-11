/**
 * Klijentski wrapper za API pozive sa automatskim refresh-om tokena na 401.
 * Svi frontend fetch pozivi treba da idu ovde.
 */
let isRefreshing = false;
let refreshPromise: Promise<Response | null> | null = null;

export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  // Za FormData (upload fajlova) NE postavljamo Content-Type — browser postavlja
  // multipart granicu; za JSON telo podrazumevano je application/json.
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const headers = isFormData
    ? { ...(init?.headers ?? {}) }
    : { "Content-Type": "application/json", ...(init?.headers ?? {}) };
  const response = await fetch(input, {
    ...init,
    credentials: "include", // važno za kolačiće
    headers,
  });

  // Auth endpoint-i (login/refresh/...) sami vraćaju 401 — bez refresh-a i
  // preusmeravanja, da bi forma prikazala svoju poruku o grešci.
  const isAuthEndpoint = url.startsWith("/api/auth/");

  if (response.status === 401 && !isAuthEndpoint) {
    // Pokušaj refresh tokena (samo jednom, sa grace period-om)
    if (!isRefreshing) {
      isRefreshing = true;
      refreshPromise = refreshAccessToken();
    }
    const refreshResult = await refreshPromise;
    isRefreshing = false;
    refreshPromise = null;

    if (refreshResult?.ok) {
      // Ponovi originalni zahtev sa novim tokenom
      return fetch(input, { ...init, credentials: "include", headers });
    }
    // Refresh nije uspeo - preusmeri na prijavu (osim ako smo već na njoj)
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/prijava")) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/prijava?next=${encodeURIComponent(window.location.pathname)}`;
    }
  }

  return response;
}

async function refreshAccessToken(): Promise<Response | null> {
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    return res;
  } catch {
    return null;
  }
}

/**
 * Helper za POST sa JSON telom.
 */
export async function apiPost(
  url: string,
  data: unknown,
  init?: RequestInit,
): Promise<Response> {
  return apiFetch(url, {
    method: "POST",
    body: JSON.stringify(data),
    ...init,
  });
}

/**
 * Helper za GET.
 */
export async function apiGet(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  return apiFetch(url, {
    method: "GET",
    ...init,
  });
}