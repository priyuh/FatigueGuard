// FatigueGuard Service Worker
// Purpose: notification support and caching only.
// NOTE: Webcam access is NOT available in service workers — all CV runs in the main thread.

self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

// Handle notification clicks — focus the app tab
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      if (clients.length > 0) {
        const appClient = clients.find(c => c.url.includes(self.location.origin)) ?? clients[0];
        return appClient.focus();
      }
      return self.clients.openWindow('/');
    })
  );
});

// Receive messages from the main thread (e.g. to show a notification)
self.addEventListener('message', event => {
  if (event.data?.type === 'SHOW_NOTIFICATION') {
    const { title, body, tag, requireInteraction } = event.data;
    self.registration.showNotification(title, {
      body,
      icon: '/favicon.ico',
      tag: tag ?? 'fatigueguard',
      renotify: true,
      requireInteraction: !!requireInteraction,
    });
  }
});
