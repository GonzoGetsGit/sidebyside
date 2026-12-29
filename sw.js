// SidebySide Service Worker (sw.js)
// Handles caching for offline use and future push notifications on iOS/Android.

const CACHE_NAME = 'sidebyside-v1';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json'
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

// Activate Event: Clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Fetch Event: Serve cached files when offline, otherwise fetch from network
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      return cachedResponse || fetch(event.request);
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