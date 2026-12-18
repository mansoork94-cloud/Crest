package com.crestsolutions.field.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.AssignmentTurnedIn
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.AnnouncementItem
import com.crestsolutions.field.data.AssignedAssetVerificationItem
import com.crestsolutions.field.data.AttendanceRecord
import com.crestsolutions.field.data.DailyScheduleSummary
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.MonthlyAssetVerificationSummary
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.SiteVisitItem
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.data.UserPointsSummary
import com.crestsolutions.field.data.LeaveBalanceSummary
import com.crestsolutions.field.data.UserSession
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.delay

@Composable
fun DashboardScreen(
    user: UserSession,
    serverBaseUrl: String,
    points: UserPointsSummary,
    dailySchedule: DailyScheduleSummary,
    leaveBalance: LeaveBalanceSummary = LeaveBalanceSummary(),
    assetVerification: MonthlyAssetVerificationSummary = MonthlyAssetVerificationSummary(),
    onSubmitAssetVerification: (String, List<AssignedAssetVerificationItem>) -> Unit = { _, _ -> },
    announcements: List<AnnouncementItem> = emptyList(),
    staffList: List<com.crestsolutions.field.data.StaffUser> = emptyList(),
    isBusy: Boolean = false,
    onPublishAnnouncement: (String, String, String, List<String>, List<String>) -> Unit = { _, _, _, _, _ -> },
    onDeleteAnnouncement: (String) -> Unit = {},
    attendances: List<AttendanceRecord>,
    projects: List<ProjectItem>,
    troubleshootingList: List<TroubleshootingItem>,
    amcs: List<AmcItem>,
    generalTasks: List<GeneralTaskItem>,
    siteVisits: List<SiteVisitItem>,
    inspections: List<InspectionItemData>,
    onOpenAttendance: () -> Unit,
    onOpenProject: (projectId: String?) -> Unit,
    onOpenTroubleshooting: (troubleshootingId: String?) -> Unit,
    onOpenGeneralTask: (taskId: String?) -> Unit,
    onOpenAmc: (amcId: String?) -> Unit,
    onOpenSiteVisits: () -> Unit,
    onOpenInspection: (inspectionId: String?) -> Unit
) {
    val today = remember { LocalDate.now().toString() }
    val activeOpenAttendance = remember(attendances) {
        attendances
            .filter { it.checkOutTime.isNullOrBlank() }
            .maxByOrNull { it.checkInTime }
    }
    val todayAttendance = remember(attendances, today, activeOpenAttendance) {
        activeOpenAttendance ?: attendances
            .filter { it.date == today }
            .maxByOrNull { it.checkInTime }
    }
    val isCheckedIn = activeOpenAttendance != null
    val isCheckedOutToday = !isCheckedIn && todayAttendance != null && !todayAttendance.checkOutTime.isNullOrBlank()

    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(isCheckedIn, todayAttendance?.checkInTime) {
        if (isCheckedIn) {
            nowMillis = System.currentTimeMillis()
            while (true) {
                delay(1000L)
                nowMillis = System.currentTimeMillis()
            }
        }
    }

    val checkInEpochMs = remember(todayAttendance?.checkInTime) {
        parseIsoEpochMillis(todayAttendance?.checkInTime)
    }
    val checkOutEpochMs = remember(todayAttendance?.checkOutTime) {
        parseIsoEpochMillis(todayAttendance?.checkOutTime)
    }
    val elapsedSeconds = when {
        isCheckedIn && checkInEpochMs != null -> ((nowMillis - checkInEpochMs) / 1000L).coerceAtLeast(0L)
        isCheckedOutToday && checkInEpochMs != null && checkOutEpochMs != null ->
            ((checkOutEpochMs - checkInEpochMs) / 1000L).coerceAtLeast(0L)
        else -> null
    }
    val elapsedFormatted = elapsedSeconds?.let { formatElapsedHms(it) }
    val checkInLocalTime = remember(checkInEpochMs) {
        checkInEpochMs?.let {
            Instant.ofEpochMilli(it)
                .atZone(ZoneId.systemDefault())
                .format(DateTimeFormatter.ofPattern("hh:mm a", Locale.getDefault()))
        }
    }

    val greeting = remember {
        val hour = LocalTime.now().hour
        when {
            hour < 12 -> "Good Morning"
            hour < 17 -> "Good Afternoon"
            else -> "Good Evening"
        }
    }

    val uncompletedTroubleshooting = remember(troubleshootingList) {
        troubleshootingList.filter {
            !it.status.equals("Resolved", ignoreCase = true) &&
                !it.status.equals("Cancelled", ignoreCase = true)
        }
    }
    val uncompletedProjects = remember(projects) {
        projects.filter { it.progressPercent < 100 }
    }
    val uncompletedSiteVisits = remember(siteVisits) {
        siteVisits.filter {
            !it.status.equals("completed", ignoreCase = true) &&
                !it.status.equals("cancelled", ignoreCase = true)
        }
    }
    val uncompletedInspections = remember(inspections) {
        inspections.filter {
            !it.status.equals("Completed", ignoreCase = true) &&
                !it.status.equals("Cancelled", ignoreCase = true)
        }
    }
    val openAmcPpms = remember(amcs) {
        amcs.flatMap { amc ->
            amc.ppmVisits
                .filter { it.isAssignedToMe && !it.status.equals("Completed", ignoreCase = true) }
                .map { visit -> amc to visit }
        }
    }
    val openGeneralTasks = remember(generalTasks) {
        generalTasks.filter {
            !it.status.equals("Done", ignoreCase = true) &&
                !it.status.equals("Cancelled", ignoreCase = true)
        }
    }

    val totalUncompleted = uncompletedTroubleshooting.size +
        uncompletedProjects.size +
        openGeneralTasks.size +
        openAmcPpms.size +
        uncompletedSiteVisits.size +
        uncompletedInspections.size

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(modifier = Modifier.height(4.dp)) }

        // Greeting + User Photo + Attendance Quick Pill
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                UserAvatar(
                    photoUrl = user.photoURL,
                    displayName = user.displayName,
                    serverBaseUrl = serverBaseUrl,
                    size = 52.dp,
                    borderColor = CrestGreen,
                    borderWidth = 2.dp
                )

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = greeting,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color(0xFF6B7280)
                    )
                    Text(
                        text = user.displayName,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF111827),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = user.role.replaceFirstChar { it.uppercaseChar() },
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = CrestForest,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                val (pillBg, pillFg, pillText) = when {
                    isCheckedIn -> Triple(CrestMintBg, CrestForest, elapsedFormatted ?: "Checked In")
                    isCheckedOutToday -> Triple(Color(0xFFE0F2FE), Color(0xFF0369A1), "Shift Done")
                    else -> Triple(Color(0xFFFEF3C7), Color(0xFF92400E), "Check In")
                }

                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .background(pillBg)
                        .clickable { onOpenAttendance() }
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    if (isCheckedIn) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(CrestGreen)
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Default.AccessTime,
                            contentDescription = null,
                            tint = pillFg,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                    Text(
                        text = pillText,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = if (isCheckedIn && elapsedFormatted != null) FontFamily.Monospace else FontFamily.Default,
                        color = pillFg
                    )
                }
            }
        }

        // Live Shift Elapsed Timer Card (when Checked In or Shift Completed today)
        if (isCheckedIn) {
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenAttendance() },
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF5)),
                    border = BorderStroke(1.dp, Color(0xFF6EE7B7)),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(CrestGreen)
                                )
                                Text(
                                    text = "ACTIVE SHIFT • ON DUTY",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    letterSpacing = 0.7.sp,
                                    color = CrestForest
                                )
                            }
                            Text(
                                text = elapsedFormatted ?: "00:00:00",
                                fontSize = 24.sp,
                                fontWeight = FontWeight.ExtraBold,
                                fontFamily = FontFamily.Monospace,
                                color = Color(0xFF064E3B)
                            )
                            Text(
                                text = if (checkInLocalTime != null) {
                                    "Checked in at $checkInLocalTime • Tap to Check Out"
                                } else {
                                    "Shift in progress • Tap to Check Out"
                                },
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF047857),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(CrestForest)
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Check Out",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Icon(
                                imageVector = Icons.Default.ChevronRight,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    }
                }
            }
        } else if (isCheckedOutToday && elapsedFormatted != null) {
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenAttendance() },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFFF0F9FF)),
                    border = BorderStroke(1.dp, Color(0xFFBAE6FD))
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.CheckCircle,
                                contentDescription = null,
                                tint = Color(0xFF0284C7),
                                modifier = Modifier.size(18.dp)
                            )
                            Column {
                                Text(
                                    text = "Today's Shift Completed",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0C4A6E)
                                )
                                Text(
                                    text = if (checkInLocalTime != null) "Checked in at $checkInLocalTime" else "Attendance recorded",
                                    fontSize = 11.sp,
                                    color = Color(0xFF0369A1)
                                )
                            }
                        }
                        Text(
                            text = elapsedFormatted,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold,
                            fontFamily = FontFamily.Monospace,
                            color = Color(0xFF0369A1)
                        )
                    }
                }
            }
        }

        // Special Day of the Year / Public Holiday Banner
        dailySchedule.specialDay?.let { specialDay ->
            item {
                SpecialDayBannerCard(specialDay = specialDay)
            }
        }

        // Monthly Asset Verification Card (shown whenever user holds assigned assets)
        if (assetVerification.myAssets.isNotEmpty()) {
            item {
                AssetVerificationDashboardCard(
                    summary = assetVerification,
                    isBusy = isBusy,
                    onSubmitVerification = onSubmitAssetVerification
                )
            }
        }

        // Announcements Card (All users see role-targeted announcements; Admin/Manager/Supervisor can publish)
        val canPublishAnn = user.role.trim().lowercase() in setOf("admin", "administrator", "manager", "supervisor")
        if (announcements.isNotEmpty() || canPublishAnn) {
            item {
                AnnouncementsDashboardCard(
                    announcements = announcements,
                    canPublish = canPublishAnn,
                    isBusy = isBusy,
                    staffList = staffList,
                    onPublish = onPublishAnnouncement,
                    onDelete = onDeleteAnnouncement
                )
            }
        }

        // My Performance Points Hero Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
                colors = CardDefaults.cardColors(containerColor = Color.Transparent)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.linearGradient(
                                colors = listOf(Color(0xFF193C28), CrestForest, CrestGreen)
                            )
                        )
                        .padding(18.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "MY TOTAL POINTS",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFD1FAE5),
                                    letterSpacing = 1.sp
                                )
                                Row(
                                    verticalAlignment = Alignment.Bottom,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = if (points.isEnabled) points.overallPoints.toString() else "—",
                                        fontSize = 38.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color.White,
                                        lineHeight = 40.sp
                                    )
                                    Text(
                                        text = "pts",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFFA7F3D0),
                                        modifier = Modifier.padding(bottom = 6.dp)
                                    )
                                }
                            }

                            Box(
                                modifier = Modifier
                                    .size(52.dp)
                                    .clip(CircleShape)
                                    .background(Color(0x26FFFFFF)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.EmojiEvents,
                                    contentDescription = "Points",
                                    tint = Color(0xFFFDE047),
                                    modifier = Modifier.size(30.dp)
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0x22FFFFFF))
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Star,
                                    contentDescription = null,
                                    tint = Color(0xFFFDE047),
                                    modifier = Modifier.size(16.dp)
                                )
                                Column {
                                    Text("This Month", fontSize = 10.sp, color = Color(0xFFD1FAE5))
                                    Text(
                                        text = if (points.isEnabled) "${points.monthlyPoints} pts" else "Disabled",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0x22FFFFFF))
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Build,
                                    contentDescription = null,
                                    tint = Color(0xFFA7F3D0),
                                    modifier = Modifier.size(16.dp)
                                )
                                Column {
                                    Text("Uncompleted", fontSize = 10.sp, color = Color(0xFFD1FAE5))
                                    Text(
                                        text = "$totalUncompleted items",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Leave Balance & Advance Leave Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "LEAVE BALANCE & ADVANCE LEAVE",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = CrestForest,
                            letterSpacing = 0.7.sp
                        )
                        Text(
                            text = "My Leaves →",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestGreen,
                            modifier = Modifier.clickable { onOpenAttendance() }
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(CrestMintBg)
                                .padding(10.dp)
                        ) {
                            Text("Leave Balance", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                            Text(
                                text = "${leaveBalance.leaveBalanceDays}d",
                                fontSize = 18.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CrestForest
                            )
                            Text("Earned / Lieu", fontSize = 9.sp, color = Color(0xFF047857))
                        }
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xFFFEF3C7))
                                .padding(10.dp)
                        ) {
                            Text("Advance Leave", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF92400E))
                            Text(
                                text = "${leaveBalance.advanceLeaveDays}d",
                                fontSize = 18.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFFB45309)
                            )
                            Text("Taken / Upcoming", fontSize = 9.sp, color = Color(0xFF92400E))
                        }
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xFFF3E8FF))
                                .padding(10.dp)
                        ) {
                            Text("Holiday Work", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF6B21A8))
                            Text(
                                text = "${leaveBalance.holidaysWorkedCount}d",
                                fontSize = 18.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF7E22CE)
                            )
                            Text("Leaves: ${leaveBalance.leavesTakenDays}d", fontSize = 9.sp, color = Color(0xFF6B21A8))
                        }
                    }
                }
            }
        }

        // Daily Schedule — All information consolidated into 1 clean tile
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    // Tile Header Bar
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(CrestMintBg)
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.CalendarToday,
                                contentDescription = null,
                                tint = CrestForest,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(
                                text = "SCHEDULE",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CrestForest,
                                letterSpacing = 0.8.sp
                            )
                            if (dailySchedule.items.isNotEmpty()) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(CrestGreen)
                                        .padding(horizontal = 7.dp, vertical = 1.dp)
                                ) {
                                    Text(
                                        text = "${dailySchedule.items.size}",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color.White
                                    )
                                }
                            }
                        }

                        if (dailySchedule.date.isNotBlank()) {
                            Text(
                                text = dailySchedule.date,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = CrestForest
                            )
                        }
                    }

                    // Tile Body
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (!dailySchedule.dayStatus.isNullOrBlank()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFE0F2FE))
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = dailySchedule.dayStatus,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 13.sp,
                                    color = Color(0xFF0369A1)
                                )
                                if (!dailySchedule.offDayNote.isNullOrBlank()) {
                                    Text(
                                        text = dailySchedule.offDayNote,
                                        fontSize = 12.sp,
                                        color = Color(0xFF0C4A6E)
                                    )
                                }
                            }
                        }

                        if (dailySchedule.items.isEmpty() && dailySchedule.dayStatus.isNullOrBlank()) {
                            Text(
                                text = "No daily schedule assigned for ${dailySchedule.date.ifBlank { "today" }}.",
                                fontSize = 12.sp,
                                color = Color.Gray,
                                modifier = Modifier.padding(vertical = 4.dp)
                            )
                        } else {
                            dailySchedule.items.forEachIndexed { idx, entry ->
                                if (idx > 0) {
                                    HorizontalDivider(color = Color(0xFFF1F5F9))
                                }

                                val (catBg, catFg) = when (entry.category.lowercase()) {
                                    "project" -> CrestMintBg to CrestForest
                                    "troubleshooting" -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                                    "ppm visit" -> Color(0xFFD1FAE5) to Color(0xFF065F46)
                                    "site visit" -> Color(0xFFE0F2FE) to Color(0xFF0369A1)
                                    "inspection" -> Color(0xFFF3E8FF) to Color(0xFF7E22CE)
                                    else -> Color(0xFFF3F4F6) to Color(0xFF374151)
                                }

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable {
                                            when (entry.category.lowercase()) {
                                                "project" -> onOpenProject(entry.itemId)
                                                "troubleshooting" -> onOpenTroubleshooting(entry.itemId)
                                                "general task" -> onOpenGeneralTask(entry.itemId)
                                                "ppm visit" -> onOpenAmc(entry.itemId)
                                                "site visit" -> onOpenSiteVisits()
                                                "inspection" -> onOpenInspection(entry.itemId)
                                            }
                                        }
                                        .padding(vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.weight(1f),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(8.dp))
                                                        .background(catBg)
                                                        .padding(horizontal = 7.dp, vertical = 2.dp)
                                                ) {
                                                    Text(
                                                        text = entry.category,
                                                        fontSize = 10.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = catFg
                                                    )
                                                }
                                                if (entry.isCompleted) {
                                                    Row(
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(8.dp))
                                                            .background(Color(0xFFDCFCE7))
                                                            .padding(horizontal = 6.dp, vertical = 2.dp),
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Default.CheckCircle,
                                                            contentDescription = "Resolved",
                                                            tint = Color(0xFF15803D),
                                                            modifier = Modifier.size(12.dp)
                                                        )
                                                        Text(
                                                            text = (entry.status ?: "Resolved").uppercase(),
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = Color(0xFF15803D)
                                                        )
                                                    }
                                                }
                                            }

                                            if (!entry.time.isNullOrBlank()) {
                                                Row(
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.Default.AccessTime,
                                                        contentDescription = null,
                                                        tint = CrestGreen,
                                                        modifier = Modifier.size(12.dp)
                                                    )
                                                    Text(
                                                        text = entry.time,
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = CrestForest
                                                    )
                                                }
                                            }
                                        }

                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            if (entry.isCompleted) {
                                                Icon(
                                                    imageVector = Icons.Default.CheckCircle,
                                                    contentDescription = "Completed",
                                                    tint = Color(0xFF16A34A),
                                                    modifier = Modifier.size(16.dp)
                                                )
                                            }
                                            Text(
                                                text = entry.title,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp,
                                                color = if (entry.isCompleted) Color(0xFF15803D) else Color(0xFF111827),
                                                maxLines = 2,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }

                                        if (entry.subtitle.isNotBlank()) {
                                            Text(
                                                text = entry.subtitle,
                                                fontSize = 11.sp,
                                                color = Color.Gray,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }

                                        if (entry.teammates.isNotBlank()) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Default.Group,
                                                    contentDescription = null,
                                                    tint = CrestGreen,
                                                    modifier = Modifier.size(12.dp)
                                                )
                                                Text(
                                                    text = "Team: ${entry.teammates}",
                                                    fontSize = 11.sp,
                                                    color = CrestForest,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }

                                        if (!entry.note.isNullOrBlank()) {
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(6.dp))
                                                    .background(Color(0xFFF8FAFC))
                                                    .padding(horizontal = 7.dp, vertical = 5.dp)
                                            ) {
                                                Text(
                                                    text = entry.note,
                                                    fontSize = 11.sp,
                                                    color = Color(0xFF374151)
                                                )
                                            }
                                        }
                                    }

                                    Icon(
                                        imageVector = Icons.Default.ChevronRight,
                                        contentDescription = null,
                                        tint = Color(0xFF9CA3AF),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Uncompleted Entries Summary Grid (only show categories with count > 0)
        val nonZeroSummaryTiles = listOfNotNull(
            if (uncompletedTroubleshooting.isNotEmpty()) {
                SummaryTileData(
                    title = "Troubleshooting",
                    count = uncompletedTroubleshooting.size,
                    subtitle = "Pending / Active",
                    icon = Icons.Default.Build,
                    accentBg = Color(0xFFFEF3C7),
                    accentColor = Color(0xFFB45309),
                    onClick = { onOpenTroubleshooting(null) }
                )
            } else null,
            if (openGeneralTasks.isNotEmpty()) {
                SummaryTileData(
                    title = "General Tasks",
                    count = openGeneralTasks.size,
                    subtitle = "Open Tasks",
                    icon = Icons.Default.Checklist,
                    accentBg = CrestMintBg,
                    accentColor = CrestForest,
                    onClick = { onOpenGeneralTask(null) }
                )
            } else null,
            if (uncompletedProjects.isNotEmpty()) {
                SummaryTileData(
                    title = "Active Projects",
                    count = uncompletedProjects.size,
                    subtitle = "In Progress",
                    icon = Icons.Default.Folder,
                    accentBg = CrestMintBg,
                    accentColor = CrestForest,
                    onClick = { onOpenProject(null) }
                )
            } else null,
            if (openAmcPpms.isNotEmpty()) {
                SummaryTileData(
                    title = "PPM Visits",
                    count = openAmcPpms.size,
                    subtitle = "Scheduled / Open",
                    icon = Icons.Default.VerifiedUser,
                    accentBg = Color(0xFFD1FAE5),
                    accentColor = Color(0xFF065F46),
                    onClick = { onOpenAmc(null) }
                )
            } else null,
            if (uncompletedSiteVisits.isNotEmpty()) {
                SummaryTileData(
                    title = "Site Visits",
                    count = uncompletedSiteVisits.size,
                    subtitle = "Open Visits",
                    icon = Icons.Default.LocationOn,
                    accentBg = Color(0xFFE0F2FE),
                    accentColor = Color(0xFF0369A1),
                    onClick = { onOpenSiteVisits() }
                )
            } else null,
            if (uncompletedInspections.isNotEmpty()) {
                SummaryTileData(
                    title = "Inspections",
                    count = uncompletedInspections.size,
                    subtitle = "Pending",
                    icon = Icons.Default.AssignmentTurnedIn,
                    accentBg = Color(0xFFF3E8FF),
                    accentColor = Color(0xFF7E22CE),
                    onClick = { onOpenInspection(null) }
                )
            } else null
        )

        if (nonZeroSummaryTiles.isNotEmpty()) {
            item {
                Text(
                    text = "UNCOMPLETED SUMMARY",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = CrestForest,
                    letterSpacing = 0.8.sp
                )
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    nonZeroSummaryTiles.chunked(2).forEach { rowTiles ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            rowTiles.forEach { tile ->
                                DashboardStatTile(
                                    title = tile.title,
                                    count = tile.count,
                                    subtitle = tile.subtitle,
                                    icon = tile.icon,
                                    accentBg = tile.accentBg,
                                    accentColor = tile.accentColor,
                                    modifier = Modifier.weight(1f),
                                    onClick = tile.onClick
                                )
                            }
                            if (rowTiles.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        // Uncompleted Entries Detailed Feed
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "UNCOMPLETED ENTRIES",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = CrestForest,
                    letterSpacing = 0.8.sp
                )
                Text(
                    text = "$totalUncompleted open",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF6B7280)
                )
            }
        }

        if (totalUncompleted == 0) {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = CrestGreen,
                            modifier = Modifier.size(30.dp)
                        )
                        Column {
                            Text(
                                text = "All Caught Up!",
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp,
                                color = Color(0xFF111827)
                            )
                            Text(
                                text = "You have no uncompleted entries right now.",
                                fontSize = 12.sp,
                                color = Color.Gray
                            )
                        }
                    }
                }
            }
        }

        // 1. Uncompleted Troubleshooting items
        if (uncompletedTroubleshooting.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Pending Troubleshooting (${uncompletedTroubleshooting.size})",
                    actionLabel = "View All",
                    onAction = { onOpenTroubleshooting(null) }
                )
            }
            items(uncompletedTroubleshooting.take(5), key = { "dash-ts-${it.id}" }) { ts ->
                UncompletedEntryCard(
                    icon = Icons.Default.Build,
                    iconBg = Color(0xFFFEF3C7),
                    iconTint = Color(0xFFB45309),
                    title = ts.title,
                    subtitle = listOfNotNull(
                        ts.clientName?.takeIf { it.isNotBlank() },
                        ts.sessionDate.ifBlank { ts.date }.takeIf { it.isNotBlank() }
                    ).joinToString(" • ").ifBlank { "Troubleshooting" },
                    badgeText = ts.status,
                    badgeBg = if (ts.status.equals("In Progress", true)) Color(0xFFE0F2FE) else Color(0xFFFEF3C7),
                    badgeColor = if (ts.status.equals("In Progress", true)) Color(0xFF0369A1) else Color(0xFF92400E),
                    onClick = { onOpenTroubleshooting(ts.id) }
                )
            }
        }

        // 2. Active Projects (< 100%)
        if (uncompletedProjects.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Active Projects (${uncompletedProjects.size})",
                    actionLabel = "View All",
                    onAction = { onOpenProject(null) }
                )
            }
            items(uncompletedProjects.take(4), key = { "dash-proj-${it.id}" }) { proj ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenProject(proj.id) },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(CrestMintBg),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Folder, contentDescription = null, tint = CrestForest, modifier = Modifier.size(18.dp))
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = proj.name,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp,
                                    color = Color(0xFF111827),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = proj.clientName.ifBlank { proj.category },
                                    fontSize = 11.sp,
                                    color = Color.Gray,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Text(
                                text = "${proj.progressPercent}%",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CrestForest
                            )
                        }
                        LinearProgressIndicator(
                            progress = { proj.progressPercent / 100f },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(5.dp)
                                .clip(RoundedCornerShape(3.dp)),
                            color = CrestGreen,
                            trackColor = Color(0xFFE5E7EB)
                        )
                    }
                }
            }
        }

        // 2a. Open General Tasks
        if (openGeneralTasks.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Open General Tasks (${openGeneralTasks.size})",
                    actionLabel = "View All",
                    onAction = { onOpenGeneralTask(null) }
                )
            }
            items(openGeneralTasks.take(4), key = { "dash-gt-${it.id}" }) { gt ->
                UncompletedEntryCard(
                    icon = Icons.Default.Checklist,
                    iconBg = CrestMintBg,
                    iconTint = CrestForest,
                    title = gt.title,
                    subtitle = listOfNotNull(
                        gt.clientName?.takeIf { it.isNotBlank() },
                        gt.dueDate.ifBlank { gt.taskDate }.takeIf { it.isNotBlank() }
                    ).joinToString(" • ").ifBlank { "General Task" },
                    badgeText = gt.status,
                    badgeBg = if (gt.status.equals("In Progress", true)) Color(0xFFE0F2FE) else Color(0xFFFEF3C7),
                    badgeColor = if (gt.status.equals("In Progress", true)) Color(0xFF0369A1) else Color(0xFF92400E),
                    onClick = { onOpenGeneralTask(gt.id) }
                )
            }
        }

        // 2b. Open AMC PPM Visits
        if (openAmcPpms.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Open AMC PPM Visits (${openAmcPpms.size})",
                    actionLabel = "View All",
                    onAction = { onOpenAmc(null) }
                )
            }
            items(openAmcPpms.take(4), key = { (amc, v) -> "dash-amc-${amc.id}-${v.id}" }) { (amc, visit) ->
                UncompletedEntryCard(
                    icon = Icons.Default.VerifiedUser,
                    iconBg = CrestMintBg,
                    iconTint = CrestForest,
                    title = amc.name,
                    subtitle = listOfNotNull(
                        amc.clientName.takeIf { it.isNotBlank() },
                        visit.scheduledDate.takeIf { it.isNotBlank() }
                    ).joinToString(" • ").ifBlank { "AMC PPM Visit" },
                    badgeText = visit.status,
                    badgeBg = if (visit.status.equals("Missed", true)) Color(0xFFFEE2E2) else Color(0xFFFEF3C7),
                    badgeColor = if (visit.status.equals("Missed", true)) Color(0xFFB91C1C) else Color(0xFF92400E),
                    onClick = { onOpenAmc(amc.id) }
                )
            }
        }

        // 3. Uncompleted Site Visits
        if (uncompletedSiteVisits.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Open Site Visits (${uncompletedSiteVisits.size})",
                    actionLabel = "View All",
                    onAction = { onOpenSiteVisits() }
                )
            }
            items(uncompletedSiteVisits.take(3), key = { "dash-sv-${it.id}" }) { sv ->
                UncompletedEntryCard(
                    icon = Icons.Default.LocationOn,
                    iconBg = Color(0xFFE0F2FE),
                    iconTint = Color(0xFF0369A1),
                    title = sv.title,
                    subtitle = listOfNotNull(
                        sv.clientName?.takeIf { it.isNotBlank() },
                        sv.date.takeIf { it.isNotBlank() }
                    ).joinToString(" • ").ifBlank { "Site Visit" },
                    badgeText = sv.status,
                    badgeBg = Color(0xFFE0F2FE),
                    badgeColor = Color(0xFF0369A1),
                    onClick = { onOpenSiteVisits() }
                )
            }
        }

        // 4. Uncompleted Inspections
        if (uncompletedInspections.isNotEmpty()) {
            item {
                DashboardSectionHeader(
                    label = "Pending Inspections (${uncompletedInspections.size})",
                    actionLabel = "View All",
                    onAction = { onOpenInspection(null) }
                )
            }
            items(uncompletedInspections.take(3), key = { "dash-insp-${it.id}" }) { insp ->
                UncompletedEntryCard(
                    icon = Icons.Default.AssignmentTurnedIn,
                    iconBg = Color(0xFFF3E8FF),
                    iconTint = Color(0xFF7E22CE),
                    title = insp.title,
                    subtitle = listOfNotNull(
                        insp.siteName.takeIf { it.isNotBlank() },
                        insp.date.takeIf { it.isNotBlank() }
                    ).joinToString(" • ").ifBlank { "Inspection" },
                    badgeText = insp.status,
                    badgeBg = Color(0xFFF3E8FF),
                    badgeColor = Color(0xFF7E22CE),
                    onClick = { onOpenInspection(insp.id) }
                )
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }
}

