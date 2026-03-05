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
    // 3. Ensure Service Worker is active and ready with a timeout
    console.log("Waiting for Service Worker to be ready...");
    
    // Timeout promise to prevent indefinite hanging on mobile
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Service Worker registration timed out. Try refreshing the page.')), 10000)
    );

    const registration = await (Promise.race([
      navigator.serviceWorker.ready,
      timeoutPromise
    ]) as Promise<ServiceWorkerRegistration>);

    if (!registration) {
        throw new Error('Service Worker registration not found. Ensure the app is loaded correctly.');
    }

    // 4. Register for FCM Token
    console.log("Requesting FCM token with VAPID key...");
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });

    if (token) {
      console.log("FCM Token Generated Successfully:", token);
      
      // Store token in User Profile for backend usage
      const userRef = doc(firestore, 'users', userId);
      await updateDoc(userRef, {
        fcmToken: token,
        updatedAt: new Date().toISOString()
      });

      // 5. Setup foreground message handler
      onMessage(messaging, (payload) => {
        console.log('Foreground message received:', payload);
        if (payload.notification) {
            const { title, body } = payload.notification;
            if (registration && 'showNotification' in registration) {
                registration.showNotification(title || 'Crest Notification', {
                    body: body || '',
                    icon: '/favicon.ico',
                    badge: '/favicon.ico',
                    tag: 'foreground-alert',
                });
            }
        }
      });

      return token;
    } else {
      throw new Error('No registration token available. Check your VAPID key and browser compatibility.');
    }
  } catch (error: any) {
    console.error("FCM Subscription Error Detail:", error);
    if (error.code === 'messaging/permission-blocked') {
        throw new Error('Notification permission was blocked. Please reset permissions in your browser address bar.');
    }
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
