/* global self, caches, fetch, URL */
/**
 * Service Worker za školsku biblioteku.
 * - Statički resursi (hashirani Next.js fajlovi, ikone, manifest): cache-first.
 * - HTML navigacija: uvek mreža; offline fallback je statična `/offline` stranica.
 * - API, auth i lične/dinamičke rute: uvek mreža, nikad keširano.
 *
 * HTML se namerno ne kešira: katalog se server-renderuje sa podacima prijavljenog
 * korisnika, pa bi keširan odgovor na deljenom računaru mogao da prikaže tuđe ime.
 */
const VERSION = "v3";
const STATIC_CACHE = `sb-static-${VERSION}`;
const OFFLINE_URL = "/offline";

const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  OFFLINE_URL,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API i auth: uvek mreža (nikad ne keširamo lične podatke).
  if (url.pathname.startsWith("/api/")) return;

  // Next.js hashirana statika: cache-first (fajlovi se nikad ne menjaju pod istim imenom).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // PWA resursi: stale-while-revalidate.
  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest" || url.pathname.startsWith("/_next/image")) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
    return;
  }

  // Navigacija uvek ide na mrežu. Offline prikazujemo samo statičnu stranicu.
  if (request.mode === "navigate") {
    event.respondWith(navigationOnly(request));
  }
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });

  if (cached) {
    // Pozadinsko osvežavanje: greška mreže ne sme da poništi keširani odgovor.
    network.catch(() => undefined);
    return cached;
  }
  // Bez keša vraćamo mrežu; `network` je Promise (uvek truthy), pa ga ne smemo
  // stavljati u `||` lanac – to je ranije davalo `undefined` pri greški mreže.
  return network;
}

async function navigationOnly(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match(OFFLINE_URL);
    if (offline) return offline;
    throw new Error("offline");
  }
}
