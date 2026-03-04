'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit, Timestamp } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { AppNotification } from '@/lib/types';

/**
 * Listens for new notifications in Firestore and triggers browser system notifications.
 * Optimized for mobile/PWA reliability.
 */
export function useNotificationListener() {
  const { profile } = useAuth();
  const firestore = useFirestore();
  const isFirstRun = useRef(true);
  const lastProcessedId = useRef<string | null>(null);

  useEffect(() => {
    if (!profile || !firestore) return;

    console.log("Initializing notification listener for user:", profile.uid);

    const notificationsRef = collection(firestore, 'users', profile.uid, 'notifications');
    
    // Listen for the most recent notifications
    const q = query(
      notificationsRef,
      orderBy('createdAt', 'desc'),
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      // Skip the very first run to avoid triggering popups for historical data
      if (isFirstRun.current) {
        console.log("Initial notification sync complete. Listening for live mobile alerts...");
        isFirstRun.current = false;
        // Mark existing IDs as seen
        if (!snapshot.empty) {
            lastProcessedId.current = snapshot.docs[0].id;
        }
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const notification = { ...data, id: change.doc.id } as AppNotification;
          
          // Double-check to prevent duplicate processing
          if (notification.id === lastProcessedId.current) return;

          // Verify the notification is actually new (created within the last 5 minutes)
          // Mobile devices can sometimes be slow to sync or have clock drift
          const createdTime = new Date(notification.createdAt).getTime();
          const now = Date.now();
          
          if (now - createdTime < 300000) { // 5 minute window for mobile resiliency
            console.log("New mobile notification detected:", notification.title);
            lastProcessedId.current = notification.id;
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

  // Request permission if not already handled (safeguard for mobile)
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }

  if (Notification.permission !== 'granted') {
    console.warn("Notification permission not granted. Cannot show alert on mobile.");
    return;
  }

  try {
    // Standard PWA approach: Use the Service Worker registration
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration) {
        await registration.showNotification(notification.title, {
          body: notification.body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          vibrate: [200, 100, 200],
          tag: notification.id || 'crest-alert',
          renotify: true,
          data: {
            url: notification.url || '/',
          },
          // Mobile specific priorities
          dir: 'auto',
          lang: 'en',
          requireInteraction: false,
        });
        console.log("Mobile notification triggered via Service Worker.");
        return;
      }
    }
    
    // Desktop/Fallback
    new Notification(notification.title, {
      body: notification.body,
      icon: '/favicon.ico',
    });
    console.log("Notification triggered via legacy API.");
  } catch (error) {
    console.error("Critical error showing notification:", error);
  }
}
