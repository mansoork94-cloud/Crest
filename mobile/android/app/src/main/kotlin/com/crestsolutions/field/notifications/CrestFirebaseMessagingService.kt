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
        if (!api.savedUserId.isNullOrBlank() || api.getSavedAccounts().isNotEmpty()) {
            CoroutineScope(Dispatchers.IO).launch {
                api.registerFcmTokenForAllSavedAccounts(token)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val rawTitle = message.notification?.title ?: message.data["title"] ?: "CREST Update"
        val body = message.notification?.body ?: message.data["body"] ?: ""
        val url = message.data["url"]
        val targetUid = message.data["targetUid"]?.takeIf { it.isNotBlank() }
        val targetName = message.data["targetName"]?.takeIf { it.isNotBlank() }
        val api = CrestApiClient(applicationContext)
        val savedAccounts = api.getSavedAccounts()
        val resolvedSubText = if (savedAccounts.size > 1) {
            targetName
                ?: savedAccounts.firstOrNull { it.uid == targetUid }?.let {
                    it.displayName.ifBlank { it.email }
                }
        } else {
            null
        }
        val key = message.messageId ?: "fcm-${System.currentTimeMillis()}"

        CrestNotificationHelper.showNotification(
            context = applicationContext,
            notificationKey = key,
            title = rawTitle,
            body = body,
            url = url,
            targetUid = targetUid,
            subText = resolvedSubText
        )
        NotificationRouter.triggerSync()
    }
}
