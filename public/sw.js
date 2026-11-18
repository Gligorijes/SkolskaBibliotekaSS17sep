/* global self, caches, fetch, URL */
/**
 * Service Worker za školsku biblioteku.
 * - Statički resursi (hashirani Next.js fajlovi, ikone, manifest): cache-first.
 * - Katalog: network-first, keš samo kao offline fallback poslednje posećene verzije.
 * - API, auth i lične/dinamičke rute: uvek mreža, nikad keširano.
 */
const VERSION = "v2";
const STATIC_CACHE = `sb-static-${VERSION}`;
const PAGES_CACHE = `sb-pages-${VERSION}`;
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
        keys.filter((k) => ![STATIC_CACHE, PAGES_CACHE].includes(k)).map((k) => caches.delete(k)),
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

  // Samo javni katalog se kešira kao offline fallback (network-first).
  if (request.mode === "navigate" && (url.pathname === "/katalog" || url.pathname.startsWith("/katalog/"))) {
    event.respondWith(networkFirst(request, PAGES_CACHE));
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
  }).catch(() => undefined);
  return cached || network || fetch(request);
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const offline = await caches.match(OFFLINE_URL);
    if (offline) return offline;
    throw new Error("offline");
  }
}
