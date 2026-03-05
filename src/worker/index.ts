/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

// FCM Background Message Handler
// This event is triggered when a push message is received from FCM/APNS
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;

  try {
    // FCM payloads sent from the Firebase Console are nested under 'notification'
    // or sometimes sent as raw JSON depending on the sender tool.
    const data = event.data.json();
    console.log("Push event received in worker:", data);

    // Extract content defensively
    const notification = data.notification || data;
    const title = notification.title || 'Crest Update';
    const body = notification.body || notification.message || 'You have a new update.';
    
    // Optional: Extract custom data like redirect URL
    const url = data.data?.url || notification.url || '/';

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
      // Ensure the notification is "high priority" for mobile
      dir: 'auto',
      lang: 'en',
    };

    event.waitUntil(self.registration.showNotification(title, options));
  } catch (e) {
    // Fallback if JSON parsing fails (might be a simple string)
    console.warn("Could not parse push data as JSON, falling back to text:", e);
    const text = event.data.text();
    
    event.waitUntil(
      self.registration.showNotification('Crest', {
        body: text,
        icon: '/favicon.ico',
      })
    );
  }
});

/**
 * Handle notification clicks - open the specific URL provided in the payload
 */
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const urlToOpen = new URL(event.notification.data.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((clientList) => {
      // If a window is already open, focus it and navigate
      if (clientList.length > 0) {
        let client = clientList[0];
        for (const c of clientList) {
          if (c.focused) {
            client = c;
          }
        }
        return client.focus().then((c) => c.navigate(urlToOpen));
      }
      // Otherwise open a new window
      return self.clients.openWindow(urlToOpen);
    })
  );
});