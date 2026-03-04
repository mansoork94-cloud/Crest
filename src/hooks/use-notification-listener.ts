
'use client';

import { useEffect } from 'react';
import { useAuth } from '@/firebase';
import { collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { AppNotification } from '@/lib/types';

/**
 * Listens for new notifications in Firestore and triggers browser system notifications.
 */
export function useNotificationListener() {
  const { profile } = useAuth();
  const firestore = useFirestore();

  useEffect(() => {
    if (!profile || !firestore) return;

    // We only care about notifications created AFTER the app was loaded to prevent old popups
    const loadTime = new Date().toISOString();
    const notificationsRef = collection(firestore, 'users', profile.uid, 'notifications');
    const q = query(
      notificationsRef,
      where('createdAt', '>', loadTime),
      orderBy('createdAt', 'desc'),
      limit(1)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const notification = change.doc.data() as AppNotification;
          triggerBrowserNotification(notification);
        }
      });
    });

    return () => unsubscribe();
  }, [profile, firestore]);
}

async function triggerBrowserNotification(notification: AppNotification) {
  if (!('serviceWorker' in navigator)) return;

  try {
    const registration = await navigator.serviceWorker.ready;
    
    // Check permission - we don't request it here to avoid annoying popups
    // User should have enabled it in the Profile page
    if (Notification.permission === 'granted') {
      registration.showNotification(notification.title, {
        body: notification.body,
        icon: '/favicon.ico',
        badge: '/favicon.ico', // monochrome badge for Android status bar
        vibrate: [100, 50, 100],
        data: {
          url: notification.url || '/',
        },
      });
    }
  } catch (error) {
    console.error("Error showing notification via Service Worker:", error);
  }
}
