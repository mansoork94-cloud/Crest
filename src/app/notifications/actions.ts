
'use client';

import { collection, addDoc } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase';

// Since we cannot run a backend with private VAPID keys easily in a prototype,
// we use a real-time Firestore collection to simulate push notifications.
// The client will listen to this collection and trigger a browser notification.

interface NotificationPayload {
    title: string;
    body: string;
    url: string;
}

/**
 * "Sends" a notification by recording it in Firestore.
 * In a real app, a Cloud Function would trigger on this write and send a true push.
 */
export async function sendNotification(userId: string, payload: NotificationPayload): Promise<{ success: boolean; error?: string }> {
  console.log(`Triggering in-app notification for user ${userId}:`, payload);

  try {
    const { firestore } = initializeFirebase();
    const notificationsRef = collection(firestore, 'users', userId, 'notifications');
    
    await addDoc(notificationsRef, {
      ...payload,
      read: false,
      createdAt: new Date().toISOString(),
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error creating notification record:", error);
    return { success: false, error: error.message };
  }
}
