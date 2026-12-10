/**
 * Proxy (bivši middleware, Next.js 16):
 * - CSP sa nonce-om (bez unsafe-inline; self-hosted fontovi i skripte)
 * - osnovna zaštita privatih ruta na klijentskoj strani (prava autorizacija je na serveru)
 * - čuvanje izbora pisma/teme
 *
 * Napomena: u Next.js 16 `proxy` radi u Node.js runtime-u (edge nije podržan).
 */
import { NextResponse, type NextRequest } from "next/server";
import { requestIsSecure } from "@/lib/request-security";
import { validateCsrfRequest } from "@/lib/crypto";

const PROTECTED_PREFIXES = [
  // Katalog je javni – stranice same proveravaju korisnika za rezervaciju.
  "/moje-pozajmice",
  "/rezervacije",
  "/profil",
  "/moji-podaci",
  "/zahtevi",
  "/predlog-nabavke",
  "/izvestaji",
  "/bibliotekar",
  "/admin",
];

function nonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function cspFor(n: string, isDev: boolean, isHttps: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${n}' https://va.vercel-scripts.com${isDev ? " 'unsafe-eval'" : ""}`,
    // U dev režimu Next.js (styleTagTransform, fontovi, devtools) ubacuje inline stilove
    // bez noncea, a CSP ignorise 'unsafe-inline' ako je uz njega i nonce – zato u dev
    // režimu nonce uopšte ne šaljemo za stilove. Produkcija ostaje stroga (samo nonce).
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${n}'`,
    "img-src 'self' data: blob: https://tehnika.edu.rs https://covers.openlibrary.org https://books.google.com https://books.googleusercontent.com",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const n = nonce();
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const isDev = process.env.NODE_ENV !== "production";

  // `upgrade-insecure-requests` ima smisla samo kada je stranica već na HTTPS-u.
  // Na lokalnom HTTP-u (localhost ili LAN) browser bi podigao podresurse na
  // https:// i stranica bi ostala bez CSS/JS.
  const isHttps = requestIsSecure(request);
  const path = request.nextUrl.pathname;
  const csp = cspFor(n, isDev, isHttps);

  // Brzi reject po Content-Length. Stvarno merenje bajtova rade API rute
  // (`readJsonBody`), jer chunked zahtev može da izbegne ovo zaglavlje.
  if (path.startsWith("/api/")) {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    const limit = path.includes("import") || path.includes("uvoz") ? 5 * 1024 * 1024 : 64 * 1024;
    if (Number.isFinite(contentLength) && contentLength > limit) {
      const tooLarge = Response.json({ error: "Zahtev je prevelik." }, { status: 413 });
      tooLarge.headers.set("Content-Security-Policy", csp);
      tooLarge.headers.set("x-request-id", requestId);
      tooLarge.headers.set("Vary", "Cookie");
      return tooLarge;
    }
  }

  // Prosledi nonce Next.js serveru da ga ubaci u <script>/<style> tagove.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", n);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("x-request-id", requestId);
  response.headers.set("Vary", "Cookie");

  // Laka klijentska provera (server API rute rade pravu proveru).
  if (PROTECTED_PREFIXES.some((p) => path.startsWith(p))) {
    const hasSession =
      request.cookies.has("__Host-access_token") || request.cookies.has("access_token") ||
      request.cookies.has("__Host-refresh_token") || request.cookies.has("refresh_token");
    if (!hasSession) {
      const url = request.nextUrl.clone();
      url.pathname = "/prijava";
      url.searchParams.set("next", path);
      const redirect = NextResponse.redirect(url);
      redirect.headers.set("Content-Security-Policy", csp);
      redirect.headers.set("x-request-id", requestId);
      redirect.headers.set("Vary", "Cookie");
      return redirect;
    }
  }

  // CSRF protection for mutating requests on protected routes
  const mutatingMethods = ["POST", "PUT", "PATCH", "DELETE"];
  if (mutatingMethods.includes(request.method) && PROTECTED_PREFIXES.some((p) => path.startsWith(p))) {
    const csrfValid = await validateCsrfRequest(request);
    if (!csrfValid) {
      const errorResponse = Response.json(
        { error: "Nevažeći CSRF token. Osvežite stranicu i pokušajte ponovo." },
        { status: 403 }
      );
      errorResponse.headers.set("Content-Security-Policy", csp);
      errorResponse.headers.set("x-request-id", requestId);
      errorResponse.headers.set("Vary", "Cookie");
      return errorResponse;
    }
  }

  return response;
}

export const config = {
  // _next/hmr je dev WebSocket za hot-reload – proxy ga ne treba dirati (101 upgrade).
  matcher: ["/((?!_next/static|_next/hmr|_next/image|favicon.ico|manifest.webmanifest|icons/|sw\\.js).*)"],
};
