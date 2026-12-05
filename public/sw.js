const CACHE_NAME = 'clover-room-offline-v2';
const PRECACHE_REL_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './assets/chloe/chloe_idle.jpg',
  './assets/chloe/chloe_smug.jpg',
  './assets/chloe/chloe_flustered.jpg',
  './assets/chloe/chloe_shop.jpg',
  './assets/chloe/chloe_bonus_idle.jpg',
  './assets/chloe/chloe_bonus_smug.jpg',
  './assets/chloe/chloe_bonus_flustered.jpg',
  './assets/chloe/chloe_bonus_shop.jpg',
];

self.addEventListener('install', (event) => {
  const scope = self.registration.scope;
  const urls = PRECACHE_REL_PATHS.map((rel) => new URL(rel, scope).toString());
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(urls)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, copy);
            });
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    }),
  );
});
