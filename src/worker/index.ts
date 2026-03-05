/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// Ensure the new worker takes control immediately
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

/**
 * FCM Background Message Handler (Push Event)
 * Optimized for High-Priority delivery on Android and iOS lock screens.
 */
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  event.waitUntil((async () => {
    try {
      const data = event.data.json();
      console.log("Background push received:", data);

      // Extract details from standard FCM Console or Custom payload formats
      const notification = data.notification || data.data || data;
      const title = notification.title || 'Crest Update';
      const body = notification.body || notification.message || 'New update available in Crest.';
      const url = data.data?.url || notification.url || '/dashboard';

      // Show high-priority notification with aggressive visibility settings
      return self.registration.showNotification(title, {
        body: body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        // HIGH PRIORITY SETTINGS:
        vibrate: [300, 100, 300, 100, 400], // Stronger vibration pattern
        tag: 'crest-urgent-alert', // Standardized tag
        renotify: true, // Re-trigger alert/vibration for every message
        requireInteraction: true, // Keep notification visible until user interacts
        silent: false,
        data: { url },
        actions: [
          { action: 'open', title: 'Open App' }
        ]
      });
    } catch (e) {
      console.warn("Raw payload received:", event.data.text());
      return self.registration.showNotification('Crest Alert', {
        body: event.data.text(),
        icon: '/favicon.ico',
        vibrate: [200, 100, 200],
        requireInteraction: true
      });
    }
  })());
});

/**
 * Handle notification clicks to open the app at the correct URL
 */
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const urlToOpen = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((clientList) => {
      // Focus existing window if open
      for (const client of clientList) {
        if (client.url === urlToOpen && 'focus' in client) {
          return (client as any).focus();
        }
      }
      // Otherwise open new
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlToOpen);
      }
    })
  );
});
