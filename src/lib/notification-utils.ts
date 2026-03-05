
'use client';
import { doc, updateDoc } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { getToken, onMessage } from 'firebase/messaging';

/**
 * Subscribes the user to push notifications using Firebase Cloud Messaging (FCM).
 * @param userId The UID of the current user.
 * @param firestore The Firestore instance.
 * @param vapidKey The Public VAPID Key from Firebase Console (Cloud Messaging tab).
 */
export async function subscribeToPushNotifications(userId: string, firestore: Firestore, vapidKey?: string) {
  if (!('Notification' in window)) {
    throw new Error('Notifications are not supported by this browser.');
  }
  
  // 1. Request Permission
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied. Please enable them in your browser settings.');
  }

  // 2. Initialize FCM and get Token
  const { messaging } = initializeFirebase();
  if (!messaging) {
    throw new Error('Messaging service not available.');
  }

  if (!vapidKey || vapidKey.trim() === '') {
    throw new Error('VAPID Key is missing. Please provide your Web Push Key from Firebase Console.');
  }

  try {
    // FIX: Get the active service worker registration to avoid the default 404 lookup for firebase-messaging-sw.js
    const registration = await navigator.serviceWorker.ready;

    // Register for FCM Token using the existing PWA registration
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });

    if (token) {
      console.log("FCM Token Generated:", token);
      
      // Store token in User Profile for backend usage
      const userRef = doc(firestore, 'users', userId);
      await updateDoc(userRef, {
        fcmToken: token,
        updatedAt: new Date().toISOString()
      });

      // Also setup foreground message handler
      onMessage(messaging, (payload) => {
        console.log('Foreground message received:', payload);
        // Browser won't automatically show popups in foreground, we trigger it manually
        if (payload.notification) {
            new Notification(payload.notification.title || 'Notification', {
                body: payload.notification.body,
                icon: '/favicon.ico'
            });
        }
      });

      return token;
    } else {
      throw new Error('No registration token available. Request permission to generate one.');
    }
  } catch (error: any) {
    console.error("FCM Subscription Error:", error);
    throw error;
  }
}

export async function isSubscribed() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
