package com.crestsolutions.field.ui

import android.app.Application
import androidx.core.app.NotificationManagerCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.crestsolutions.field.data.AdminMobileSummary
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.AnnouncementItem
import com.crestsolutions.field.data.AppNotificationItem
import com.crestsolutions.field.data.AssignedAssetVerificationItem
import com.crestsolutions.field.data.AttendanceRecord
import com.crestsolutions.field.data.AttendanceRequestItem
import com.crestsolutions.field.data.CompanyProfileInfo
import com.crestsolutions.field.data.CrestApiClient
import com.crestsolutions.field.data.DailyScheduleSummary
import com.crestsolutions.field.data.LeaveBalanceSummary
import com.crestsolutions.field.data.MonthlyAssetVerificationSummary
import com.crestsolutions.field.data.DailyTaskLogEntry
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.SiteVisitItem
import com.crestsolutions.field.data.ScheduleDraft
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.ToolItem
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.data.UserPointsSummary
import com.crestsolutions.field.data.UserProfileDetails
import com.crestsolutions.field.data.UserSession
import com.crestsolutions.field.notifications.CrestNotificationHelper
import com.crestsolutions.field.notifications.NotificationForegroundService
import com.crestsolutions.field.notifications.NotificationRouter
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class FieldUiState(
    val isBooting: Boolean = true,
    val isLoading: Boolean = false,
    val isActionBusy: Boolean = false,
    val serverUrl: String = CrestApiClient.DEFAULT_BASE_URL,
    val companyProfile: CompanyProfileInfo = CompanyProfileInfo(),
    val user: UserSession? = null,
    val userProfile: UserProfileDetails? = null,
    val errorMessage: String? = null,
    val statusMessage: String? = null,
    val attendances: List<AttendanceRecord> = emptyList(),
    val attendanceRequests: List<AttendanceRequestItem> = emptyList(),
    val canApproveRequests: Boolean = false,
    val adminSummary: AdminMobileSummary? = null,
    val projects: List<ProjectItem> = emptyList(),
    val siteVisits: List<SiteVisitItem> = emptyList(),
    val inspections: List<InspectionItemData> = emptyList(),
    val troubleshootingList: List<TroubleshootingItem> = emptyList(),
    val amcs: List<AmcItem> = emptyList(),
    val generalTasks: List<GeneralTaskItem> = emptyList(),
    val tools: List<ToolItem> = emptyList(),
    val staffUsers: List<StaffUser> = emptyList(),
    val points: UserPointsSummary = UserPointsSummary(),
    val dailySchedule: DailyScheduleSummary = DailyScheduleSummary(),
    val leaveBalance: LeaveBalanceSummary = LeaveBalanceSummary(),
    val assetVerification: MonthlyAssetVerificationSummary = MonthlyAssetVerificationSummary(),
    val announcements: List<AnnouncementItem> = emptyList(),
    val notifications: List<AppNotificationItem> = emptyList(),
    val scheduleDraft: ScheduleDraft? = null,
    val isLoadingScheduleDraft: Boolean = false
)

class FieldViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application.applicationContext
    private val api = CrestApiClient(appContext)
    private var pollJob: Job? = null
    private var syncSignalJob: Job? = null

    private val _uiState = MutableStateFlow(FieldUiState(serverUrl = api.baseUrl))
    val uiState: StateFlow<FieldUiState> = _uiState.asStateFlow()

    init {
        CrestNotificationHelper.ensureChannel(appContext)
        // Always ensure default production server URL is used when not set
        val hasSession = api.hasSavedSession()
        if (!hasSession) {
            // Open Login screen immediately on fresh install (zero network wait)
            _uiState.update { it.copy(isBooting = false, serverUrl = api.baseUrl) }
            viewModelScope.launch {
                api.getCompanyProfile().onSuccess { company ->
                    _uiState.update { it.copy(companyProfile = company) }
                }
            }
        } else {
            viewModelScope.launch {
                launch {
                    api.getCompanyProfile().onSuccess { company ->
                        _uiState.update { it.copy(companyProfile = company) }
                    }
                }
                val existingUser = api.checkSession()
                _uiState.update { it.copy(isBooting = false, user = existingUser) }
                if (existingUser != null) {
                    startNotifications(existingUser.uid)
                    refreshAll()
                }
            }
        }
    }

    private fun startNotifications(userId: String) {
        CrestNotificationHelper.ensureChannel(appContext)
        NotificationForegroundService.stop(appContext)
        // Cancel legacy local polling notifications — FCM is the single push notification source
        CrestNotificationHelper.cancelBackgroundPolling(appContext)
        registerDeviceFcmToken()

        // Real-time background sync every 5s while app is open
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (isActive) {
                delay(5_000)
                refreshSilently()
            }
        }

        // Immediate sync whenever an FCM push arrives
        syncSignalJob?.cancel()
        syncSignalJob = viewModelScope.launch {
            var lastTick = NotificationRouter.syncTick.value
            NotificationRouter.syncTick.collect { tick ->
                if (tick != lastTick && tick > 0L) {
                    lastTick = tick
                    refreshSilently()
                }
            }
        }
    }

    fun refreshSilently() {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            runCatching {
                coroutineScope {
                    val attDeferred = async { api.getAttendances(currentUser.uid) }
                    val projDeferred = async { api.getProjects(currentUser.uid, currentUser.role) }
                    val visitDeferred = async { api.getSiteVisits(currentUser.uid, currentUser.role) }
                    val inspDeferred = async { api.getInspections(currentUser.uid, currentUser.role) }
                    val tsDeferred = async { api.getTroubleshooting(currentUser.uid, currentUser.role) }
                    val amcDeferred = async { api.getAmcs(currentUser.uid, currentUser.role) }
                    val gtDeferred = async { api.getGeneralTasks(currentUser.uid, currentUser.role) }
                    val staffDeferred = async { api.getStaffUsers() }
                    val companyDeferred = async { api.getCompanyProfile() }
                    val pointsDeferred = async { api.getMyPoints() }
                    val scheduleDeferred = async { api.getMyDailySchedule() }
                    val leaveBalDeferred = async { api.getMyLeaveBalance() }
                    val notifDeferred = async { api.getNotifications(currentUser.uid) }

                    val attResult = attDeferred.await()
                    val projResult = projDeferred.await()
                    val visitResult = visitDeferred.await()
                    val inspResult = inspDeferred.await()
                    val tsResult = tsDeferred.await()
                    val amcResult = amcDeferred.await()
                    val gtResult = gtDeferred.await()
                    val staffResult = staffDeferred.await()
                    val companyResult = companyDeferred.await()
                    val pointsResult = pointsDeferred.await()
                    val scheduleResult = scheduleDeferred.await()
                    val leaveBalResult = leaveBalDeferred.await()
                    val notifResult = notifDeferred.await()

                    _uiState.update { state ->
                        state.copy(
                            attendances = attResult.getOrElse { state.attendances },
                            projects = projResult.getOrElse { state.projects },
                            siteVisits = visitResult.getOrElse { state.siteVisits },
                            inspections = inspResult.getOrElse { state.inspections },
                            troubleshootingList = tsResult.getOrElse { state.troubleshootingList },
                            amcs = amcResult.getOrElse { state.amcs },
                            generalTasks = gtResult.getOrElse { state.generalTasks },
                            staffUsers = staffResult.getOrElse { state.staffUsers },
                            companyProfile = companyResult.getOrElse { state.companyProfile },
                            points = pointsResult.getOrElse { state.points },
                            dailySchedule = scheduleResult.getOrElse { state.dailySchedule },
                            leaveBalance = leaveBalResult.getOrElse { state.leaveBalance },
                            notifications = notifResult.getOrElse { state.notifications }
                        )
                    }
                }
            }
        }
    }

    private fun registerDeviceFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    viewModelScope.launch {
                        api.registerFcmToken(token)
                    }
                }
            }
        }
    }

    // Disabled: FCM handles all OS push notifications to avoid duplicates
    private fun dispatchNewSystemNotifications(list: List<AppNotificationItem>) {
        // No-op: in-app notification bell/badge is still updated via state.notifications
    }

    fun signup(
        firstName: String,
        lastName: String,
        email: String,
        phoneNumber: String,
        password: String,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, statusMessage = null) }
            api.signup(firstName, lastName, email, phoneNumber, password)
                .onSuccess { msg ->
                    _uiState.update { it.copy(isLoading = false, statusMessage = msg, errorMessage = null) }
                    onSuccess()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isLoading = false, errorMessage = err.message ?: "Sign up failed") }
                }
        }
    }

    fun clearAllNotifications() {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.clearNotifications()
                .onSuccess {
                    runCatching { NotificationManagerCompat.from(appContext).cancelAll() }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            notifications = emptyList(),
                            statusMessage = "Notifications cleared"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun markNotificationRead(notificationId: String) {
        viewModelScope.launch {
            api.markNotificationRead(notificationId).onSuccess {
                _uiState.update { state ->
                    state.copy(
                        notifications = state.notifications.map { n ->
                            if (n.id == notificationId) n.copy(read = true) else n
                        }
                    )
                }
            }
        }
    }

    fun updateServerUrl(url: String) {
        api.baseUrl = url
        _uiState.update { it.copy(serverUrl = api.baseUrl) }
    }

    fun clearMessages() {
        _uiState.update { it.copy(errorMessage = null, statusMessage = null) }
    }

    fun login(email: String, password: String, serverUrl: String) {
        api.baseUrl = serverUrl
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, serverUrl = api.baseUrl) }
            api.login(email, password)
                .onSuccess { user ->
                    _uiState.update { it.copy(isLoading = false, user = user) }
                    startNotifications(user.uid)
                    refreshAll()
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = err.message ?: "Unable to connect to CREST server"
                        )
                    }
                }
        }
    }

    fun logout() {
        pollJob?.cancel()
        syncSignalJob?.cancel()
        NotificationForegroundService.stop(appContext)
        CrestNotificationHelper.cancelBackgroundPolling(appContext)
        viewModelScope.launch {
            api.logout()
            _uiState.update {
                FieldUiState(
                    isBooting = false,
                    serverUrl = api.baseUrl,
                    user = null
                )
            }
        }
    }

    fun refreshAll() {
        val currentUser = _uiState.value.user ?: return
        registerDeviceFcmToken()
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val attResult = api.getAttendances(currentUser.uid)
            val projResult = api.getProjects(currentUser.uid, currentUser.role)
            val visitResult = api.getSiteVisits(currentUser.uid, currentUser.role)
            val inspResult = api.getInspections(currentUser.uid, currentUser.role)
            val tsResult = api.getTroubleshooting(currentUser.uid, currentUser.role)
            val amcResult = api.getAmcs(currentUser.uid, currentUser.role)
            val gtResult = api.getGeneralTasks(currentUser.uid, currentUser.role)
            val staffResult = api.getStaffUsers()
            val companyResult = api.getCompanyProfile()
            val pointsResult = api.getMyPoints()
            val scheduleResult = api.getMyDailySchedule()
            val leaveBalResult = api.getMyLeaveBalance()
            val assetVerifResult = api.getMyAssetVerification()
            val announcementsResult = api.getAnnouncements()
            val notifResult = api.getNotifications(currentUser.uid)
            val loadedProjects = projResult.getOrElse { _uiState.value.projects }
            val toolsResult = api.getTools(currentUser.uid, currentUser.role, loadedProjects.map { it.id }.toSet())

            val firstError = listOfNotNull(
                attResult.exceptionOrNull()?.message,
                projResult.exceptionOrNull()?.message,
                visitResult.exceptionOrNull()?.message,
                inspResult.exceptionOrNull()?.message,
                tsResult.exceptionOrNull()?.message,
                amcResult.exceptionOrNull()?.message,
                gtResult.exceptionOrNull()?.message
            ).firstOrNull()

            val loadedNotifications = notifResult.getOrElse { _uiState.value.notifications }
            dispatchNewSystemNotifications(loadedNotifications)

            _uiState.update { state ->
                state.copy(
                    isLoading = false,
                    attendances = attResult.getOrElse { state.attendances },
                    projects = projResult.getOrElse { state.projects },
                    siteVisits = visitResult.getOrElse { state.siteVisits },
                    inspections = inspResult.getOrElse { state.inspections },
                    troubleshootingList = tsResult.getOrElse { state.troubleshootingList },
                    amcs = amcResult.getOrElse { state.amcs },
                    generalTasks = gtResult.getOrElse { state.generalTasks },
                    tools = toolsResult.getOrElse { state.tools },
                    staffUsers = staffResult.getOrElse { state.staffUsers },
                    companyProfile = companyResult.getOrElse { state.companyProfile },
                    points = pointsResult.getOrElse { state.points },
                    dailySchedule = scheduleResult.getOrElse { state.dailySchedule },
                    leaveBalance = leaveBalResult.getOrElse { state.leaveBalance },
                    assetVerification = assetVerifResult.getOrElse { state.assetVerification },
                    announcements = announcementsResult.getOrElse { state.announcements },
                    notifications = loadedNotifications,
                    errorMessage = firstError
                )
            }
        }
    }

    fun submitAssetVerification(month: String, items: List<AssignedAssetVerificationItem>) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.submitAssetVerification(month, items)
                .onSuccess { count ->
                    val fresh = api.getMyAssetVerification().getOrElse { _uiState.value.assetVerification }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            assetVerification = fresh,
                            statusMessage = "Verified $count assigned asset(s)"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun publishAnnouncement(
        title: String,
        message: String,
        priority: String,
        targetRoles: List<String>
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.publishAnnouncement(title, message, priority, targetRoles)
                .onSuccess { count ->
                    val fresh = api.getAnnouncements().getOrElse { _uiState.value.announcements }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            announcements = fresh,
                            statusMessage = "Announcement sent to $count user(s)"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun deleteAnnouncement(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.deleteAnnouncement(id)
                .onSuccess {
                    _uiState.update { state ->
                        state.copy(
                            isActionBusy = false,
                            announcements = state.announcements.filterNot { it.id == id },
                            statusMessage = "Announcement deleted"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun checkIn(lat: Double?, lng: Double?) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.checkIn(currentUser.uid, lat, lng)
                .onSuccess {
                    val att = api.getAttendances(currentUser.uid).getOrElse { _uiState.value.attendances }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            attendances = att,
                            statusMessage = "Checked in successfully"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun checkOut(recordId: String, lat: Double?, lng: Double?) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.checkOut(recordId, lat, lng)
                .onSuccess {
                    val att = api.getAttendances(currentUser.uid).getOrElse { _uiState.value.attendances }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            attendances = att,
                            statusMessage = "Checked out successfully"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun logProjectWork(
        projectId: String,
        date: String,
        timeIn: String,
        timeOut: String,
        hours: Double,
        selectedStaff: List<StaffUser>,
        loggedTasks: List<DailyTaskLogEntry>
    ) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.logProjectWork(projectId, date, timeIn, timeOut, hours, selectedStaff, loggedTasks, currentUser)
                .onSuccess {
                    val projects = api.getProjects(currentUser.uid, currentUser.role).getOrElse { _uiState.value.projects }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            projects = projects,
                            statusMessage = "Daily task log saved"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateSiteVisitStatus(visitId: String, status: String) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateSiteVisitStatus(visitId, status)
                .onSuccess {
                    val visits = api.getSiteVisits(currentUser.uid, currentUser.role).getOrElse { _uiState.value.siteVisits }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            siteVisits = visits,
                            statusMessage = "Site visit marked as $status"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateInspection(inspectionId: String, updates: com.crestsolutions.field.data.InspectionUpdatePayload) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateInspection(inspectionId, updates)
                .onSuccess {
                    val inspections = api.getInspections(currentUser.uid, currentUser.role).getOrElse { _uiState.value.inspections }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            inspections = inspections,
                            statusMessage = "Inspection updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateTroubleshooting(
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        resolvedSummary: String,
        assistanceUids: List<String>
    ) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateTroubleshooting(id, status, timeIn, timeOut, resolvedSummary, assistanceUids)
                .onSuccess {
                    val updatedList = api.getTroubleshooting(currentUser.uid, currentUser.role).getOrElse { _uiState.value.troubleshootingList }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            troubleshootingList = updatedList,
                            statusMessage = "Troubleshooting updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun remindTroubleshooting(troubleshootingId: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.remindTroubleshooting(troubleshootingId)
                .onSuccess { (notified, unresolved) ->
                    val msg = if (notified > 0) {
                        "Reminder sent to $notified assigned user(s) ($unresolved unresolved)"
                    } else {
                        "No assigned users found to remind"
                    }
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = msg) }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun remindModule(module: String, itemId: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.remindModule(module, itemId)
                .onSuccess { (notified, unresolved) ->
                    val msg = if (notified > 0) {
                        "Reminder sent to $notified assigned user(s) ($unresolved pending)"
                    } else {
                        "No assigned users found to remind"
                    }
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = msg) }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updatePpmVisit(amcId: String, visitId: String, status: String, notes: String) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updatePpmVisit(amcId, visitId, status, notes, currentUser.uid)
                .onSuccess {
                    val updatedAmcs = api.getAmcs(currentUser.uid, currentUser.role).getOrElse { _uiState.value.amcs }
                    val updatedPoints = api.getMyPoints().getOrElse { _uiState.value.points }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            amcs = updatedAmcs,
                            points = updatedPoints,
                            statusMessage = "PPM visit updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateGeneralTask(
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        description: String,
        assistanceUids: List<String> = emptyList()
    ) {
        val currentUser = _uiState.value.user ?: return
        val staffByUid = _uiState.value.staffUsers.associateBy { it.uid }
        val assistanceStaff = assistanceUids.mapNotNull { uid ->
            staffByUid[uid] ?: StaffUser(uid = uid, displayName = uid, email = "", role = "project staff")
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateGeneralTask(id, status, timeIn, timeOut, description, assistanceStaff, currentUser)
                .onSuccess {
                    val updatedTasks = api.getGeneralTasks(currentUser.uid, currentUser.role).getOrElse { _uiState.value.generalTasks }
                    val updatedPoints = api.getMyPoints().getOrElse { _uiState.value.points }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            generalTasks = updatedTasks,
                            points = updatedPoints,
                            statusMessage = "General task updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun loadMyProfile() {
        viewModelScope.launch {
            api.getMyProfile()
                .onSuccess { prof ->
                    _uiState.update { it.copy(userProfile = prof) }
                }
        }
    }

    fun updateMyProfile(
        firstName: String,
        lastName: String,
        phoneNumber: String,
        emiratesId: String,
        dateOfBirth: String,
        gender: String,
        onComplete: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateMyProfile(firstName, lastName, phoneNumber, emiratesId, dateOfBirth, gender)
                .onSuccess { prof ->
                    _uiState.update { state ->
                        state.copy(
                            isActionBusy = false,
                            userProfile = prof,
                            user = state.user?.copy(
                                displayName = prof.displayName,
                                photoURL = prof.photoURL
                            ),
                            statusMessage = "Profile updated"
                        )
                    }
                    onComplete()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun changePassword(
        currentPassword: String,
        newPassword: String,
        onSuccess: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.changePassword(currentPassword, newPassword)
                .onSuccess {
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            statusMessage = "Password updated successfully"
                        )
                    }
                    onSuccess()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateProfilePhoto(photoDataUri: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateProfilePhoto(photoDataUri)
                .onSuccess { prof ->
                    _uiState.update { state ->
                        state.copy(
                            isActionBusy = false,
                            userProfile = prof,
                            user = state.user?.copy(photoURL = prof.photoURL),
                            statusMessage = "Profile photo updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateToolAllocation(
        tool: ToolItem,
        projectId: String?,
        projectName: String?,
        staffUid: String?,
        staffName: String?,
        condition: String,
        note: String,
        isReturn: Boolean
    ) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateToolAllocation(
                tool = tool,
                projectId = projectId,
                projectName = projectName,
                staffUid = staffUid,
                staffName = staffName,
                condition = condition,
                note = note,
                isReturn = isReturn,
                actorName = currentUser.displayName
            ).onSuccess {
                val updatedTools = api.getTools(
                    currentUser.uid,
                    currentUser.role,
                    _uiState.value.projects.map { it.id }.toSet()
                ).getOrElse { _uiState.value.tools }
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        tools = updatedTools,
                        statusMessage = if (isReturn) "Tool returned to store" else "Tool transferred"
                    )
                }
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun loadAttendanceRequests() {
        viewModelScope.launch {
            api.getAttendanceRequests()
                .onSuccess { (list, canApprove) ->
                    _uiState.update {
                        it.copy(attendanceRequests = list, canApproveRequests = canApprove)
                    }
                }
        }
    }

    fun submitAttendanceRequest(
        requestType: String,
        startDate: String,
        endDate: String,
        requestedTimeIn: String?,
        requestedTimeOut: String?,
        swapWithDate: String?,
        reason: String
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.submitAttendanceRequest(
                requestType = requestType,
                startDate = startDate,
                endDate = endDate,
                requestedTimeIn = requestedTimeIn,
                requestedTimeOut = requestedTimeOut,
                swapWithDate = swapWithDate,
                reason = reason
            ).onSuccess { notifiedCount ->
                loadAttendanceRequests()
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        statusMessage = "Request sent (Push sent to $notifiedCount admin/manager)"
                    )
                }
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun reviewAttendanceRequest(requestId: String, status: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.reviewAttendanceRequest(requestId, status)
                .onSuccess {
                    loadAttendanceRequests()
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            statusMessage = "Request $status & staff notified"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun loadAdminData() {
        viewModelScope.launch {
            api.getAdminMobileSummary().onSuccess { sum ->
                _uiState.update { it.copy(adminSummary = sum) }
            }
            loadAttendanceRequests()
        }
    }

    fun broadcastSchedulePush(date: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.broadcastSchedulePush(date)
                .onSuccess { count ->
                    _uiState.update {
                        it.copy(isActionBusy = false, statusMessage = "Schedule push sent to $count staff")
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun loadScheduleDraft(date: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingScheduleDraft = true, errorMessage = null) }
            api.getScheduleDraft(date)
                .onSuccess { draft ->
                    _uiState.update { it.copy(scheduleDraft = draft, isLoadingScheduleDraft = false) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingScheduleDraft = false,
                            scheduleDraft = ScheduleDraft(date = date),
                            errorMessage = err.message
                        )
                    }
                }
        }
    }

    fun saveScheduleDraft(draft: ScheduleDraft, notifyStaff: Boolean, onDone: () -> Unit = {}) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.saveScheduleDraft(
                draft = draft,
                createdByUid = currentUser.uid,
                createdByName = currentUser.displayName.ifBlank { currentUser.email },
                notifyStaff = notifyStaff
            ).onSuccess { notifiedCount ->
                loadAdminData()
                val msg = if (notifyStaff && notifiedCount != null) {
                    "Schedule saved for ${draft.date} & sent to $notifiedCount staff"
                } else {
                    "Schedule saved for ${draft.date}"
                }
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        scheduleDraft = draft.copy(isExisting = true),
                        statusMessage = msg
                    )
                }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun sendCheckInReminderPush(userIds: List<String>) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.sendCheckInReminderPush(userIds)
                .onSuccess { count ->
                    _uiState.update {
                        it.copy(isActionBusy = false, statusMessage = "Check-in reminder sent to $count staff")
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun toggleUserStatus(uid: String, nextStatus: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.toggleUserStatus(uid, nextStatus)
                .onSuccess {
                    loadAdminData()
                    _uiState.update {
                        it.copy(isActionBusy = false, statusMessage = "User marked $nextStatus")
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun createAdminUser(
        displayName: String,
        email: String,
        password: String,
        role: String,
        phoneNumber: String,
        status: String,
        onDone: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createAdminUser(displayName, email, password, role, phoneNumber, status)
                .onSuccess {
                    loadAdminData()
                    refreshSilently()
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = "User created: $displayName") }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateAdminUser(
        uid: String,
        displayName: String,
        role: String,
        phoneNumber: String,
        status: String,
        newPassword: String?,
        onDone: () -> Unit = {}
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateAdminUser(uid, displayName, role, phoneNumber, status, newPassword)
                .onSuccess {
                    loadAdminData()
                    refreshSilently()
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = "User updated: $displayName") }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun createTroubleshooting(
        title: String,
        date: String,
        clientName: String,
        projectName: String,
        concernPerson: String,
        contactNumber: String,
        supportType: String,
        status: String,
        issueNotes: String,
        assignedUids: List<String>,
        onDone: () -> Unit = {}
    ) {
        val currentUser = _uiState.value.user ?: return
        val assigned = _uiState.value.staffUsers.filter { it.uid in assignedUids }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createTroubleshooting(
                title, date, clientName, projectName, concernPerson, contactNumber,
                supportType, status, issueNotes, assigned,
                currentUser.uid, currentUser.displayName.ifBlank { currentUser.email }
            ).onSuccess {
                refreshSilently()
                _uiState.update { it.copy(isActionBusy = false, statusMessage = "Troubleshooting created") }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun createGeneralTask(
        title: String,
        dueDate: String,
        priority: String,
        status: String,
        description: String,
        timeIn: String,
        timeOut: String?,
        assignedUids: List<String>,
        assistanceUids: List<String>,
        onDone: () -> Unit = {}
    ) {
        val currentUser = _uiState.value.user ?: return
        val assigned = _uiState.value.staffUsers.filter { it.uid in assignedUids }
        val assistance = _uiState.value.staffUsers.filter { it.uid in assistanceUids }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createGeneralTask(
                title, dueDate, priority, status, description, timeIn, timeOut,
                assigned, assistance,
                currentUser.uid, currentUser.displayName.ifBlank { currentUser.email }
            ).onSuccess {
                refreshSilently()
                _uiState.update { it.copy(isActionBusy = false, statusMessage = "General task created") }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun createSiteVisit(
        title: String,
        date: String,
        time: String,
        clientName: String,
        status: String,
        notes: String,
        assignedUids: List<String>,
        onDone: () -> Unit = {}
    ) {
        val currentUser = _uiState.value.user ?: return
        val assigned = _uiState.value.staffUsers.filter { it.uid in assignedUids }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createSiteVisit(
                title, date, time, clientName, status, notes, assigned,
                currentUser.uid, currentUser.displayName.ifBlank { currentUser.email }
            ).onSuccess {
                refreshSilently()
                _uiState.update { it.copy(isActionBusy = false, statusMessage = "Site visit created") }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }

    fun createInspection(
        title: String,
        siteName: String,
        inspectionType: String,
        date: String,
        status: String,
        admccInspectorName: String,
        admccInspectorMobile: String,
        summary: String,
        inspectorUids: List<String>,
        onDone: () -> Unit = {}
    ) {
        val currentUser = _uiState.value.user ?: return
        val inspectors = _uiState.value.staffUsers.filter { it.uid in inspectorUids }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createInspection(
                title, siteName, inspectionType, date, status,
                admccInspectorName, admccInspectorMobile, summary, inspectors,
                currentUser.uid, currentUser.displayName.ifBlank { currentUser.email }
            ).onSuccess {
                refreshSilently()
                _uiState.update { it.copy(isActionBusy = false, statusMessage = "Inspection created") }
                onDone()
            }.onFailure { err ->
                _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
            }
        }
    }
}
