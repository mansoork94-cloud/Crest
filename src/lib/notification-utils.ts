'use client';
import { doc, updateDoc } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';
import { getToken, onMessage } from 'firebase/messaging';

/**
 * Subscribes the user to push notifications using Firebase Cloud Messaging (FCM).
 * Optimized for domain-specific registration and high reliability on mobile.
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
    // 3. Robust Service Worker Handshake
    console.log("Locating Service Worker for FCM...");
    
    const timeoutPromise = new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error('Service Worker discovery timed out. Try refreshing the page.')), 20000)
    );

    const getRegistration = async () => {
        // Try the standard ready promise
        let reg = await navigator.serviceWorker.ready;
        
        // If not ready, scan active list
        if (!reg) {
            const regs = await navigator.serviceWorker.getRegistrations();
            reg = regs.find(r => r.active && r.active.scriptURL.includes('sw.js')) || regs[0];
        }

        // Final fallback: Manual re-registration to fix 404 errors
        if (!reg) {
            console.log("Manually registering /sw.js...");
            reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        }
        
        return reg;
    };

    const registration = await Promise.race([
      getRegistration(),
      timeoutPromise
    ]) as ServiceWorkerRegistration;

    if (!registration) {
        throw new Error('Service Worker not found. Please ensure the app is installed (Add to Home Screen) and refresh.');
    }

    // 4. Register for FCM Token using the specific registration
    console.log("Requesting FCM token with registration scope:", registration.scope);
    const token = await getToken(messaging, {
      vapidKey: vapidKey.trim(),
      serviceWorkerRegistration: registration,
    });

    if (token) {
      console.log("FCM Token Active:", token);
      
      // Store token in User Profile
      const userRef = doc(firestore, 'users', userId);
      await updateDoc(userRef, {
        fcmToken: token,
        updatedAt: new Date().toISOString()
      });

      // Handle foreground messages
      onMessage(messaging, (payload) => {
        console.log('Foreground message received:', payload);
        if (payload.notification) {
            const { title, body } = payload.notification;
            new Notification(title || 'Crest Alert', {
                body: body || '',
                icon: '/favicon.ico',
                vibrate: [200, 100, 200],
            });
        }
      });

      return token;
    } else {
      throw new Error('No registration token available. Verify your VAPID key in the console.');
    }
  } catch (error: any) {
    console.error("FCM Subscription Critical Error:", error);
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
