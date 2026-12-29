// SidebySide Service Worker (sw.js)
const CACHE_NAME = 'sidebyside-v8';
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

// Activate Event: Clean up old caches and take control immediately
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

// Fetch Event:
// - Skip non-GET & cross-origin Firebase streams (iOS Safari safe)
// - Runtime cache for Tailwind CDN so styling works offline
// - Network-First for same-origin HTML/navigation
// - Cache-First for same-origin static assets
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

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

  let reqUrl;
  try {
    reqUrl = new URL(req.url);
  } catch {
    return;
  }
  if (reqUrl.origin !== self.location.origin) return;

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
      return cachedResponse || fetch(req).catch(() => new Response('', { status: 503 }));
    })
  );
});

// Push Event: Display incoming FCM push notifications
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