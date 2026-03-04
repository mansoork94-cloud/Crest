
'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { AppNotification } from '@/lib/types';

/**
 * Listens for new notifications in Firestore and triggers browser system notifications.
 */
export function useNotificationListener() {
  const { profile } = useAuth();
  const firestore = useFirestore();
  const isFirstRun = useRef(true);

  useEffect(() => {
    if (!profile || !firestore) return;

    console.log("Initializing notification listener for user:", profile.uid);

    const notificationsRef = collection(firestore, 'users', profile.uid, 'notifications');
    
    // We listen to the most recent notifications
    const q = query(
      notificationsRef,
      orderBy('createdAt', 'desc'),
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      // Skip the very first run to avoid triggering popups for historical data
      if (isFirstRun.current) {
        console.log("Initial notification sync complete. Listening for new alerts...");
        isFirstRun.current = false;
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const notification = change.doc.data() as AppNotification;
          
          // Verify the notification is actually new (created within the last 60 seconds)
          // to prevent accidental replays
          const createdTime = new Date(notification.createdAt).getTime();
          const now = Date.now();
          
          if (now - createdTime < 60000) {
            console.log("New live notification detected:", notification.title);
            triggerBrowserNotification(notification);
          }
        }
      });
    }, (error) => {
      console.error("Firestore Notification Listener Error:", error);
    });

    return () => unsubscribe();
  }, [profile, firestore]);
}

async function triggerBrowserNotification(notification: AppNotification) {
  if (!('Notification' in window)) {
    console.warn("This browser does not support desktop notifications.");
    return;
  }

  if (Notification.permission !== 'granted') {
    console.warn("Notification permission is not granted. Current state:", Notification.permission);
    return;
  }

  try {
    // Attempt to use the Service Worker registration for better PWA reliability
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration) {
        await registration.showNotification(notification.title, {
          body: notification.body,
          icon: '/favicon.ico',
          badge: '/favicon.ico', // monochrome badge for status bar
          vibrate: [100, 50, 100],
          tag: notification.id || 'crest-alert', // prevent duplicates of same ID
          renotify: true,
          data: {
            url: notification.url || '/',
          },
        });
        console.log("Notification triggered successfully via Service Worker.");
        return;
      }
    }
    
    // Fallback to standard Notification API if SW is not ready
    new Notification(notification.title, {
      body: notification.body,
      icon: '/favicon.ico',
    });
    console.log("Notification triggered successfully via standard API.");
  } catch (error) {
    console.error("Error showing notification:", error);
  }
}
