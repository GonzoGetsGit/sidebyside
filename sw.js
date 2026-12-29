// SidebySide Service Worker (sw.js)
const CACHE_NAME = 'sidebyside-v5';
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

// Activate Event: Clean up old caches (e.g., sidebyside-v1, sidebyside-v2)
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

// Fetch Event: Network-First for HTML/navigation so updates appear right away,
// Runtime cache for Tailwind CDN so styling works offline (#7),
// Cache-First for static assets (icons, manifest) with network fallback.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.url.includes('cdn.tailwindcss.com')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) =>
          cached || fetch(req).then((response) => {
            cache.put(req, response.clone());
            return response;
          }).catch(() => new Response('', { status: 503 }))
        )
      )
    );
    return;
  }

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
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { notification: { title: 'SidebySide', body: event.data ? event.data.text() : '' } };
  }
  const notif = payload.notification || payload;
  const title = notif.title || 'SidebySide Reminder';
  const options = {
    body: notif.body || 'Time to check in on your habits!',
    icon: './icon-192.jpeg',
    badge: './icon-192.jpeg',
    data: payload.data || {}
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// Notification Click Event: Open or focus the SidebySide app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('./index.html');
    })
  );
});