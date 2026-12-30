const CACHE_NAME = 'sidebyside-v14';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.jpeg',
  './icon-512.jpeg'
];

const LIVE_API_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'fcm.googleapis.com',
  'fcmregistrations.googleapis.com',
  'firebaseinstallations.googleapis.com'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isLiveApiRequest(url) {
  return LIVE_API_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host));
}

function isCacheableCdnAsset(url) {
  return (
    url.hostname === 'cdn.tailwindcss.com' ||
    (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))
  );
}

function offlineResponse() {
  return new Response('', { status: 503, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (isLiveApiRequest(url)) return;

  // Stale-while-revalidate for Tailwind CDN & Firebase SDK modules
  if (isCacheableCdnAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => null);

          if (cached) {
            event.waitUntil(networkPromise);
            return cached;
          }
          return networkPromise.then((res) => res || offlineResponse());
        })
      )
    );
    return;
  }

  // Network-first for HTML navigations; update both ./index.html and ./
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copyIndex = res.clone();
            const copyRoot = res.clone();
            caches.open(CACHE_NAME).then((c) => {
              c.put('./index.html', copyIndex);
              c.put('./', copyRoot);
            });
          }
          return res;
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((c) =>
            c.match('./index.html').then((cached) => cached || c.match('./') || offlineResponse())
          )
        )
    );
    return;
  }

  // Scoped cache-first for same-origin static files
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              if (res && res.ok) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => offlineResponse());
        })
      )
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { data: { body: event.data ? event.data.text() : 'New SidebySide update.' } };
  }

  const title = payload.data?.title || payload.notification?.title || 'SidebySide';
  const body = payload.data?.body || payload.notification?.body || 'You have a new update.';
  const iconUrl = payload.data?.icon || new URL('./icon-192.jpeg', self.registration.scope).href;
  const targetUrl = payload.data?.url || payload.fcmOptions?.link || self.registration.scope;
  const tag = payload.data?.tag || undefined;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag,
      data: { url: targetUrl }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
