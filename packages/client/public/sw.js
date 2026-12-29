// Network-first Service Worker for standalone PWA App installability on Android, iOS & PC
const CACHE_NAME = 'backrooms-app-v3';
const SHELL_ASSETS = [
  './',
  './manifest.webmanifest?v=3',
  './icons/app-icon-192-v3.png',
  './icons/app-icon-512-v3.png',
  './icons/apple-touch-icon-v3.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok && event.request.mode === 'navigate') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./', copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./'))),
  );
});
