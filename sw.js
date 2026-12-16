const CACHE_NAME = 'telephone-pwa-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './telephone-192x192.png',
  './telephone-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Skip live Firebase, PeerJS, or external API calls
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});

// Handle incoming Web Push / FCM notifications (when app is in background or closed)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { body: event.data ? event.data.text() : 'Incoming Call' };
  }

  const callerName = payload.callerName || payload.title || 'TelePhone';
  const callType = payload.callType === 'audio' ? 'Audio' : 'Video';
  const title = payload.title || `${callerName} · Incoming ${callType} Call`;
  const options = {
    body: payload.body || 'Tap to answer the call',
    icon: './telephone-512x512.png',
    badge: './telephone-192x192.png',
    tag: 'telephone-incoming-call',
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [500, 250, 500, 250, 500, 250, 500],
    data: {
      url: payload.url || './index.html',
      callType: payload.callType || 'video',
      callerName
    },
    actions: [
      { action: 'accept', title: 'Answer' },
      { action: 'reject', title: 'Decline' }
    ]
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Handle notification tap or Answer / Decline action buttons
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action || 'open';
  const baseUrl = (event.notification.data && event.notification.data.url) || './index.html';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'CALL_ACTION', action });
          return;
        }
      }
      if (self.clients.openWindow) {
        const sep = baseUrl.includes('?') ? '&' : '?';
        const target = action === 'open' ? baseUrl : `${baseUrl}${sep}call_action=${encodeURIComponent(action)}`;
        return self.clients.openWindow(target);
      }
    })
  );
});