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
 * Prioritizes permission granting for real-time Firestore listeners.
 */
export async function subscribeToPushNotifications(userId: string, firestore: Firestore) {
  if (!('Notification' in window)) {
    throw new Error('Notifications are not supported by this browser.');
  }
  
  // 1. Always request permission first.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied. Please enable them in your browser settings.');
  }

  // 2. Attempt background push subscription (optional enhancement)
  // We use a try-catch so that mobile users can still use real-time alerts even if 
  // the background push service registration fails.
  const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  
  if (VAPID_PUBLIC_KEY && VAPID_PUBLIC_KEY.trim() !== '' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      
      if (subscription === null) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
          });
      }

      if (subscription) {
        const subscriptionsCollection = collection(firestore, 'users', userId, 'pushSubscriptions');
        const encoder = new TextEncoder();
        const data = encoder.encode(subscription.endpoint);
        const hashBuffer = await crypto.subtle.digest('SHA-1', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const subId = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

        const subRef = doc(subscriptionsCollection, subId);
        setDocumentNonBlocking(subRef, JSON.parse(JSON.stringify(subscription)), { merge: true });
      }
    } catch (pushError) {
      // Log but don't fail - real-time alerts via Firestore are the primary mechanism
      console.warn("Mobile PushManager registration skipped or failed. Real-time alerts will still function while app is active.", pushError);
    }
  }

  return true;
}

export async function isSubscribed() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
