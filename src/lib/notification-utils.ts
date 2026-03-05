'use client';
import { doc, updateDoc } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { getToken, onMessage } from 'firebase/messaging';

/**
 * Subscribes the user to push notifications using Firebase Cloud Messaging (FCM).
 * Handles aggressive Service Worker registration for mobile reliability.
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
    throw new Error('Messaging service not available.');
  }

  if (!vapidKey || vapidKey.trim() === '') {
    throw new Error('VAPID Key is missing.');
  }

  try {
    // 3. Persistent Service Worker Discovery
    console.log("Checking for Service Worker...");
    
    // Timeout promise to prevent indefinite hanging on mobile
    const timeoutPromise = new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error('Service Worker registration timed out. Please refresh the page and ensure the app is installed.')), 20000)
    );

    const getRegistration = async () => {
        // First try the 'ready' promise
        let reg = await navigator.serviceWorker.ready;
        
        // If not ready, check existing list
        if (!reg) {
            const regs = await navigator.serviceWorker.getRegistrations();
            reg = regs.find(r => r.active) || regs[0];
        }

        // If still nothing, attempt a manual register of the compiled file
        if (!reg) {
            console.log("Attempting manual registration of /sw.js...");
            reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        }
        
        return reg;
    };

    const registration = await Promise.race([
      getRegistration(),
      timeoutPromise
    ]) as ServiceWorkerRegistration;

    if (!registration) {
        throw new Error('Service Worker not found. Please ensure the app is added to home screen, refresh, and try again.');
    }

    // 4. Register for FCM Token
    console.log("Requesting FCM token with registration:", registration.scope);
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });

    if (token) {
      console.log("FCM Token Generated:", token);
      
      // Store token in User Profile
      const userRef = doc(firestore, 'users', userId);
      await updateDoc(userRef, {
        fcmToken: token,
        updatedAt: new Date().toISOString()
      });

      // Setup foreground message handler
      onMessage(messaging, (payload) => {
        console.log('Foreground message received:', payload);
        if (payload.notification) {
            const { title, body } = payload.notification;
            new Notification(title || 'Crest Alert', {
                body: body || '',
                icon: '/favicon.ico',
            });
        }
      });

      return token;
    } else {
      throw new Error('No registration token available. Check your VAPID key.');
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
