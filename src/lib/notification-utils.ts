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

export async function subscribeToPushNotifications(userId: string, firestore: Firestore) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Push notifications are not supported by this browser.');
  }
  
  const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!VAPID_PUBLIC_KEY) {
    throw new Error('VAPID keys are not configured. Please generate them and add them to your .env file. You can do this by running `npx web-push generate-vapid-keys` in the terminal.');
  }

  const registration = await navigator.serviceWorker.ready;
  const permission = await Notification.requestPermission();

  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied.');
  }

  let subscription = await registration.pushManager.getSubscription();
  if (subscription === null) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
  }

  const subscriptionsCollection = collection(firestore, 'users', userId, 'pushSubscriptions');
  // Use a hash of the endpoint as a simple ID to make it idempotent
  const subId = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(subscription.endpoint))
    .then(hash => Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''));

  const subRef = doc(subscriptionsCollection, subId);
  
  // Use setDoc with merge to create or update the subscription
  setDocumentNonBlocking(subRef, JSON.parse(JSON.stringify(subscription)), { merge: true });

  return subscription;
}

export async function isSubscribed() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return false;
    }
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        return subscription !== null;
    } catch (e) {
        console.error('Error checking subscription status:', e);
        return false;
    }
}
