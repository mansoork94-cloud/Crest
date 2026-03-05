
/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// Ensure the worker activates and takes control immediately
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// FCM Background Message Handler
// This event is triggered by the OS when a push message is received from FCM/APNS
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  event.waitUntil((async () => {
    try {
      const data = event.data.json();
      console.log("Background Push received:", data);

      // FCM payloads from the console are usually nested under 'notification'
      const notification = data.notification || data;
      const title = notification.title || 'Crest Update';
      const body = notification.body || notification.message || 'You have a new update.';
      
      // Extract custom data like redirect URL
      const url = data.data?.url || notification.url || '/dashboard';

      const options: NotificationOptions = {
        body: body,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        vibrate: [200, 100, 200],
        tag: data.tag || 'crest-alert',
        renotify: true,
        data: {
          url: url,
        },
        // High priority for mobile display
        dir: 'auto',
        lang: 'en',
        requireInteraction: false,
      };

      return self.registration.showNotification(title, options);
    } catch (e) {
      console.warn("Raw text push received:", e);
      const text = event.data.text();
      return self.registration.showNotification('Crest', {
        body: text,
        icon: '/favicon.ico',
      });
    }
  })());
});

/**
 * Handle notification clicks - open the specific URL and focus the app
 */
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const urlToOpen = new URL(event.notification.data?.url || '/dashboard', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((clientList) => {
      // If a window is already open, focus it and navigate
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
