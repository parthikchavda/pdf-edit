// PDF Studio Pro — Service Worker
// Strategy: precache the app shell on install, then cache-as-you-go (stale-while-revalidate)
// for everything else (including the CDN libraries + fonts), so after the first successful
// visit the whole app — UI, pdf.js, pdf-lib, fonts — works with zero network connection.

const CACHE_NAME = 'pdf-studio-pro-v2';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './favicon.ico',
  './favicon-16.png',
  './favicon-32.png',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle GET requests; let everything else (e.g. POST) pass through untouched.
  if (req.method !== 'GET') return;

  // App navigations: try the network first (to pick up updates), fall back to the
  // cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Everything else (CSS, JS libs from CDN, Google Fonts, icons, etc.):
  // stale-while-revalidate — serve from cache instantly if we have it, and
  // refresh the cache in the background when online. First-ever fetch (online)
  // populates the cache so later offline visits are fully covered.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
