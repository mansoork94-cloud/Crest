package com.crestsolutions.field.notifications

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.crestsolutions.field.data.CrestApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class ServiceRestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val appContext = context.applicationContext
        val api = CrestApiClient(appContext)
        val userId = api.savedUserId
        if (userId.isNullOrBlank()) {
            CrestNotificationHelper.cancelAlarmPolling(appContext)
            return
        }

        // Schedule next check immediately so it continues even if this request times out
        CrestNotificationHelper.scheduleNextAlarmPoll(appContext, 30_000L)

        // Poll notifications directly in the receiver without calling startForegroundService()
        // (avoids Android 12-15 ForegroundServiceStartNotAllowedException when app is closed)
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val list = api.getNotifications(userId).getOrNull().orEmpty()
                list.filter { !it.read }.take(5).forEach { notif ->
                    if (!CrestNotificationHelper.hasShown(appContext, notif.id)) {
                        CrestNotificationHelper.showNotification(
                            context = appContext,
                            notificationKey = notif.id,
                            title = notif.title,
                            body = notif.body
                        )
                        CrestNotificationHelper.markShown(appContext, notif.id)
                    }
                }
            } catch (_: Throwable) {
                // Ignore transient network errors; next alarm will retry
            } finally {
                pendingResult.finish()
            }
        }
    }
}
