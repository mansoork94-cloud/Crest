
'use client';

/**
 * Utility functions for browser notification permissions.
 * FCM and Push logic removed.
 */

/**
 * Checks if the browser has notification permissions.
 */
export async function isSubscribed() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return false;
    }
    return Notification.permission === 'granted';
}
