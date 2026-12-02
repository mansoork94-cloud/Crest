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
        // Disabled: FCM is the single source of OS push notifications (prevents duplicate alerts)
        return Result.success()
    }
}
