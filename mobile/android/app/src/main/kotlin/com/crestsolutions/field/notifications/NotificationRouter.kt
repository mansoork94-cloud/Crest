package com.crestsolutions.field.notifications

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class NotificationDestination {
    HOME,
    ATTENDANCE,
    PROJECTS,
    TROUBLESHOOTING,
    GENERAL_TASKS,
    PPM,
    SITE_VISITS,
    INSPECTIONS,
    TOOLS,
    SITE_DETAILS,
    SCHEDULE,
    BUSINESS
}

data class NotificationTarget(
    val destination: NotificationDestination,
    val itemId: String? = null
)

object NotificationRouter {
    private val _pendingUrl = MutableStateFlow<String?>(null)
    val pendingUrl: StateFlow<String?> = _pendingUrl.asStateFlow()

    private val _pendingTargetUid = MutableStateFlow<String?>(null)
    val pendingTargetUid: StateFlow<String?> = _pendingTargetUid.asStateFlow()

    private val _syncTick = MutableStateFlow(0L)
    val syncTick: StateFlow<Long> = _syncTick.asStateFlow()

    fun triggerSync() {
        _syncTick.value = System.currentTimeMillis()
    }

    fun open(url: String?, fallbackText: String? = null, targetUid: String? = null) {
        _pendingTargetUid.value = targetUid?.takeIf { it.isNotBlank() }
        val raw = url?.trim().orEmpty()
        if (raw.isNotEmpty()) {
            _pendingUrl.value = raw
        } else if (!fallbackText.isNullOrBlank()) {
            _pendingUrl.value = "fallback://${fallbackText.trim()}"
        } else {
            _pendingUrl.value = "/dashboard"
        }
        triggerSync()
    }

    fun consume() {
        _pendingUrl.value = null
        _pendingTargetUid.value = null
    }

    fun parseTarget(rawUrl: String): NotificationTarget {
        val trimmed = rawUrl.trim()

        // Fallback keyword matching when a notification has no explicit URL
        if (trimmed.startsWith("fallback://", ignoreCase = true)) {
            val text = trimmed.removePrefix("fallback://").lowercase()
            val dest = when {
                text.contains("troubleshoot") -> NotificationDestination.TROUBLESHOOTING
                text.contains("general task") || text.contains("task ") -> NotificationDestination.GENERAL_TASKS
                text.contains("site visit") -> NotificationDestination.SITE_VISITS
                text.contains("site detail") -> NotificationDestination.SITE_DETAILS
                text.contains("inspection") -> NotificationDestination.INSPECTIONS
                text.contains("ppm") || text.contains("amc") -> NotificationDestination.PPM
                text.contains("tool") -> NotificationDestination.TOOLS
                text.contains("leave") || text.contains("staff request") || text.contains("attendance") || text.contains("check-in") || text.contains("check in") || text.contains("overtime") ->
                    NotificationDestination.ATTENDANCE
                text.contains("schedule") || text.contains("daily plan") -> NotificationDestination.SCHEDULE
                text.contains("project") -> NotificationDestination.PROJECTS
                text.contains("ticket") || text.contains("meeting") || text.contains("enquiry") || text.contains("purchase") ->
                    NotificationDestination.BUSINESS
                else -> NotificationDestination.HOME
            }
            return NotificationTarget(destination = dest, itemId = null)
        }

        val clean = trimmed.substringBefore("?").trim('/')
        val parts = clean.split('/').filter { it.isNotBlank() }
        val section = parts.firstOrNull()?.lowercase() ?: ""
        val candidateId = parts.getOrNull(1)?.takeIf {
            it.lowercase() !in setOf("new", "edit", "report", "manage-leaves", "request-leave")
        }

        val dest = when {
            section.startsWith("attendance") ||
                section.startsWith("staff-request") ||
                section.startsWith("hr-leave") ||
                section.startsWith("leave") ->
                NotificationDestination.ATTENDANCE
            section.startsWith("project") ->
                NotificationDestination.PROJECTS
            section.startsWith("troubleshoot") ->
                NotificationDestination.TROUBLESHOOTING
            section.startsWith("general-task") || section.startsWith("generaltask") || section == "tasks" ->
                NotificationDestination.GENERAL_TASKS
            section.startsWith("ppm") || section.startsWith("amc") ->
                NotificationDestination.PPM
            section.startsWith("site-visit") || section.startsWith("sitevisit") ->
                NotificationDestination.SITE_VISITS
            section.startsWith("site-detail") || section.startsWith("sitedetail") ->
                NotificationDestination.SITE_DETAILS
            section.startsWith("inspection") ->
                NotificationDestination.INSPECTIONS
            section.startsWith("general-tool") || section.startsWith("tool") ->
                NotificationDestination.TOOLS
            section.startsWith("schedule") ->
                NotificationDestination.SCHEDULE
            section.startsWith("announcement") ->
                NotificationDestination.HOME
            section.startsWith("ticket") ||
                section.startsWith("meeting") ||
                section.startsWith("appointment") ||
                section.startsWith("client") ||
                section.startsWith("enquir") ||
                section.startsWith("purchase") ||
                section.startsWith("sales") ->
                NotificationDestination.BUSINESS
            else ->
                NotificationDestination.HOME
        }

        return NotificationTarget(destination = dest, itemId = candidateId)
    }
}
