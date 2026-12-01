'use client';

import { useEffect, useRef, createElement } from 'react';
import { useAuth } from '@/firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import type { AppNotification } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

/**
 * Listens for new notifications in Firestore and triggers in-app UI toasts.
 * Push notifications are handled exclusively via Firebase Cloud Messaging (FCM).
 */
export function useNotificationListener() {
  const { profile } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const isFirstRun = useRef(true);
  const lastProcessedId = useRef<string | null>(null);

  useEffect(() => {
    const profileUid = profile?.uid || (profile as any)?.id;
    if (!profile || !profileUid || !firestore) return;

    const notificationsRef = collection(firestore, 'users', profileUid, 'notifications');

    const q = query(
      notificationsRef,
      orderBy('createdAt', 'desc'),
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (isFirstRun.current) {
        isFirstRun.current = false;
        if (!snapshot.empty) {
          lastProcessedId.current = snapshot.docs[0].id;
        }
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const notification = { ...data, id: change.doc.id } as AppNotification;

          if (notification.id === lastProcessedId.current) return;

          const createdTime = new Date(notification.createdAt).getTime();
          const now = Date.now();

          if (now - createdTime < 300000) {
            lastProcessedId.current = notification.id;

            toast({
              title: notification.title,
              description: notification.body,
              action: notification.url ? createElement(Button, {
                size: 'sm',
                variant: 'outline',
                onClick: () => router.push(notification.url!)
              }, 'View') : undefined,
            });
          }
        }
      });
    }, (error) => {
      console.warn('Notification Listener Error:', error);
    });

    return () => unsubscribe();
  }, [profile, firestore, toast, router]);
}
