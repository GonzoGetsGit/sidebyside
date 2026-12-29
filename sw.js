// SidebySide Service Worker (sw.js)
const CACHE_NAME = 'sidebyside-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.jpeg',
  './icon-512.jpeg'
];

// Install Event: Cache core app files
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});
// Fetch Event: Network-First for HTML/navigation so updates appear right away,
// Cache-First for static assets (icons, manifest) with network fallback.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return response;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      return cachedResponse || fetch(req);
    })
  );
});

// Push Event: Ready for Firebase Cloud Messaging notifications (Phase 5)
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'SidebySide Reminder';
  const options = {
    body: data.body || 'Time to check in on your habits!',
    icon: './icon-192.jpeg',
    badge: './icon-192.jpeg'
  };
  event.waitUntil(self.registration.showNotification(title, options));
});