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
import org.json.JSONObject
import com.crestsolutions.field.data.SiteDetailItem
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.ToolItem
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.data.UserPointsSummary
import com.crestsolutions.field.data.UserProfileDetails
import com.crestsolutions.field.data.UserSession
import com.crestsolutions.field.data.SavedAccount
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
    val savedAccounts: List<SavedAccount> = emptyList(),
    val userProfile: UserProfileDetails? = null,
    val errorMessage: String? = null,
    val statusMessage: String? = null,
    val attendances: List<AttendanceRecord> = emptyList(),
    val attendanceRequests: List<AttendanceRequestItem> = emptyList(),
    val canApproveRequests: Boolean = false,
    val adminSummary: AdminMobileSummary? = null,
    val projects: List<ProjectItem> = emptyList(),
    val siteVisits: List<SiteVisitItem> = emptyList(),
    val siteDetails: List<SiteDetailItem> = emptyList(),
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

    private val _uiState = MutableStateFlow(
        FieldUiState(
            serverUrl = api.baseUrl,
            savedAccounts = api.getSavedAccounts()
        )
    )
    val uiState: StateFlow<FieldUiState> = _uiState.asStateFlow()

    init {
        CrestNotificationHelper.ensureChannel(appContext)
        val hasSession = api.hasSavedSession()
        val cachedUser = if (hasSession) api.getCachedActiveUser() else null
        if (!hasSession) {
            _uiState.update { it.copy(isBooting = false, serverUrl = api.baseUrl) }
            viewModelScope.launch {
                api.getCompanyProfile().onSuccess { company ->
                    _uiState.update { it.copy(companyProfile = company) }
                }
            }
        } else if (cachedUser != null) {
            // Open Dashboard immediately from cached account — zero welcome splash wait
            _uiState.update {
                it.copy(
                    isBooting = false,
                    user = cachedUser,
                    serverUrl = api.baseUrl,
                    savedAccounts = api.getSavedAccounts()
                )
            }
            startNotifications(cachedUser.uid)
            refreshAll()
            viewModelScope.launch {
                val verified = api.checkSession()
                if (verified != null) {
                    _uiState.update {
                        it.copy(user = verified, savedAccounts = api.getSavedAccounts())
                    }
                }
            }
        } else {
            viewModelScope.launch {
                val existingUser = api.checkSession()
                _uiState.update {
                    it.copy(
                        isBooting = false,
                        user = existingUser,
                        savedAccounts = api.getSavedAccounts()
                    )
                }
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

        // Lightweight background sync every 45s while app is open (FCM pushes alerts immediately)
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (isActive) {
                delay(45_000)
                refreshSilentlyAwait()
            }
        }

        // Immediate sync whenever an FCM push arrives
        syncSignalJob?.cancel()
        syncSignalJob = viewModelScope.launch {
            var lastTick = NotificationRouter.syncTick.value
            NotificationRouter.syncTick.collect { tick ->
                if (tick != lastTick && tick > 0L) {
                    lastTick = tick
                    refreshSilentlyAwait()
                }
            }
        }
    }

    @Volatile
    private var isSilentSyncRunning = false

    fun refreshSilently() {
        viewModelScope.launch {
            refreshSilentlyAwait()
        }
    }

    private suspend fun refreshSilentlyAwait() {
        val currentUser = _uiState.value.user ?: return
        if (isSilentSyncRunning) return
        isSilentSyncRunning = true
        try {
            val accounts = api.getSavedAccounts()
            val isPriv = currentUser.role.lowercase() in setOf("admin", "administrator", "manager", "office-staff")
            coroutineScope {
                val dailyDef = async { api.getMyDailySchedule() }
                val notifDef = async { api.getNotificationsForAccounts(accounts, currentUser) }
                val attDef = async { api.getAttendances(currentUser.uid) }
                val reqDef = async { api.getAttendanceRequests() }
                val adminDef = if (isPriv) async { api.getAdminMobileSummary() } else null

                val dailyRes = dailyDef.await()
                val notifRes = notifDef.await()
                val attRes = attDef.await()
                val reqRes = reqDef.await()
                val adminRes = adminDef?.await()

                _uiState.update { state ->
                    state.copy(
                        dailySchedule = dailyRes.getOrElse { state.dailySchedule },
                        notifications = notifRes.getOrElse { state.notifications },
                        attendances = attRes.getOrElse { state.attendances },
                        attendanceRequests = reqRes.getOrNull()?.first ?: state.attendanceRequests,
                        canApproveRequests = reqRes.getOrNull()?.second ?: state.canApproveRequests,
                        adminSummary = adminRes?.getOrElse { state.adminSummary } ?: state.adminSummary
                    )
                }
            }
        } finally {
            isSilentSyncRunning = false
        }
    }

    private fun registerDeviceFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    viewModelScope.launch {
                        api.registerFcmTokenForAllSavedAccounts(token)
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
            api.clearNotificationsForAccounts(api.getSavedAccounts())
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
            val targetNotif = _uiState.value.notifications.firstOrNull { it.id == notificationId }
            val targetAcc = targetNotif?.let { n ->
                api.getSavedAccounts().firstOrNull { it.uid == n.userId && it.uid != _uiState.value.user?.uid }
            }
            api.markNotificationRead(notificationId, targetAcc).onSuccess {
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
                    _uiState.update {
                        FieldUiState(
                            isBooting = false,
                            isLoading = false,
                            serverUrl = api.baseUrl,
                            companyProfile = it.companyProfile,
                            user = user,
                            savedAccounts = api.getSavedAccounts()
                        )
                    }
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

    fun switchAccount(account: SavedAccount, onDone: () -> Unit = {}) {
        if (_uiState.value.user?.uid == account.uid) {
            onDone()
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.switchAccount(account)
                .onSuccess { newUser ->
                    pollJob?.cancel()
                    syncSignalJob?.cancel()
                    _uiState.update {
                        FieldUiState(
                            isBooting = false,
                            isLoading = false,
                            isActionBusy = false,
                            serverUrl = api.baseUrl,
                            companyProfile = it.companyProfile,
                            user = newUser,
                            savedAccounts = api.getSavedAccounts(),
                            statusMessage = "Switched to ${newUser.displayName}"
                        )
                    }
                    startNotifications(newUser.uid)
                    refreshAll()
                    if (newUser.role.lowercase() in setOf("admin", "administrator", "manager", "office-staff")) {
                        loadAdminData()
                    }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            errorMessage = err.message ?: "Could not switch account"
                        )
                    }
                }
        }
    }

    fun addAnotherAccount(
        email: String,
        password: String,
        serverUrl: String,
        onSuccess: () -> Unit = {},
        onError: (String) -> Unit = {}
    ) {
        viewModelScope.launch {
            val prevUrl = api.baseUrl
            val prevUser = _uiState.value.user
            val prevAccount = prevUser?.let { u -> api.getSavedAccounts().firstOrNull { it.uid == u.uid } }
            api.baseUrl = serverUrl.ifBlank { prevUrl }
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.login(email, password)
                .onSuccess { newUser ->
                    pollJob?.cancel()
                    syncSignalJob?.cancel()
                    _uiState.update {
                        FieldUiState(
                            isBooting = false,
                            isLoading = false,
                            isActionBusy = false,
                            serverUrl = api.baseUrl,
                            companyProfile = it.companyProfile,
                            user = newUser,
                            savedAccounts = api.getSavedAccounts(),
                            statusMessage = "Signed in as ${newUser.displayName}"
                        )
                    }
                    startNotifications(newUser.uid)
                    refreshAll()
                    if (newUser.role.lowercase() in setOf("admin", "administrator", "manager", "office-staff")) {
                        loadAdminData()
                    }
                    onSuccess()
                }
                .onFailure { err ->
                    // Restore previous active account if adding failed
                    if (prevAccount != null) {
                        runCatching { api.switchAccount(prevAccount) }
                    } else {
                        api.baseUrl = prevUrl
                    }
                    val msg = err.message ?: "Login failed"
                    _uiState.update { it.copy(isActionBusy = false) }
                    onError(msg)
                }
        }
    }

    fun removeSavedAccount(uid: String) {
        if (_uiState.value.user?.uid == uid) {
            logout()
            return
        }
        val removedAcc = api.getSavedAccounts().firstOrNull { it.uid == uid }
        api.removeSavedAccount(uid)
        _uiState.update {
            it.copy(
                savedAccounts = api.getSavedAccounts(),
                statusMessage = "Account removed"
            )
        }
        if (removedAcc != null && removedAcc.sessionCookie.isNotBlank()) {
            runCatching {
                FirebaseMessaging.getInstance().token.addOnSuccessListener { fcmTok ->
                    if (!fcmTok.isNullOrBlank()) {
                        viewModelScope.launch {
                            api.unregisterFcmTokenForAccount(
                                fcmToken = fcmTok,
                                targetBaseUrl = removedAcc.serverUrl,
                                targetCookie = removedAcc.sessionCookie
                            )
                        }
                    }
                }
            }
        }
    }

    fun logout() {
        pollJob?.cancel()
        syncSignalJob?.cancel()
        NotificationForegroundService.stop(appContext)
        CrestNotificationHelper.cancelBackgroundPolling(appContext)
        val performLogout: (String?) -> Unit = { fcmTok ->
            viewModelScope.launch {
                api.logout(fcmTok)
                _uiState.update {
                    FieldUiState(
                        isBooting = false,
                        serverUrl = api.baseUrl,
                        companyProfile = it.companyProfile,
                        user = null,
                        savedAccounts = api.getSavedAccounts()
                    )
                }
            }
        }
        val taskRunning = runCatching {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { tok -> performLogout(tok?.takeIf { it.isNotBlank() }) }
                .addOnFailureListener { performLogout(null) }
        }.isSuccess
        if (!taskRunning) {
            performLogout(null)
        }
    }

    fun refreshAll() {
        val currentUser = _uiState.value.user ?: return
        registerDeviceFcmToken()
        val isPriv = currentUser.role.lowercase() in setOf("admin", "administrator", "manager", "office-staff")
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }

            // Stage 1: Fast Dashboard Essentials (small payloads -> renders immediately)
            coroutineScope {
                val attDef = async { api.getAttendances(currentUser.uid) }
                val scheduleDef = async { api.getMyDailySchedule() }
                val notifDef = async { api.getNotificationsForAccounts(api.getSavedAccounts(), currentUser) }
                val pointsDef = async { api.getMyPoints() }
                val leaveBalDef = async { api.getMyLeaveBalance() }
                val adminDef = if (isPriv) async { api.getAdminMobileSummary() } else null

                val attResult = attDef.await()
                val scheduleResult = scheduleDef.await()
                val notifResult = notifDef.await()
                val pointsResult = pointsDef.await()
                val leaveBalResult = leaveBalDef.await()
                val adminResult = adminDef?.await()

                val loadedNotifications = notifResult.getOrElse { _uiState.value.notifications }
                dispatchNewSystemNotifications(loadedNotifications)

                _uiState.update { state ->
                    state.copy(
                        isLoading = false,
                        attendances = attResult.getOrElse { state.attendances },
                        dailySchedule = scheduleResult.getOrElse { state.dailySchedule },
                        notifications = loadedNotifications,
                        points = pointsResult.getOrElse { state.points },
                        leaveBalance = leaveBalResult.getOrElse { state.leaveBalance },
                        adminSummary = adminResult?.getOrElse { state.adminSummary } ?: state.adminSummary
                    )
                }
            }

            // Stage 2: Core Work Modules
            val loadedProjects = coroutineScope {
                val projDef = async { api.getProjects(currentUser.uid, currentUser.role) }
                val visitDef = async { api.getSiteVisits(currentUser.uid, currentUser.role) }
                val inspDef = async { api.getInspections(currentUser.uid, currentUser.role) }
                val tsDef = async { api.getTroubleshooting(currentUser.uid, currentUser.role) }
                val amcDef = async { api.getAmcs(currentUser.uid, currentUser.role) }
                val gtDef = async { api.getGeneralTasks(currentUser.uid, currentUser.role) }

                val projResult = projDef.await()
                val visitResult = visitDef.await()
                val inspResult = inspDef.await()
                val tsResult = tsDef.await()
                val amcResult = amcDef.await()
                val gtResult = gtDef.await()

                val projectsList = projResult.getOrElse { _uiState.value.projects }
                _uiState.update { state ->
                    state.copy(
                        projects = projectsList,
                        siteVisits = visitResult.getOrElse { state.siteVisits },
                        inspections = inspResult.getOrElse { state.inspections },
                        troubleshootingList = tsResult.getOrElse { state.troubleshootingList },
                        amcs = amcResult.getOrElse { state.amcs },
                        generalTasks = gtResult.getOrElse { state.generalTasks }
                    )
                }
                projectsList
            }

            // Stage 3: Heavy / Catalog Data in background
            coroutineScope {
                val siteDetailsDef = async { api.getSiteDetails() }
                val toolsDef = async { api.getTools(currentUser.uid, currentUser.role, loadedProjects.map { it.id }.toSet()) }
                val staffDef = async { api.getStaffUsers() }
                val companyDef = async { api.getCompanyProfile() }
                val assetVerifDef = async { api.getMyAssetVerification() }
                val announcementsDef = async { api.getAnnouncements() }

                val siteDetailsResult = siteDetailsDef.await()
                val toolsResult = toolsDef.await()
                val staffResult = staffDef.await()
                val companyResult = companyDef.await()
                val assetVerifResult = assetVerifDef.await()
                val announcementsResult = announcementsDef.await()

                _uiState.update { state ->
                    state.copy(
                        siteDetails = siteDetailsResult.getOrElse { state.siteDetails },
                        tools = toolsResult.getOrElse { state.tools },
                        staffUsers = staffResult.getOrElse { state.staffUsers },
                        companyProfile = companyResult.getOrElse { state.companyProfile },
                        assetVerification = assetVerifResult.getOrElse { state.assetVerification },
                        announcements = announcementsResult.getOrElse { state.announcements }
                    )
                }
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
        targetRoles: List<String>,
        targetUserIds: List<String> = emptyList()
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.publishAnnouncement(title, message, priority, targetRoles, targetUserIds)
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

    fun updateSiteVisit(visitId: String, status: String, notes: String, mapLocation: String) {
        val currentUser = _uiState.value.user ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateSiteVisit(
                visitId = visitId,
                status = status,
                notes = notes,
                mapLocation = mapLocation
            ).onSuccess {
                val visits = api.getSiteVisits(currentUser.uid, currentUser.role).getOrElse { _uiState.value.siteVisits }
                _uiState.update {
                    it.copy(
                        isActionBusy = false,
                        siteVisits = visits,
                        statusMessage = "Site visit updated"
                    )
                }
            }.onFailure { err ->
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

    fun updateSiteDetail(siteId: String, verificationStatus: String, operationalStatus: String, notes: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateSiteDetail(siteId, verificationStatus, operationalStatus, notes)
                .onSuccess {
                    val siteDetails = api.getSiteDetails().getOrElse { _uiState.value.siteDetails }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            siteDetails = siteDetails,
                            statusMessage = "Site details updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateSiteDeviceCredentials(
        siteId: String,
        subcollection: String,
        deviceId: String,
        username: String,
        password: String
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateSiteDeviceCredentials(siteId, subcollection, deviceId, username, password)
                .onSuccess {
                    val siteDetails = api.getSiteDetails().getOrElse { _uiState.value.siteDetails }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            siteDetails = siteDetails,
                            statusMessage = "Credentials updated"
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun saveSiteDevice(
        siteId: String,
        subcollection: String,
        deviceId: String?,
        payload: JSONObject,
        successLabel: String
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.saveSiteDevice(siteId, subcollection, deviceId, payload)
                .onSuccess {
                    val siteDetails = api.getSiteDetails().getOrElse { _uiState.value.siteDetails }
                    _uiState.update {
                        it.copy(
                            isActionBusy = false,
                            siteDetails = siteDetails,
                            statusMessage = successLabel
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
        firstName: String,
        lastName: String,
        email: String,
        password: String,
        role: String,
        phoneNumber: String,
        status: String,
        staffId: String = "",
        branch: String = "",
        onDone: () -> Unit = {}
    ) {
        val fullName = listOf(firstName.trim(), lastName.trim()).filter { it.isNotEmpty() }.joinToString(" ")
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.createAdminUser(firstName, lastName, email, password, role, phoneNumber, status, staffId, branch)
                .onSuccess {
                    loadAdminData()
                    refreshSilently()
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = "User created: $fullName") }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isActionBusy = false, errorMessage = err.message) }
                }
        }
    }

    fun updateAdminUser(
        uid: String,
        firstName: String,
        lastName: String,
        role: String,
        phoneNumber: String,
        status: String,
        newPassword: String?,
        staffId: String = "",
        branch: String = "",
        onDone: () -> Unit = {}
    ) {
        val fullName = listOf(firstName.trim(), lastName.trim()).filter { it.isNotEmpty() }.joinToString(" ")
        viewModelScope.launch {
            _uiState.update { it.copy(isActionBusy = true, errorMessage = null) }
            api.updateAdminUser(uid, firstName, lastName, role, phoneNumber, status, newPassword, staffId, branch)
                .onSuccess {
                    loadAdminData()
                    refreshSilently()
                    _uiState.update { it.copy(isActionBusy = false, statusMessage = "User updated: $fullName") }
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
