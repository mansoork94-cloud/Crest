package com.crestsolutions.field

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.AssignmentTurnedIn
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SwitchAccount
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import com.crestsolutions.field.data.AdminUserRecord
import com.crestsolutions.field.notifications.NotificationDestination
import com.crestsolutions.field.notifications.NotificationRouter
import com.crestsolutions.field.ui.AdminBusinessScreen
import com.crestsolutions.field.ui.AdminOverviewScreen
import com.crestsolutions.field.ui.AdminPeopleScreen
import com.crestsolutions.field.ui.AdminUserFormDialog
import com.crestsolutions.field.ui.AttendanceScreen
import com.crestsolutions.field.ui.CompanyLogo
import com.crestsolutions.field.ui.CreateModuleEntryDialog
import com.crestsolutions.field.ui.CrestDialogFooter
import com.crestsolutions.field.ui.CrestFilterPill
import com.crestsolutions.field.ui.CrestModalDialog
import com.crestsolutions.field.ui.CrestLaunchSplash
import com.crestsolutions.field.ui.DashboardScreen
import com.crestsolutions.field.ui.FieldViewModel
import com.crestsolutions.field.ui.GeneralTasksScreen
import com.crestsolutions.field.ui.InspectionsScreen
import com.crestsolutions.field.ui.LoginScreen
import com.crestsolutions.field.ui.ManagerDashboardScreen
import com.crestsolutions.field.ui.ProfileDialog
import com.crestsolutions.field.ui.ScheduleBuilderDialog
import com.crestsolutions.field.ui.ToolsScreen
import com.crestsolutions.field.ui.PpmScreen
import com.crestsolutions.field.ui.ProjectsScreen
import com.crestsolutions.field.ui.SiteDetailsScreen
import com.crestsolutions.field.ui.SiteVisitsScreen
import com.crestsolutions.field.ui.TroubleshootingScreen
import com.crestsolutions.field.ui.UserAvatar
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import com.crestsolutions.field.ui.theme.CrestSurface

