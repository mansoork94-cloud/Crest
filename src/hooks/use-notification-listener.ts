
'use client';

import { useEffect } from 'react';
import { useAuth, useMemoFirebase } from '@/firebase';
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

function triggerBrowserNotification(notification: AppNotification) {
  if (!('Notification' in window)) return;

  if (Notification.permission === 'granted') {
    const n = new Notification(notification.title, {
      body: notification.body,
      icon: '/favicon.ico',
    });

    n.onclick = (e) => {
      e.preventDefault();
      if (notification.url) {
        window.open(notification.url, '_blank');
      }
    };
  }
}