private data class SummaryTileData(
    val title: String,
    val count: Int,
    val subtitle: String,
    val icon: ImageVector,
    val accentBg: Color,
    val accentColor: Color,
    val onClick: () -> Unit
)

@Composable
private fun DashboardStatTile(
    title: String,
    count: Int,
    subtitle: String,
    icon: ImageVector,
    accentBg: Color,
    accentColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(accentBg),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(18.dp))
                }
                Text(
                    text = count.toString(),
                    fontSize = 24.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF111827)
                )
            }
            Column {
                Text(
                    text = title,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF1F2937),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    fontSize = 10.sp,
                    color = Color(0xFF6B7280)
                )
            }
        }
    }
}

@Composable
private fun DashboardSectionHeader(
    label: String,
    actionLabel: String,
    onAction: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF374151)
        )
        Text(
            text = actionLabel,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = CrestGreen,
            modifier = Modifier
                .clip(RoundedCornerShape(6.dp))
                .clickable { onAction() }
                .padding(horizontal = 6.dp, vertical = 2.dp)
        )
    }
}

@Composable
private fun UncompletedEntryCard(
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    title: String,
    subtitle: String,
    badgeText: String,
    badgeBg: Color,
    badgeColor: Color,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(iconBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(18.dp))
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    color = Color(0xFF111827),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    fontSize = 11.sp,
                    color = Color.Gray,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(14.dp))
                    .background(badgeBg)
                    .padding(horizontal = 8.dp, vertical = 3.dp)
            ) {
                Text(
                    text = badgeText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = badgeColor
                )
            }

            Icon(
                imageVector = Icons.Default.ChevronRight,
                contentDescription = null,
                tint = Color(0xFF9CA3AF),
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

private fun parseIsoEpochMillis(raw: String?): Long? {
    if (raw.isNullOrBlank()) return null
    val trimmed = raw.trim()
    return runCatching { Instant.parse(trimmed).toEpochMilli() }.getOrNull()
        ?: runCatching { OffsetDateTime.parse(trimmed).toInstant().toEpochMilli() }.getOrNull()
}

private fun formatElapsedHms(totalSeconds: Long): String {
    val safe = totalSeconds.coerceAtLeast(0L)
    val h = safe / 3600L
    val m = (safe % 3600L) / 60L
    val s = safe % 60L
    return String.format(Locale.US, "%02d:%02d:%02d", h, m, s)
}
