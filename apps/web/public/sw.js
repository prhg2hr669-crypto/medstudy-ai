/*
 * MedStudy AI service worker: installability and an honest offline shell.
 *
 * - Pages always come from the network: they carry the student's data and
 *   must never be served stale or from a shared cache. Without a network the
 *   student gets /offline.
 * - Hashed build assets, icons, the 3D heart model and the versioned OCR
 *   engine and model (/vendor) are cached on first use (they are public and
 *   immutable), so the app shell, the HeartLab model and the text recognition
 *   load fast on the next visit.
 * - API calls and React Server Component payloads are never cached.
 *
 * Bump VERSION when this file changes so old caches are dropped.
 */
const VERSION = 'v2';
const SHELL = `medstudy-shell-${VERSION}`;
const ASSETS = `medstudy-assets-${VERSION}`;
const ASSET_LIMIT = 240;
const PRECACHE = ['/offline', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('medstudy-') && k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  // Oldest entries first: Cache Storage keeps insertion order.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - ASSET_LIMIT)).map((k) => cache.delete(k)));
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline', { cacheName: SHELL })));
    return;
  }
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/models/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/vendor/')
  ) {
    event.respondWith(cacheFirst(request));
  }
  // Everything else (API, RSC payloads, pages fetched by the router): network only.
});
