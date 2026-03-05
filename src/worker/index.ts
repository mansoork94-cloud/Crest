/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// Basic install/activate to ensure control
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// FCM Background Message Handler
// This handles the 'push' event which is low-level and works when the app is closed.
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  event.waitUntil((async () => {
    try {
      const data = event.data.json();
      console.log("Background push payload:", data);

      // Handle standard FCM console payloads (nested under 'notification')
      const notification = data.notification || data;
      const title = notification.title || 'Daylight Notification';
      const body = notification.body || notification.message || 'New update received.';
      
      // Data for clicking the notification
      const url = data.data?.url || notification.url || '/dashboard';

      return self.registration.showNotification(title, {
        body: body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        vibrate: [200, 100, 200],
        tag: data.tag || 'daylight-alert',
        renotify: true,
        data: { url },
      });
    } catch (e) {
      // Fallback for non-JSON payloads
      return self.registration.showNotification('Daylight', {
        body: event.data.text(),
        icon: '/favicon.ico',
      });
    }
  })());
});

/**
 * Handle notification clicks - open the specific URL
 */
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const urlToOpen = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((clientList) => {
      // Focus if already open
      for (const client of clientList) {
        if (client.url === urlToOpen && 'focus' in client) {
          return (client as any).focus();
        }
      }
      // Or open new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlToOpen);
      }
    })
  );
});
