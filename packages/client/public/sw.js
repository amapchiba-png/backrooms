// Minimal network-first Service Worker for PWA Home Screen / Desktop icon installability
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Always fetch fresh from network so updates & changelog.json are never stale
  event.respondWith(fetch(event.request));
});
