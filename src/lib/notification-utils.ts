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
  if (typeof window === 'undefined') return;

  if (!('Notification' in window)) {
    throw new Error('Notifications are not supported by this browser.');
  }
  
  // 1. Request Permission
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission for notifications was denied. Please enable them in your browser settings.');
  }

  // 2. Initialize FCM
  const { messaging } = initializeFirebase();
  if (!messaging) {
    throw new Error('Messaging service not available or not supported in this environment.');
  }

  if (!vapidKey || vapidKey.trim() === '') {
    throw new Error('VAPID Key is missing. Please provide your Web Push Key from Firebase Console.');
  }

  try {
    // 3. Ensure Service Worker is active
    // We use the existing PWA service worker instead of the default firebase-messaging-sw.js
    const registration = await navigator.serviceWorker.ready;

    if (!registration) {
        throw new Error('Service Worker registration not found. Ensure the app is loaded correctly.');
    }

    // 4. Register for FCM Token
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

      // 5. Setup foreground message handler
      // This triggers when the app is OPEN and focused
      onMessage(messaging, (payload) => {
        console.log('Foreground message received:', payload);
        
        // Show a native notification if possible
        if (payload.notification) {
            const { title, body } = payload.notification;
            
            // On mobile, we prefer using the registration to show the notification
            if (registration && 'showNotification' in registration) {
                registration.showNotification(title || 'Crest Notification', {
                    body: body || '',
                    icon: '/favicon.ico',
                    badge: '/favicon.ico',
                    tag: 'foreground-alert',
                });
            } else {
                new Notification(title || 'Crest Notification', {
                    body: body || '',
                    icon: '/favicon.ico'
                });
            }
        }
      });

      return token;
    } else {
      throw new Error('No registration token available. Check your VAPID key and browser compatibility.');
    }
  } catch (error: any) {
    console.error("FCM Subscription Error:", error);
    throw error;
  }
}

/**
 * Checks if the browser has notification permissions.
 */
export async function isSubscribed() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
