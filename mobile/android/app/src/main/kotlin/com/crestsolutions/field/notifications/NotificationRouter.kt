package com.crestsolutions.field.notifications

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class NotificationTarget(
    val tabIndex: Int,
    val itemId: String? = null,
    val subTabIndex: Int = 0
)

object NotificationRouter {
    private val _pendingUrl = MutableStateFlow<String?>(null)
    val pendingUrl: StateFlow<String?> = _pendingUrl.asStateFlow()

    private val _syncTick = MutableStateFlow(0L)
    val syncTick: StateFlow<Long> = _syncTick.asStateFlow()

    fun triggerSync() {
        _syncTick.value = System.currentTimeMillis()
    }

    fun open(url: String?) {
        if (!url.isNullOrBlank()) {
            _pendingUrl.value = url.trim()
        }
    }

    fun consume() {
        _pendingUrl.value = null
    }

    fun parseTarget(rawUrl: String): NotificationTarget {
        val clean = rawUrl.trim().substringBefore("?").trim('/')
        val parts = clean.split('/').filter { it.isNotBlank() }
        val section = parts.firstOrNull()?.lowercase() ?: ""
        val candidateId = parts.getOrNull(1)?.takeIf { it != "new" && it != "edit" && it != "report" }

        return when {
            section.startsWith("profile") || section.startsWith("dashboard") -> NotificationTarget(tabIndex = 0, itemId = candidateId)
            section.startsWith("attendance") -> NotificationTarget(tabIndex = 1, itemId = candidateId)
            section.startsWith("project") -> NotificationTarget(tabIndex = 2, itemId = candidateId)
            section.startsWith("troubleshoot") -> NotificationTarget(tabIndex = 3, itemId = candidateId, subTabIndex = 0)
            section.startsWith("general-task") || section.startsWith("generaltask") ->
                NotificationTarget(tabIndex = 3, itemId = candidateId, subTabIndex = 1)
            section.startsWith("ppm") || section.startsWith("amc") ->
                NotificationTarget(tabIndex = 4, itemId = candidateId, subTabIndex = 0)
            section.startsWith("site-visit") || section.startsWith("sitevisit") -> NotificationTarget(tabIndex = 4, itemId = candidateId, subTabIndex = 1)
            section.startsWith("inspection") -> NotificationTarget(tabIndex = 4, itemId = candidateId, subTabIndex = 2)
            else -> NotificationTarget(tabIndex = 0, itemId = candidateId)
        }
    }
}
