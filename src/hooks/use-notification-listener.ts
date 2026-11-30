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
 * Listens for new notifications in Firestore and triggers UI toasts and browser notifications.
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
            
            // 1. Trigger in-app UI Toast (Top-Right)
            toast({
              title: notification.title,
              description: notification.body,
              action: notification.url ? createElement(Button, {
                size: "sm",
                variant: "outline",
                onClick: () => router.push(notification.url!)
              }, "View") : undefined,
            });

            // 2. Trigger browser-level notification
            triggerBrowserNotification(notification);
          }
        }
      });
    }, (error) => {
      console.warn("Notification Listener Error:", error);
    });

    return () => unsubscribe();
  }, [profile, firestore, toast, router]);
}

async function triggerBrowserNotification(notification: AppNotification) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;

  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }

  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration) {
        await registration.showNotification(notification.title, {
          body: notification.body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          ...({ vibrate: [200, 100, 200] } as any),
          tag: notification.id || 'crest-alert',
          renotify: true,
          data: {
            url: notification.url || '/',
          },
        });
        return;
      }
    }
    
    new Notification(notification.title, {
      body: notification.body,
      icon: '/favicon.ico',
    });
  } catch (error) {
    console.error("Critical error showing notification:", error);
  }
}
