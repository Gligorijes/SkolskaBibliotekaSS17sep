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
  const response = await fetch(input, {
    ...init,
    credentials: "include", // važno za kolačiće
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) {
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
      return fetch(input, {
        ...init,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
      });
    }
    // Refresh nije uspeo - preusmeri na prijavu
    if (typeof window !== "undefined") {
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