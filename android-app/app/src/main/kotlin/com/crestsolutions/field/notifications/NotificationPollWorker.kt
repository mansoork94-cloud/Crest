package com.crestsolutions.field.notifications

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.crestsolutions.field.data.CrestApiClient

class NotificationPollWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val api = CrestApiClient(applicationContext)
        val userId = api.savedUserId ?: return Result.success()

        val result = api.getNotifications(userId)
        val list = result.getOrNull() ?: return Result.retry()

        list.filter { !it.read }.take(5).forEach { notif ->
            if (!CrestNotificationHelper.hasShown(applicationContext, notif.id)) {
                CrestNotificationHelper.showNotification(
                    context = applicationContext,
                    notificationKey = notif.id,
                    title = notif.title,
                    body = notif.body
                )
                CrestNotificationHelper.markShown(applicationContext, notif.id)
            }
        }

        return Result.success()
    }
}
