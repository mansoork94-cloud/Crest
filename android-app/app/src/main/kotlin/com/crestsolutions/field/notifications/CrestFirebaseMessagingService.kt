package com.crestsolutions.field.notifications

import com.crestsolutions.field.data.CrestApiClient
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class CrestFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val api = CrestApiClient(applicationContext)
        if (!api.savedUserId.isNullOrBlank()) {
            CoroutineScope(Dispatchers.IO).launch {
                api.registerFcmToken(token)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: "CREST Update"
        val body = message.notification?.body ?: message.data["body"] ?: ""
        val url = message.data["url"]
        val key = message.messageId ?: "fcm-${System.currentTimeMillis()}"

        CrestNotificationHelper.showNotification(
            context = applicationContext,
            notificationKey = key,
            title = title,
            body = body,
            url = url
        )
        NotificationRouter.triggerSync()
    }
}
