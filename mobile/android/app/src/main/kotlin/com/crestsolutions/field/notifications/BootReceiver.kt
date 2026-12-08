package com.crestsolutions.field.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action == Intent.ACTION_BOOT_COMPLETED) {
            // Notifications are delivered purely via Firebase Cloud Messaging (FCM).
            CrestNotificationHelper.ensureChannel(context)
        }
    }
}
