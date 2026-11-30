'use client';

interface NotificationPayload {
    title: string;
    body: string;
    url: string;
}

/**
 * "Sends" a notification by recording it in the appNotifications collection.
 */
export async function sendNotification(userId: string, payload: NotificationPayload): Promise<{ success: boolean; error?: string }> {
  console.log(`Triggering in-app notification for user ${userId}:`, payload);

  try {
    const { apiAddDoc } = await import('@/lib/api-mutations');
    await apiAddDoc('appNotifications', {
      userId,
      ...payload,
      read: false,
      createdAt: new Date().toISOString(),
    });

    return { success: true };
  } catch (error: any) {
    console.warn("Error creating notification record:", error);
    return { success: false, error: error?.message || String(error) };
  }
}