private data class FieldTab(
    val title: String,
    val icon: ImageVector
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainNavigation(viewModel: FieldViewModel = viewModel()) {
    val state by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    var showNotificationsDialog by remember { mutableStateOf(false) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    LaunchedEffect(state.user?.uid) {
        if (state.user != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) {
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }
        }
    }

    LaunchedEffect(state.statusMessage, state.errorMessage) {
        val msg = state.statusMessage ?: state.errorMessage
        if (!msg.isNullOrBlank() && state.user != null) {
            snackbarHostState.showSnackbar(msg)
            viewModel.clearMessages()
        }
    }

    val showLaunchSplash = state.isBooting
    if (showLaunchSplash) {
        CrestLaunchSplash(
            companyName = state.companyProfile.name,
            logoUrl = state.companyProfile.logoUrl,
            serverBaseUrl = state.serverUrl
        )
        return
    }

    val currentUser = state.user
    if (currentUser == null) {
        LoginScreen(
            initialServerUrl = state.serverUrl,
            companyName = state.companyProfile.name,
            companyLogoUrl = state.companyProfile.logoUrl,
            isLoading = state.isLoading,
            errorMessage = state.errorMessage,
            successMessage = state.statusMessage,
            onLogin = { email, pass, url -> viewModel.login(email, pass, url) },
            onSignUp = { fn, ln, email, phone, pass, onDone ->
                viewModel.signup(fn, ln, email, phone, pass, onDone)
            }
        )
        return
    }

    val isAdminMode = remember(currentUser.role) {
        currentUser.role.lowercase() in setOf("admin", "administrator")
    }
    val isManagerMode = remember(currentUser.role) {
        currentUser.role.lowercase() == "manager"
    }
    val tabs = remember(isAdminMode, isManagerMode) {
        when {
            isAdminMode -> listOf(
                FieldTab("Overview", Icons.Default.Dashboard),
                FieldTab("People", Icons.Default.AccessTime),
                FieldTab("Ops", Icons.Default.Folder),
                FieldTab("Field", Icons.Default.AssignmentTurnedIn),
                FieldTab("Business", Icons.Default.Checklist)
            )
            isManagerMode -> listOf(
                FieldTab("Hub", Icons.Default.Dashboard),
                FieldTab("Attend", Icons.Default.AccessTime),
                FieldTab("Projects", Icons.Default.Folder),
                FieldTab("Tasks", Icons.Default.Checklist),
                FieldTab("Field", Icons.Default.AssignmentTurnedIn)
            )
            else -> listOf(
                FieldTab("Home", Icons.Default.Dashboard),
                FieldTab("Attend", Icons.Default.AccessTime),
                FieldTab("Projects", Icons.Default.Folder),
                FieldTab("Tasks", Icons.Default.Checklist),
                FieldTab("Field", Icons.Default.AssignmentTurnedIn)
            )
        }
    }
    var selectedTab by remember { mutableIntStateOf(0) }
    var adminOpsSub by remember { mutableIntStateOf(0) } // 0 = Projects, 1 = Tasks
    var managerAttendSub by remember { mutableIntStateOf(0) } // 0 = My Punch, 1 = Team & HR
    var showProfileDialog by remember { mutableStateOf(false) }
    var showAccountSwitcherDialog by remember { mutableStateOf(false) }
    var showAddAccountDialog by remember { mutableStateOf(false) }
    var scheduleBuilderDate by remember { mutableStateOf<String?>(null) }
    var creatingModuleType by remember { mutableStateOf<String?>(null) }
    var showCreateUserDialog by remember { mutableStateOf(false) }
    var editingAdminUser by remember { mutableStateOf<AdminUserRecord?>(null) }

    val canCreateModules = isAdminMode || (state.adminSummary?.canCreateModules ?: isManagerMode)
    val canManageUsers = isAdminMode || (state.adminSummary?.canManageUsers ?: isManagerMode)

    LaunchedEffect(currentUser.uid, isAdminMode, isManagerMode) {
        if (isAdminMode || isManagerMode) {
            viewModel.loadAdminData()
        }
    }
    var tasksSubTab by remember { mutableIntStateOf(0) } // 0 = Troubleshooting, 1 = General Tasks
    var fieldSubTab by remember { mutableIntStateOf(0) } // 0 = PPM, 1 = Site Visits, 2 = Inspections
    var focusedItemId by remember { mutableStateOf<String?>(null) }
    val pendingNotificationUrl by NotificationRouter.pendingUrl.collectAsState()
    val pendingNotificationTargetUid by NotificationRouter.pendingTargetUid.collectAsState()

    LaunchedEffect(pendingNotificationUrl, pendingNotificationTargetUid, currentUser.uid, isAdminMode, isManagerMode) {
        val url = pendingNotificationUrl
        if (!url.isNullOrBlank()) {
            val targetUid = pendingNotificationTargetUid
            if (!targetUid.isNullOrBlank() && targetUid != currentUser.uid) {
                val targetAccount = state.savedAccounts.firstOrNull { it.uid == targetUid }
                if (targetAccount != null) {
                    viewModel.switchAccount(targetAccount)
                    return@LaunchedEffect
                }
            }
            val target = NotificationRouter.parseTarget(url)
            if (isAdminMode) {
                // Admin Tabs: 0=Overview, 1=People, 2=Ops(0=Projects,1=TS,2=Tasks), 3=Field(0=PPM,1=Visits,2=Inspections,3=Tools), 4=Business
                when (target.destination) {
                    NotificationDestination.HOME -> selectedTab = 0
                    NotificationDestination.ATTENDANCE -> selectedTab = 1
                    NotificationDestination.PROJECTS -> {
                        selectedTab = 2
                        adminOpsSub = 0
                    }
                    NotificationDestination.TROUBLESHOOTING -> {
                        selectedTab = 2
                        adminOpsSub = 1
                    }
                    NotificationDestination.GENERAL_TASKS -> {
                        selectedTab = 2
                        adminOpsSub = 2
                    }
                    NotificationDestination.PPM -> {
                        selectedTab = 3
                        fieldSubTab = 0
                    }
                    NotificationDestination.SITE_VISITS -> {
                        selectedTab = 3
                        fieldSubTab = 1
                    }
                    NotificationDestination.INSPECTIONS -> {
                        selectedTab = 3
                        fieldSubTab = 2
                    }
                    NotificationDestination.TOOLS -> {
                        selectedTab = 3
                        fieldSubTab = 3
                    }
                    NotificationDestination.SITE_DETAILS -> {
                        selectedTab = 3
                        fieldSubTab = 4
                    }
                    NotificationDestination.SCHEDULE -> {
                        selectedTab = 0
                    }
                    NotificationDestination.BUSINESS -> {
                        selectedTab = 4
                    }
                }
            } else {
                // Manager & Staff Tabs: 0=Hub/Home, 1=Team/Attend, 2=Projects, 3=Tasks(0=TS,1=General), 4=Field(0=PPM,1=Visits,2=Inspections,3=Tools,4=SiteDetails)
                when (target.destination) {
                    NotificationDestination.HOME,
                    NotificationDestination.SCHEDULE,
                    NotificationDestination.BUSINESS -> selectedTab = 0
                    NotificationDestination.ATTENDANCE -> {
                        selectedTab = 1
                        if (isManagerMode && (url.contains("staff-request", ignoreCase = true) || url.contains("leave", ignoreCase = true))) {
                            managerAttendSub = 1
                        }
                    }
                    NotificationDestination.PROJECTS -> selectedTab = 2
                    NotificationDestination.TROUBLESHOOTING -> {
                        selectedTab = 3
                        tasksSubTab = 0
                    }
                    NotificationDestination.GENERAL_TASKS -> {
                        selectedTab = 3
                        tasksSubTab = 1
                    }
                    NotificationDestination.PPM -> {
                        selectedTab = 4
                        fieldSubTab = 0
                    }
                    NotificationDestination.SITE_VISITS -> {
                        selectedTab = 4
                        fieldSubTab = 1
                    }
                    NotificationDestination.INSPECTIONS -> {
                        selectedTab = 4
                        fieldSubTab = 2
                    }
                    NotificationDestination.TOOLS -> {
                        selectedTab = 4
                        fieldSubTab = 3
                    }
                    NotificationDestination.SITE_DETAILS -> {
                        selectedTab = 4
                        fieldSubTab = 4
                    }
                }
            }
            focusedItemId = target.itemId
            NotificationRouter.consume()
            viewModel.refreshAll()
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, currentUser.uid) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.refreshSilently()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val unreadCount = state.notifications.count { !it.read }

    Scaffold(
        containerColor = CrestSurface,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            val isDarkTopBar = isAdminMode || isManagerMode
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = when {
                        isAdminMode -> Color(0xFF0F291E)
                        isManagerMode -> Color(0xFF1E293B)
                        else -> Color.White
                    },
                    titleContentColor = if (isDarkTopBar) Color.White else CrestForest
                ),
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        CompanyLogo(
                            logoUrl = state.companyProfile.logoUrl,
                            serverBaseUrl = state.serverUrl,
                            size = 36.dp,
                            cornerRadius = 9.dp
                        )
                        Column {
                            Text(
                                text = state.companyProfile.name.ifBlank { "CREST" },
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = when {
                                    isAdminMode -> "ADMIN COMMAND • ${tabs[selectedTab].title}"
                                    isManagerMode -> "MANAGER HUB • ${tabs[selectedTab].title}"
                                    else -> tabs[selectedTab].title
                                },
                                fontSize = 11.sp,
                                color = when {
                                    isAdminMode -> Color(0xFFFBBF24)
                                    isManagerMode -> Color(0xFF5EEAD4)
                                    else -> Color.Gray
                                },
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                },
                actions = {
                    Box(
                        modifier = Modifier
                            .padding(end = 4.dp)
                            .clip(androidx.compose.foundation.shape.CircleShape)
                            .clickable {
                                showAccountSwitcherDialog = true
                            }
                    ) {
                        UserAvatar(
                            photoUrl = currentUser.photoURL,
                            displayName = currentUser.displayName,
                            serverBaseUrl = state.serverUrl,
                            size = 30.dp,
                            borderColor = if (isManagerMode) Color(0xFF14B8A6) else CrestGreen,
                            borderWidth = 1.5.dp
                        )
                    }
                    IconButton(onClick = { showNotificationsDialog = true }) {
                        BadgedBox(
                            badge = {
                                if (unreadCount > 0) {
                                    Badge(containerColor = Color(0xFFDC2626)) {
                                        Text(
                                            text = if (unreadCount > 9) "9+" else unreadCount.toString(),
                                            color = Color.White,
                                            fontSize = 10.sp
                                        )
                                    }
                                }
                            }
                        ) {
                            Icon(
                                Icons.Default.Notifications,
                                contentDescription = "Notifications",
                                tint = if (isDarkTopBar) Color.White else CrestForest
                            )
                        }
                    }
                    IconButton(onClick = {
                        viewModel.refreshAll()
                        if (isAdminMode || isManagerMode) viewModel.loadAdminData()
                    }, enabled = !state.isLoading) {
                        Icon(
                            Icons.Default.Refresh,
                            contentDescription = "Refresh",
                            tint = when {
                                isAdminMode -> Color(0xFFA7F3D0)
                                isManagerMode -> Color(0xFF5EEAD4)
                                else -> CrestForest
                            }
                        )
                    }
                    IconButton(onClick = { viewModel.logout() }) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Logout", tint = Color(0xFFDC2626))
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = Color.White) {
                tabs.forEachIndexed { index, tab ->
                    NavigationBarItem(
                        selected = selectedTab == index,
                        onClick = { selectedTab = index },
                        icon = { Icon(tab.icon, contentDescription = tab.title) },
                        label = { Text(tab.title, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = if (isManagerMode) Color(0xFF0D9488) else CrestForest,
                            selectedTextColor = if (isManagerMode) Color(0xFF0D9488) else CrestForest,
                            indicatorColor = if (isManagerMode) Color(0xFFCCFBF1) else CrestMintBg
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            if (isAdminMode) {
                when (selectedTab) {
                    0 -> AdminOverviewScreen(
                        summary = state.adminSummary,
                        requests = state.attendanceRequests,
                        projects = state.projects,
                        troubleshootingList = state.troubleshootingList,
                        generalTasks = state.generalTasks,
                        amcs = state.amcs,
                        tools = state.tools,
                        specialDay = state.dailySchedule.specialDay,
                        announcements = state.announcements,
                        staffList = state.staffUsers,
                        onPublishAnnouncement = { t, m, p, roles, userIds ->
                            viewModel.publishAnnouncement(t, m, p, roles, userIds)
                        },
                        onDeleteAnnouncement = { id -> viewModel.deleteAnnouncement(id) },
                        isBusy = state.isActionBusy,
                        onCreateSchedule = { date -> scheduleBuilderDate = date },
                        onBroadcastSchedule = { date -> viewModel.broadcastSchedulePush(date) },
                        onRemindNotCheckedIn = { uids -> viewModel.sendCheckInReminderPush(uids) },
                        onReviewRequest = { reqId, status -> viewModel.reviewAttendanceRequest(reqId, status) },
                        onJumpTab = { t -> selectedTab = t }
                    )
                    1 -> AdminPeopleScreen(
                        summary = state.adminSummary,
                        requests = state.attendanceRequests,
                        isBusy = state.isActionBusy,
                        canManageUsers = canManageUsers,
                        onCreateUser = { showCreateUserDialog = true },
                        onEditUser = { u -> editingAdminUser = u },
                        onRemindNotCheckedIn = { uids -> viewModel.sendCheckInReminderPush(uids) },
                        onReviewRequest = { reqId, status -> viewModel.reviewAttendanceRequest(reqId, status) },
                        onToggleUserStatus = { uid, nextStatus -> viewModel.toggleUserStatus(uid, nextStatus) }
                    )
                    2 -> Column(modifier = Modifier.fillMaxSize()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = adminOpsSub == 0,
                                onClick = { adminOpsSub = 0 },
                                label = { Text("Projects (${state.projects.size})", fontSize = 12.sp) },
                                modifier = Modifier.weight(1f)
                            )
                            FilterChip(
                                selected = adminOpsSub == 1,
                                onClick = { adminOpsSub = 1 },
                                label = { Text("TS (${state.troubleshootingList.size})", fontSize = 12.sp) },
                                modifier = Modifier.weight(1f)
                            )
                            FilterChip(
                                selected = adminOpsSub == 2,
                                onClick = { adminOpsSub = 2 },
                                label = { Text("Tasks (${state.generalTasks.size})", fontSize = 12.sp) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Box(modifier = Modifier.weight(1f)) {
                            when (adminOpsSub) {
                                0 -> ProjectsScreen(
                                    projects = state.projects,
                                    currentUser = currentUser,
                                    staffUsers = state.staffUsers,
                                    serverBaseUrl = state.serverUrl,
                                    isBusy = state.isActionBusy,
                                    focusedProjectId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    onLogWork = { pid, date, tin, tout, hrs, staff, tasks ->
                                        viewModel.logProjectWork(pid, date, tin, tout, hrs, staff, tasks)
                                    }
                                )
                                1 -> TroubleshootingScreen(
                                    items = state.troubleshootingList,
                                    staffUsers = state.staffUsers,
                                    isBusy = state.isActionBusy,
                                    focusedTroubleshootingId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    canRemind = isAdminMode || isManagerMode,
                                    onRemind = { id -> viewModel.remindTroubleshooting(id) },
                                    canCreate = canCreateModules,
                                    onCreateNew = { creatingModuleType = "troubleshooting" },
                                    onUpdateTroubleshooting = { id, status, timeIn, timeOut, summary, assistanceUids ->
                                        viewModel.updateTroubleshooting(id, status, timeIn, timeOut, summary, assistanceUids)
                                    }
                                )
                                else -> GeneralTasksScreen(
                                    tasks = state.generalTasks,
                                    staffUsers = state.staffUsers,
                                    isBusy = state.isActionBusy,
                                    focusedTaskId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    canRemind = isAdminMode || isManagerMode,
                                    onRemind = { id -> viewModel.remindModule("generalTasks", id) },
                                    canCreate = canCreateModules,
                                    onCreateNew = { creatingModuleType = "generalTasks" },
                                    onUpdateGeneralTask = { id, status, timeIn, timeOut, desc, assistanceUids ->
                                        viewModel.updateGeneralTask(id, status, timeIn, timeOut, desc, assistanceUids)
                                    }
                                )
                            }
                        }
                    }
                    3 -> Column(modifier = Modifier.fillMaxSize()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color.White)
                                .horizontalScroll(rememberScrollState())
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CrestFilterPill(label = "PPM (${state.amcs.size})", selected = fieldSubTab == 0, onClick = { fieldSubTab = 0 })
                            CrestFilterPill(label = "Site Visits (${state.siteVisits.size})", selected = fieldSubTab == 1, onClick = { fieldSubTab = 1 })
                            CrestFilterPill(label = "Inspections (${state.inspections.size})", selected = fieldSubTab == 2, onClick = { fieldSubTab = 2 })
                            CrestFilterPill(label = "Tools (${state.tools.size})", selected = fieldSubTab == 3, onClick = { fieldSubTab = 3 })
                            CrestFilterPill(label = "Site Details (${state.siteDetails.size})", selected = fieldSubTab == 4, onClick = { fieldSubTab = 4 })
                        }
                        Box(modifier = Modifier.weight(1f)) {
                            when (fieldSubTab) {
                                0 -> PpmScreen(
                                    amcs = state.amcs,
                                    isBusy = state.isActionBusy,
                                    focusedAmcId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    onUpdatePpmVisit = { amcId, visitId, status, notes ->
                                        viewModel.updatePpmVisit(amcId, visitId, status, notes)
                                    }
                                )
                                1 -> SiteVisitsScreen(
                                    visits = state.siteVisits,
                                    isBusy = state.isActionBusy,
                                    focusedVisitId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    canRemind = isAdminMode || isManagerMode,
                                    onRemind = { id -> viewModel.remindModule("siteVisits", id) },
                                    canCreate = canCreateModules,
                                    onCreateNew = { creatingModuleType = "siteVisits" },
                                    onUpdateStatus = { id, status -> viewModel.updateSiteVisitStatus(id, status) },
                                    onUpdateSiteVisit = { id, status, notes, mapLocation -> viewModel.updateSiteVisit(id, status, notes, mapLocation) }
                                )
                                2 -> InspectionsScreen(
                                    inspections = state.inspections,
                                    isBusy = state.isActionBusy,
                                    focusedInspectionId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    canRemind = isAdminMode || isManagerMode,
                                    onRemind = { id -> viewModel.remindModule("inspections", id) },
                                    canCreate = canCreateModules,
                                    onCreateNew = { creatingModuleType = "inspections" },
                                    onUpdateInspection = { inspId, updates ->
                                        viewModel.updateInspection(inspId, updates)
                                    }
                                )
                                3 -> ToolsScreen(
                                    tools = state.tools,
                                    projects = state.projects,
                                    staffUsers = state.staffUsers,
                                    currentUser = currentUser,
                                    isBusy = state.isActionBusy,
                                    onUpdateTool = { tool, projId, projName, staffUid, staffName, condition, note, isReturn ->
                                        viewModel.updateToolAllocation(tool, projId, projName, staffUid, staffName, condition, note, isReturn)
                                    }
                                )
                                else -> SiteDetailsScreen(
                                    siteDetails = state.siteDetails,
                                    isBusy = state.isActionBusy,
                                    focusedSiteId = focusedItemId,
                                    onFocusConsumed = { focusedItemId = null },
                                    onUpdateSiteDetail = { siteId, verificationStatus, operationalStatus, notes ->
                                        viewModel.updateSiteDetail(siteId, verificationStatus, operationalStatus, notes)
                                    },
                                    onUpdateDeviceCredentials = { siteId, subcollection, deviceId, username, password ->
                                        viewModel.updateSiteDeviceCredentials(siteId, subcollection, deviceId, username, password)
                                    },
                                    onSaveSiteDevice = { siteId, subcollection, deviceId, payload, label ->
                                        viewModel.saveSiteDevice(siteId, subcollection, deviceId, payload, label)
                                    }
                                )
                            }
                        }
                    }
                    4 -> AdminBusinessScreen(
                        summary = state.adminSummary,
                        projects = state.projects,
                        troubleshootingList = state.troubleshootingList,
                        amcs = state.amcs,
                        inspections = state.inspections,
                        tools = state.tools,
                        specialDay = state.dailySchedule.specialDay,
                        isBusy = state.isActionBusy,
                        onBroadcastSchedule = { date -> viewModel.broadcastSchedulePush(date) }
                    )
                }
            } else if (isManagerMode && selectedTab == 0) {
                ManagerDashboardScreen(
                    user = currentUser,
                    summary = state.adminSummary,
                    requests = state.attendanceRequests,
                    projects = state.projects,
                    troubleshootingList = state.troubleshootingList,
                    generalTasks = state.generalTasks,
                    amcs = state.amcs,
                    siteVisits = state.siteVisits,
                    inspections = state.inspections,
                    tools = state.tools,
                    notifications = state.notifications,
                    specialDay = state.dailySchedule.specialDay,
                    announcements = state.announcements,
                    staffList = state.staffUsers,
                    onPublishAnnouncement = { t, m, p, roles, userIds ->
                        viewModel.publishAnnouncement(t, m, p, roles, userIds)
                    },
                    onDeleteAnnouncement = { id -> viewModel.deleteAnnouncement(id) },
                    isBusy = state.isActionBusy,
                    onCreateSchedule = { date -> scheduleBuilderDate = date },
                    onBroadcastSchedule = { date -> viewModel.broadcastSchedulePush(date) },
                    onRemindNotCheckedIn = { uids -> viewModel.sendCheckInReminderPush(uids) },
                    onReviewRequest = { reqId, status -> viewModel.reviewAttendanceRequest(reqId, status) },
                    onJumpTab = { t -> selectedTab = t },
                    onJumpTasksSub = { sub ->
                        tasksSubTab = sub
                        selectedTab = 3
                    },
                    onJumpFieldSub = { sub ->
                        fieldSubTab = sub
                        selectedTab = 4
                    },
                    onOpenNotification = { notif ->
                        if (!notif.read) viewModel.markNotificationRead(notif.id)
                        NotificationRouter.open(notif.url, "${notif.title} ${notif.body}")
                    }
                )
            } else if (isManagerMode && selectedTab == 1) {
                Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White)
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CrestFilterPill(
                            label = "My Punch",
                            selected = managerAttendSub == 0,
                            onClick = { managerAttendSub = 0 }
                        )
                        CrestFilterPill(
                            label = "Team & HR",
                            selected = managerAttendSub == 1,
                            onClick = { managerAttendSub = 1 }
                        )
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        if (managerAttendSub == 0) {
                            AttendanceScreen(
                                attendances = state.attendances,
                                requests = state.attendanceRequests,
                                canApproveRequests = state.canApproveRequests,
                                currentUser = currentUser,
                                isBusy = state.isActionBusy,
                                onCheckIn = { lat, lng -> viewModel.checkIn(lat, lng) },
                                onCheckOut = { id, lat, lng -> viewModel.checkOut(id, lat, lng) },
                                onLoadRequests = { viewModel.loadAttendanceRequests() },
                                onSubmitRequest = { type, sDate, eDate, tIn, tOut, swap, reason ->
                                    viewModel.submitAttendanceRequest(type, sDate, eDate, tIn, tOut, swap, reason)
                                },
                                onReviewRequest = { reqId, status ->
                                    viewModel.reviewAttendanceRequest(reqId, status)
                                }
                            )
                        } else {
                            AdminPeopleScreen(
                                summary = state.adminSummary,
                                requests = state.attendanceRequests,
                                isBusy = state.isActionBusy,
                                canManageUsers = canManageUsers,
                                onCreateUser = { showCreateUserDialog = true },
                                onEditUser = { u -> editingAdminUser = u },
                                onRemindNotCheckedIn = { uids -> viewModel.sendCheckInReminderPush(uids) },
                                onReviewRequest = { reqId, status -> viewModel.reviewAttendanceRequest(reqId, status) },
                                onToggleUserStatus = { uid, nextStatus -> viewModel.toggleUserStatus(uid, nextStatus) }
                            )
                        }
                    }
                }
            } else when (selectedTab) {
                0 -> DashboardScreen(
                    user = currentUser,
                    serverBaseUrl = state.serverUrl,
                    points = state.points,
                    dailySchedule = state.dailySchedule,
                    leaveBalance = state.leaveBalance,
                    assetVerification = state.assetVerification,
                    onSubmitAssetVerification = { month, items ->
                        viewModel.submitAssetVerification(month, items)
                    },
                    announcements = state.announcements,
                    staffList = state.staffUsers,
                    isBusy = state.isActionBusy,
                    onPublishAnnouncement = { t, m, p, roles, userIds ->
                        viewModel.publishAnnouncement(t, m, p, roles, userIds)
                    },
                    onDeleteAnnouncement = { id -> viewModel.deleteAnnouncement(id) },
                    attendances = state.attendances,
                    projects = state.projects,
                    troubleshootingList = state.troubleshootingList,
                    amcs = state.amcs,
                    generalTasks = state.generalTasks,
                    siteVisits = state.siteVisits,
                    inspections = state.inspections,
                    onOpenAttendance = { selectedTab = 1 },
                    onOpenProject = { projId ->
                        focusedItemId = projId
                        selectedTab = 2
                    },
                    onOpenTroubleshooting = { tsId ->
                        tasksSubTab = 0
                        focusedItemId = tsId
                        selectedTab = 3
                    },
                    onOpenGeneralTask = { taskId ->
                        tasksSubTab = 1
                        focusedItemId = taskId
                        selectedTab = 3
                    },
                    onOpenAmc = { _ ->
                        fieldSubTab = 0
                        selectedTab = 4
                    },
                    onOpenSiteVisits = {
                        fieldSubTab = 1
                        selectedTab = 4
                    },
                    onOpenInspection = { inspId ->
                        fieldSubTab = 2
                        focusedItemId = inspId
                        selectedTab = 4
                    }
                )
                1 -> AttendanceScreen(
                    attendances = state.attendances,
                    requests = state.attendanceRequests,
                    canApproveRequests = state.canApproveRequests,
                    currentUser = currentUser,
                    isBusy = state.isActionBusy,
                    onCheckIn = { lat, lng -> viewModel.checkIn(lat, lng) },
                    onCheckOut = { id, lat, lng -> viewModel.checkOut(id, lat, lng) },
                    onLoadRequests = { viewModel.loadAttendanceRequests() },
                    onSubmitRequest = { type, sDate, eDate, tIn, tOut, swap, reason ->
                        viewModel.submitAttendanceRequest(type, sDate, eDate, tIn, tOut, swap, reason)
                    },
                    onReviewRequest = { reqId, status ->
                        viewModel.reviewAttendanceRequest(reqId, status)
                    }
                )
                2 -> ProjectsScreen(
                    projects = state.projects,
                    currentUser = currentUser,
                    staffUsers = state.staffUsers,
                    serverBaseUrl = state.serverUrl,
                    isBusy = state.isActionBusy,
                    focusedProjectId = if (selectedTab == 2) focusedItemId else null,
                    onFocusConsumed = { focusedItemId = null },
                    onLogWork = { pid, date, tin, tout, hrs, staff, tasks ->
                        viewModel.logProjectWork(pid, date, tin, tout, hrs, staff, tasks)
                    }
                )
                3 -> Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = tasksSubTab == 0,
                            onClick = { tasksSubTab = 0 },
                            label = { Text("Troubleshooting (${state.troubleshootingList.size})", fontSize = 12.sp) }
                        )
                        FilterChip(
                            selected = tasksSubTab == 1,
                            onClick = { tasksSubTab = 1 },
                            label = { Text("General Tasks (${state.generalTasks.size})", fontSize = 12.sp) }
                        )
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        if (tasksSubTab == 0) {
                            TroubleshootingScreen(
                                items = state.troubleshootingList,
                                staffUsers = state.staffUsers,
                                isBusy = state.isActionBusy,
                                focusedTroubleshootingId = if (selectedTab == 3 && tasksSubTab == 0) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                canRemind = isAdminMode || isManagerMode,
                                onRemind = { id -> viewModel.remindTroubleshooting(id) },
                                canCreate = canCreateModules,
                                onCreateNew = { creatingModuleType = "troubleshooting" },
                                onUpdateTroubleshooting = { id, status, timeIn, timeOut, summary, assistanceUids ->
                                    viewModel.updateTroubleshooting(id, status, timeIn, timeOut, summary, assistanceUids)
                                }
                            )
                        } else {
                            GeneralTasksScreen(
                                tasks = state.generalTasks,
                                staffUsers = state.staffUsers,
                                isBusy = state.isActionBusy,
                                focusedTaskId = if (selectedTab == 3 && tasksSubTab == 1) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                canRemind = isAdminMode || isManagerMode,
                                onRemind = { id -> viewModel.remindModule("generalTasks", id) },
                                canCreate = canCreateModules,
                                onCreateNew = { creatingModuleType = "generalTasks" },
                                onUpdateGeneralTask = { id, status, timeIn, timeOut, desc, assistanceUids ->
                                    viewModel.updateGeneralTask(id, status, timeIn, timeOut, desc, assistanceUids)
                                }
                            )
                        }
                    }
                }
                4 -> Column(modifier = Modifier.fillMaxSize()) {
                    val assignedPpmCount = state.amcs.sumOf { amc -> amc.ppmVisits.count { it.isAssignedToMe } }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White)
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        CrestFilterPill(label = "PPM ($assignedPpmCount)", selected = fieldSubTab == 0, onClick = { fieldSubTab = 0 })
                        CrestFilterPill(label = "Site Visits (${state.siteVisits.size})", selected = fieldSubTab == 1, onClick = { fieldSubTab = 1 })
                        CrestFilterPill(label = "Inspections (${state.inspections.size})", selected = fieldSubTab == 2, onClick = { fieldSubTab = 2 })
                        CrestFilterPill(label = "Tools (${state.tools.size})", selected = fieldSubTab == 3, onClick = { fieldSubTab = 3 })
                        CrestFilterPill(label = "Site Details (${state.siteDetails.size})", selected = fieldSubTab == 4, onClick = { fieldSubTab = 4 })
                    }
                    Box(modifier = Modifier.weight(1f)) {
                        when (fieldSubTab) {
                            0 -> PpmScreen(
                                amcs = state.amcs,
                                isBusy = state.isActionBusy,
                                focusedAmcId = if (selectedTab == 4 && fieldSubTab == 0) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                onUpdatePpmVisit = { amcId, visitId, status, notes ->
                                    viewModel.updatePpmVisit(amcId, visitId, status, notes)
                                }
                            )
                            1 -> SiteVisitsScreen(
                                visits = state.siteVisits,
                                isBusy = state.isActionBusy,
                                focusedVisitId = if (selectedTab == 4 && fieldSubTab == 1) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                canRemind = isAdminMode || isManagerMode,
                                onRemind = { id -> viewModel.remindModule("siteVisits", id) },
                                canCreate = canCreateModules,
                                onCreateNew = { creatingModuleType = "siteVisits" },
                                onUpdateStatus = { id, status -> viewModel.updateSiteVisitStatus(id, status) },
                                onUpdateSiteVisit = { id, status, notes, mapLocation -> viewModel.updateSiteVisit(id, status, notes, mapLocation) }
                            )
                            2 -> InspectionsScreen(
                                inspections = state.inspections,
                                isBusy = state.isActionBusy,
                                focusedInspectionId = if (selectedTab == 4 && fieldSubTab == 2) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                canRemind = isAdminMode || isManagerMode,
                                onRemind = { id -> viewModel.remindModule("inspections", id) },
                                canCreate = canCreateModules,
                                onCreateNew = { creatingModuleType = "inspections" },
                                onUpdateInspection = { id, updates ->
                                    viewModel.updateInspection(id, updates)
                                }
                            )
                            3 -> ToolsScreen(
                                tools = state.tools,
                                projects = state.projects,
                                staffUsers = state.staffUsers,
                                currentUser = currentUser,
                                isBusy = state.isActionBusy,
                                onUpdateTool = { tool, pId, pName, sUid, sName, cond, note, isRet ->
                                    viewModel.updateToolAllocation(tool, pId, pName, sUid, sName, cond, note, isRet)
                                }
                            )
                            else -> SiteDetailsScreen(
                                siteDetails = state.siteDetails,
                                isBusy = state.isActionBusy,
                                focusedSiteId = if (selectedTab == 4 && fieldSubTab == 4) focusedItemId else null,
                                onFocusConsumed = { focusedItemId = null },
                                onUpdateSiteDetail = { siteId, verificationStatus, operationalStatus, notes ->
                                    viewModel.updateSiteDetail(siteId, verificationStatus, operationalStatus, notes)
                                },
                                onUpdateDeviceCredentials = { siteId, subcollection, deviceId, username, password ->
                                    viewModel.updateSiteDeviceCredentials(siteId, subcollection, deviceId, username, password)
                                },
                                onSaveSiteDevice = { siteId, subcollection, deviceId, payload, label ->
                                    viewModel.saveSiteDevice(siteId, subcollection, deviceId, payload, label)
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAccountSwitcherDialog) {
        CrestModalDialog(
            title = "Accounts & Profile",
            subtitle = "${state.savedAccounts.size.coerceAtLeast(1)} account(s) on this device",
            icon = Icons.Default.SwitchAccount,
            onDismiss = { showAccountSwitcherDialog = false },
            scrollable = false,
            footer = {
                CrestDialogFooter(
                    cancelText = "Close",
                    onCancel = { showAccountSwitcherDialog = false },
                    confirmText = "+ Add Account",
                    confirmEnabled = !state.isActionBusy,
                    onConfirm = {
                        showAccountSwitcherDialog = false
                        showAddAccountDialog = true
                    }
                )
            }
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(
                    onClick = {
                        showAccountSwitcherDialog = false
                        showProfileDialog = true
                        viewModel.loadMyProfile()
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Icon(Icons.Default.Person, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("View / Edit My Profile", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }

                HorizontalDivider(color = Color(0xFFE5E7EB))

                Text(
                    text = "SWITCH ACCOUNT",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.Gray
                )

                LazyColumn(
                    modifier = Modifier.heightIn(max = 260.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(state.savedAccounts, key = { it.uid }) { acc ->
                        val isActive = acc.uid == currentUser.uid
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (isActive) CrestMintBg else Color(0xFFF9FAFB))
                                .border(
                                    width = 1.dp,
                                    color = if (isActive) CrestGreen else Color(0xFFE5E7EB),
                                    shape = RoundedCornerShape(12.dp)
                                )
                                .clickable(enabled = !state.isActionBusy) {
                                    if (!isActive) {
                                        viewModel.switchAccount(acc) {
                                            selectedTab = 0
                                            showAccountSwitcherDialog = false
                                        }
                                    } else {
                                        showAccountSwitcherDialog = false
                                    }
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            UserAvatar(
                                photoUrl = acc.photoURL,
                                displayName = acc.displayName.ifBlank { acc.email },
                                serverBaseUrl = acc.serverUrl,
                                size = 36.dp,
                                borderWidth = 1.5.dp
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = acc.displayName.ifBlank { acc.email },
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    color = Color(0xFF111827),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${acc.email} • ${acc.role.uppercase()}",
                                    fontSize = 11.sp,
                                    color = Color.Gray,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            if (isActive) {
                                Icon(
                                    imageVector = Icons.Default.CheckCircle,
                                    contentDescription = "Active",
                                    tint = CrestGreen,
                                    modifier = Modifier.size(20.dp)
                                )
                            } else {
                                IconButton(
                                    onClick = { viewModel.removeSavedAccount(acc.uid) },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Close,
                                        contentDescription = "Remove account",
                                        tint = Color.Gray,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddAccountDialog) {
        var addEmail by remember { mutableStateOf("") }
        var addPass by remember { mutableStateOf("") }
        var addUrl by remember { mutableStateOf(state.serverUrl) }
        var showPass by remember { mutableStateOf(false) }
        var addError by remember { mutableStateOf<String?>(null) }

        CrestModalDialog(
            title = "Add Another Account",
            subtitle = "Sign in without logging out your current account",
            icon = Icons.Default.Add,
            onDismiss = { if (!state.isActionBusy) showAddAccountDialog = false },
            footer = {
                CrestDialogFooter(
                    cancelText = "Cancel",
                    onCancel = { showAddAccountDialog = false },
                    confirmText = if (state.isActionBusy) "Signing in..." else "Sign In & Switch",
                    confirmEnabled = addEmail.isNotBlank() && addPass.isNotBlank() && !state.isActionBusy,
                    onConfirm = {
                        addError = null
                        viewModel.addAnotherAccount(
                            email = addEmail.trim(),
                            password = addPass,
                            serverUrl = addUrl.trim(),
                            onSuccess = {
                                selectedTab = 0
                                showAddAccountDialog = false
                            },
                            onError = { err -> addError = err }
                        )
                    }
                )
            }
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (!addError.isNullOrBlank()) {
                    Text(
                        text = addError!!,
                        color = Color(0xFFDC2626),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                OutlinedTextField(
                    value = addEmail,
                    onValueChange = { addEmail = it },
                    label = { Text("Email Address") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
                OutlinedTextField(
                    value = addPass,
                    onValueChange = { addPass = it },
                    label = { Text("Password") },
                    singleLine = true,
                    visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { showPass = !showPass }) {
                            Icon(
                                imageVector = if (showPass) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                contentDescription = null
                            )
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
                OutlinedTextField(
                    value = addUrl,
                    onValueChange = { addUrl = it },
                    label = { Text("Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
            }
        }
    }

    if (showProfileDialog) {
        ProfileDialog(
            user = currentUser,
            profileDetails = state.userProfile,
            serverBaseUrl = state.serverUrl,
            points = state.points,
            isBusy = state.isActionBusy,
            onDismiss = { showProfileDialog = false },
            onSaveProfile = { first, last, phone, eid, dob, gender ->
                viewModel.updateMyProfile(first, last, phone, eid, dob, gender)
            },
            onChangePassword = { cur, next, onSuccess ->
                viewModel.changePassword(cur, next, onSuccess)
            },
            onUpdatePhoto = { dataUri ->
                viewModel.updateProfilePhoto(dataUri)
            },
            onLogout = { viewModel.logout() }
        )
    }

    if (showNotificationsDialog) {
        CrestModalDialog(
            title = "Notifications",
            subtitle = "$unreadCount unread",
            icon = Icons.Default.Notifications,
            onDismiss = { showNotificationsDialog = false },
            scrollable = false,
            footer = {
                CrestDialogFooter(
                    cancelText = "Close",
                    onCancel = { showNotificationsDialog = false },
                    confirmText = "Clear All",
                    confirmEnabled = state.notifications.isNotEmpty() && !state.isActionBusy,
                    confirmColor = Color(0xFFDC2626),
                    onConfirm = { viewModel.clearAllNotifications() }
                )
            }
        ) {
                if (state.notifications.isEmpty()) {
                    Text(
                        text = "No notifications yet. New assignments and updates will alert you automatically.",
                        fontSize = 13.sp,
                        color = Color.Gray
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 360.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(state.notifications.take(30), key = { it.id }) { notif ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (!notif.read) CrestMintBg else Color(0xFFF9FAFB))
                                    .clickable {
                                        if (!notif.read) viewModel.markNotificationRead(notif.id)
                                        showNotificationsDialog = false
                                        NotificationRouter.open(notif.url, "${notif.title} ${notif.body}", notif.userId)
                                    }
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = notif.title,
                                        fontWeight = if (!notif.read) FontWeight.Bold else FontWeight.SemiBold,
                                        fontSize = 13.sp,
                                        color = Color(0xFF111827),
                                        modifier = Modifier.weight(1f)
                                    )
                                    if (state.savedAccounts.size > 1 && notif.accountName.isNotBlank()) {
                                        Box(
                                            modifier = Modifier
                                                .padding(start = 6.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(if (notif.userId == currentUser.uid) Color(0xFFD1FAE5) else Color(0xFFE0E7FF))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = notif.accountName,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = if (notif.userId == currentUser.uid) Color(0xFF065F46) else Color(0xFF3730A3)
                                            )
                                        }
                                    }
                                }
                                Text(
                                    text = notif.body,
                                    fontSize = 12.sp,
                                    color = Color.DarkGray
                                )
                            }
                            HorizontalDivider(color = Color(0xFFE5E7EB))
                        }
                    }
                }
        }
    }

    scheduleBuilderDate?.let { initDate ->
        ScheduleBuilderDialog(
            initialDate = initDate,
            draft = state.scheduleDraft,
            isLoadingDraft = state.isLoadingScheduleDraft,
            isBusy = state.isActionBusy,
            staffUsers = state.staffUsers,
            projects = state.projects,
            troubleshootingList = state.troubleshootingList,
            generalTasks = state.generalTasks,
            siteVisits = state.siteVisits,
            inspections = state.inspections,
            amcs = state.amcs,
            onLoadDate = { d -> viewModel.loadScheduleDraft(d) },
            onSave = { draft, notify ->
                viewModel.saveScheduleDraft(draft, notify) {
                    scheduleBuilderDate = null
                }
            },
            onDismiss = { scheduleBuilderDate = null }
        )
    }

    creatingModuleType?.let { modType ->
        CreateModuleEntryDialog(
            moduleType = modType,
            staffUsers = state.staffUsers,
            isBusy = state.isActionBusy,
            onCreateTroubleshooting = { title, date, client, proj, concern, contact, supportType, status, notes, uids ->
                viewModel.createTroubleshooting(title, date, client, proj, concern, contact, supportType, status, notes, uids) {
                    creatingModuleType = null
                }
            },
            onCreateGeneralTask = { title, due, prio, status, desc, tin, tout, uids, assistUids ->
                viewModel.createGeneralTask(title, due, prio, status, desc, tin, tout, uids, assistUids) {
                    creatingModuleType = null
                }
            },
            onCreateSiteVisit = { title, date, time, client, status, notes, uids ->
                viewModel.createSiteVisit(title, date, time, client, status, notes, uids) {
                    creatingModuleType = null
                }
            },
            onCreateInspection = { title, site, itype, date, status, inspName, inspMob, summary, uids ->
                viewModel.createInspection(title, site, itype, date, status, inspName, inspMob, summary, uids) {
                    creatingModuleType = null
                }
            },
            onDismiss = { creatingModuleType = null }
        )
    }

    if (showCreateUserDialog || editingAdminUser != null) {
        AdminUserFormDialog(
            existing = editingAdminUser,
            branches = state.adminSummary?.branches ?: emptyList(),
            isBusy = state.isActionBusy,
            onCreate = { firstName, lastName, email, pass, role, phone, status, staffId, branch ->
                viewModel.createAdminUser(firstName, lastName, email, pass, role, phone, status, staffId, branch) {
                    showCreateUserDialog = false
                }
            },
            onUpdate = { uid, firstName, lastName, role, phone, status, newPass, staffId, branch ->
                viewModel.updateAdminUser(uid, firstName, lastName, role, phone, status, newPass, staffId, branch) {
                    editingAdminUser = null
                }
            },
            onDismiss = {
                showCreateUserDialog = false
                editingAdminUser = null
            }
        )
    }
}
