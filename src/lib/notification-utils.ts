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
  
  // 1. Always request permission first. This is required for both real push and simulated push.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied. Please enable them in your browser settings.');
  }

  // 2. Attempt real background push subscription only if VAPID keys are present
  const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  
  if (VAPID_PUBLIC_KEY && VAPID_PUBLIC_KEY.trim() !== '' && 'serviceWorker' in navigator && 'PushManager' in window) {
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
        const subId = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(subscription.endpoint))
          .then(hash => Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''));

        const subRef = doc(subscriptionsCollection, subId);
        setDocumentNonBlocking(subRef, JSON.parse(JSON.stringify(subscription)), { merge: true });
        return subscription;
      }
    } catch (pushError) {
      console.warn("Background push registration failed, but permissions are granted. Real-time alerts will still work.", pushError);
      // We don't throw here so the user sees a "success" state because permissions ARE granted.
    }
  }

  // If no VAPID key or background push failed, we've still granted permission 
  // so the real-time listener in AppHeader/Layout will successfully show popups.
  return true;
}

export async function isSubscribed() {
    if (!('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
