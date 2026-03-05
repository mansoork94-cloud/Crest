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
    // 3. Ensure Service Worker is active and ready
    console.log("Locating Service Worker...");
    
    let registration: ServiceWorkerRegistration | undefined;

    // Try to get the ready registration with a generous timeout
    try {
        const timeoutPromise = new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('TIMEOUT')), 20000)
        );

        registration = await (Promise.race([
            navigator.serviceWorker.ready,
            timeoutPromise
        ]) as Promise<ServiceWorkerRegistration>);
    } catch (e) {
        console.warn("SW Ready event timed out or failed, searching active registrations...");
        const registrations = await navigator.serviceWorker.getRegistrations();
        // Fallback to the first active registration found
        registration = registrations.find(reg => reg.active);
    }

    if (!registration) {
        throw new Error('Service Worker not found. Please ensure the app is installed/added to home screen, refresh, and try again.');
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
            // Use the registration we found to show the notification
            registration?.showNotification(title || 'Crest Notification', {
                body: body || '',
                icon: '/favicon.ico',
                badge: '/favicon.ico',
                tag: 'foreground-alert',
            });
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
    // Re-throw the original error message if it's our custom timeout/missing error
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
