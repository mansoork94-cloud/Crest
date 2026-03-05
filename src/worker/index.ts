/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// Basic install/activate to ensure control
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

/**
 * FCM Background Message Handler (Push Event)
 * Configured for High-Priority delivery on mobile devices.
 */
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  event.waitUntil((async () => {
    try {
      const data = event.data.json();
      console.log("Background push received:", data);

      // Extract details from standard FCM Console or Custom payload formats
      const notification = data.notification || data;
      const title = notification.title || 'Crest Update';
      const body = notification.body || notification.message || 'Check the app for details.';
      const url = data.data?.url || notification.url || '/dashboard';

      // Show high-priority notification
      return self.registration.showNotification(title, {
        body: body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        // HIGH PRIORITY SETTINGS:
        vibrate: [200, 100, 200, 100, 200], // Strong vibration pattern
        tag: data.tag || 'crest-urgent-alert', // Replacing existing tags with same ID
        renotify: true, // Alert even if same tag is already visible
        requireInteraction: true, // Don't auto-hide on mobile
        data: { url },
        actions: [
          { action: 'open', title: 'View Details' }
        ]
      });
    } catch (e) {
      console.warn("Raw text payload received:", event.data.text());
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
 * Handle notification clicks
 */
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const urlToOpen = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((clientList) => {
      // If a window is already open at this URL, focus it
      for (const client of clientList) {
        if (client.url === urlToOpen && 'focus' in client) {
          return (client as any).focus();
        }
      }
      // Otherwise open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlToOpen);
      }
    })
  );
});
