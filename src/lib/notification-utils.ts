
'use client';
import { collection, doc } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Subscribes the user to push notifications.
 * If VAPID keys are missing, it at least ensures browser permissions are requested
 * so the Firestore-based real-time listener can work.
 */
export async function subscribeToPushNotifications(userId: string, firestore: Firestore) {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Service workers are not supported by this browser.');
  }
  
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied.');
  }

  // If VAPID keys are configured, attempt real push subscription
  const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (VAPID_PUBLIC_KEY && 'PushManager' in window) {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    
    if (subscription === null) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
    }

    const subscriptionsCollection = collection(firestore, 'users', userId, 'pushSubscriptions');
    const subId = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(subscription.endpoint))
      .then(hash => Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''));

    const subRef = doc(subscriptionsCollection, subId);
    setDocumentNonBlocking(subRef, JSON.parse(JSON.stringify(subscription)), { merge: true });
    
    return subscription;
  }

  // If no VAPID key, we've still granted permission so the real-time listener in AppHeader/Layout can work
  return true;
}

export async function isSubscribed() {
    if (!('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
