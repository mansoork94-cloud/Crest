package com.crestsolutions.field.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.crestsolutions.field.data.CrestApiClient

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action == Intent.ACTION_BOOT_COMPLETED) {
            val api = CrestApiClient(context)
            if (!api.savedUserId.isNullOrBlank()) {
                CrestNotificationHelper.scheduleNextAlarmPoll(context, 15_000L)
                CrestNotificationHelper.scheduleBackgroundPolling(context)
            }
        }
    }
}
