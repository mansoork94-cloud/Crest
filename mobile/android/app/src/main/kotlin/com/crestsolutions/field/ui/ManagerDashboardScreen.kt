package com.crestsolutions.field.ui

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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.FactCheck
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AdminMobileSummary
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.AnnouncementItem
import com.crestsolutions.field.data.AppNotificationItem
import com.crestsolutions.field.data.AttendanceRequestItem
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.SiteVisitItem
import com.crestsolutions.field.data.SpecialDayInfo
import com.crestsolutions.field.data.ToolItem
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.data.UserSession
import java.time.LocalDate
import java.time.LocalTime

private val ManagerNavy = Color(0xFF1E293B)
private val ManagerTeal = Color(0xFF0D9488)
private val ManagerTealLight = Color(0xFF14B8A6)
private val ManagerTealBg = Color(0xFFCCFBF1)
private val ManagerAmber = Color(0xFFD97706)
private val ManagerRed = Color(0xFFDC2626)
private val ManagerBlue = Color(0xFF2563EB)

@Composable
fun ManagerDashboardScreen(
    user: UserSession,
    summary: AdminMobileSummary?,
    requests: List<AttendanceRequestItem>,
    projects: List<ProjectItem>,
    troubleshootingList: List<TroubleshootingItem>,
    generalTasks: List<GeneralTaskItem>,
    amcs: List<AmcItem>,
    siteVisits: List<SiteVisitItem>,
    inspections: List<InspectionItemData>,
    tools: List<ToolItem>,
    notifications: List<AppNotificationItem>,
    specialDay: SpecialDayInfo? = null,
    announcements: List<AnnouncementItem> = emptyList(),
    staffList: List<com.crestsolutions.field.data.StaffUser> = emptyList(),
    onPublishAnnouncement: (String, String, String, List<String>, List<String>) -> Unit = { _, _, _, _, _ -> },
    onDeleteAnnouncement: (String) -> Unit = {},
    isBusy: Boolean,
    onCreateSchedule: (String) -> Unit = {},
    onBroadcastSchedule: (String) -> Unit,
    onRemindNotCheckedIn: (List<String>) -> Unit,
    onReviewRequest: (String, String) -> Unit,
    onJumpTab: (Int) -> Unit,
    onJumpTasksSub: (Int) -> Unit,
    onJumpFieldSub: (Int) -> Unit,
    onOpenNotification: (AppNotificationItem) -> Unit = {}
) {
    val todayStr = summary?.date?.ifBlank { LocalDate.now().toString() } ?: LocalDate.now().toString()
    val hour = LocalTime.now().hour
    val greeting = when {
        hour < 12 -> "Good morning"
        hour < 17 -> "Good afternoon"
        else -> "Good evening"
    }
    val firstName = user.displayName.substringBefore(" ").ifBlank { "Manager" }

    val onShiftCount = summary?.liveAttendance?.count { it.checkOutTime.isNullOrBlank() } ?: 0
    val notInList = summary?.notCheckedIn ?: emptyList()
    val totalFieldTeam = (onShiftCount + notInList.size).coerceAtLeast(1)
    val readinessRatio = (onShiftCount.toFloat() / totalFieldTeam.toFloat()).coerceIn(0f, 1f)
    val readinessPct = (readinessRatio * 100).toInt()

    val pendingReqs = requests.filter { it.status.equals("Pending", ignoreCase = true) }
    val openTs = troubleshootingList.count { it.status.lowercase() !in setOf("resolved", "cancelled", "closed") }
    val openTasks = generalTasks.count { it.status.lowercase() !in setOf("done", "completed", "cancelled") }
    val pendingInspections = inspections.count { !it.status.equals("Completed", true) && !it.status.equals("Cancelled", true) }
    val activeSiteVisits = siteVisits.count { !it.status.equals("completed", true) && !it.status.equals("cancelled", true) }
    val totalPpmVisits = amcs.sumOf { it.ppmVisits.count { v -> !v.status.equals("Completed", true) } }
    val deployedTools = tools.count { it.status.equals("In Use", true) }
    val recentUpdates = notifications.take(4)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(modifier = Modifier.height(4.dp)) }

        // Special Day of the Year / Public Holiday Banner
        specialDay?.let { sd ->
            item {
                SpecialDayBannerCard(specialDay = sd)
            }
        }

        // Announcements Card (Manager can publish role-targeted broadcasts)
        item {
            AnnouncementsDashboardCard(
                announcements = announcements,
                canPublish = true,
                isBusy = isBusy,
                staffList = staffList,
                onPublish = onPublishAnnouncement,
                onDelete = onDeleteAnnouncement
            )
        }

        // Operations Hub Hero Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = ManagerNavy)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(ManagerTeal.copy(alpha = 0.25f))
                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = "OPERATIONS MANAGER HUB",
                                    color = Color(0xFF5EEAD4),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "$greeting, $firstName",
                                color = Color.White,
                                fontSize = 19.sp,
                                fontWeight = FontWeight.Black
                            )
                            Text(
                                text = "$todayStr • " + if (summary?.todayScheduleConfigured == true) "Daily Plan Active" else "Plan Pending",
                                color = Color(0xFF94A3B8),
                                fontSize = 12.sp
                            )
                        }
                        Box(
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                                .background(ManagerTeal.copy(alpha = 0.25f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Groups,
                                contentDescription = null,
                                tint = Color(0xFF5EEAD4),
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }

                    // Team Readiness Progress Bar
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White.copy(alpha = 0.08f))
                            .clickable { onJumpTab(1) }
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Team Shift Readiness",
                                color = Color(0xFFE2E8F0),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "$onShiftCount on shift • $readinessPct%",
                                color = Color(0xFF5EEAD4),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        LinearProgressIndicator(
                            progress = { readinessRatio },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(7.dp)
                                .clip(RoundedCornerShape(8.dp)),
                            color = ManagerTealLight,
                            trackColor = Color.White.copy(alpha = 0.16f)
                        )
                        Text(
                            text = if (notInList.isEmpty()) "All scheduled staff checked in" else "${notInList.size} staff not checked in yet",
                            color = Color(0xFF94A3B8),
                            fontSize = 11.sp
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { onCreateSchedule(todayStr) },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF10B981),
                                contentColor = Color(0xFF06291E)
                            )
                        ) {
                            Icon(Icons.Default.CalendarToday, null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(5.dp))
                            Text("New Schedule", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        Button(
                            onClick = { onBroadcastSchedule(todayStr) },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = ManagerTeal,
                                contentColor = Color.White
                            )
                        ) {
                            Icon(Icons.Default.NotificationsActive, null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(5.dp))
                            Text("Push Plan", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    if (notInList.isNotEmpty()) {
                        OutlinedButton(
                            onClick = { onRemindNotCheckedIn(notInList.map { it.uid }) },
                            enabled = !isBusy,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Default.Alarm, null, tint = Color.White, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.size(4.dp))
                            Text("Remind Not Checked In (${notInList.size})", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Attention Needed Grid (2x2)
        item {
            Text(
                text = "NEEDS ATTENTION",
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFF64748B)
            )
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    ManagerStatTile(
                        title = "Approvals",
                        value = "${pendingReqs.size}",
                        subtitle = "Leave & punch reqs",
                        accent = ManagerAmber,
                        icon = Icons.Default.Schedule,
                        modifier = Modifier.weight(1f),
                        onClick = { onJumpTab(1) }
                    )
                    ManagerStatTile(
                        title = "Open Issues",
                        value = "$openTs",
                        subtitle = "$openTasks general tasks",
                        accent = ManagerRed,
                        icon = Icons.Default.Warning,
                        modifier = Modifier.weight(1f),
                        onClick = { onJumpTasksSub(0) }
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    ManagerStatTile(
                        title = "Inspections",
                        value = "$pendingInspections",
                        subtitle = "${inspections.size} total records",
                        accent = ManagerTeal,
                        icon = Icons.Default.FactCheck,
                        modifier = Modifier.weight(1f),
                        onClick = { onJumpFieldSub(2) }
                    )
                    ManagerStatTile(
                        title = "Site Visits",
                        value = "$activeSiteVisits",
                        subtitle = "$totalPpmVisits PPM pending",
                        accent = ManagerBlue,
                        icon = Icons.Default.Place,
                        modifier = Modifier.weight(1f),
                        onClick = { onJumpFieldSub(1) }
                    )
                }
            }
        }

        // Quick Approval Queue
        if (pendingReqs.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "PENDING TEAM REQUESTS (${pendingReqs.size})",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = ManagerAmber
                    )
                    Text(
                        text = "See all",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = ManagerTeal,
                        modifier = Modifier.clickable { onJumpTab(1) }
                    )
                }
            }
            items(pendingReqs.take(3).size) { idx ->
                val req = pendingReqs[idx]
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(req.userName, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF0F172A))
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color(0xFFFEF3C7))
                                    .padding(horizontal = 8.dp, vertical = 2.dp)
                            ) {
                                Text(req.requestType, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF92400E))
                            }
                        }
                        Text(
                            text = "${req.startDate}${if (req.endDate.isNotBlank() && req.endDate != req.startDate) " → ${req.endDate}" else ""}",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )
                        if (req.reason.isNotBlank()) {
                            Text(req.reason, fontSize = 12.sp, color = Color(0xFF334155), maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { onReviewRequest(req.id, "Approved") },
                                enabled = !isBusy,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(9.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = ManagerTeal)
                            ) {
                                Text("Approve", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                            OutlinedButton(
                                onClick = { onReviewRequest(req.id, "Rejected") },
                                enabled = !isBusy,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(9.dp)
                            ) {
                                Text("Reject", fontSize = 12.sp, color = ManagerRed, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        // Active Projects Health
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "PROJECTS HEALTH (${projects.size})",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF64748B)
                )
                Text(
                    text = "Open Projects",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = ManagerTeal,
                    modifier = Modifier.clickable { onJumpTab(2) }
                )
            }
        }
        if (projects.isEmpty()) {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White)
                ) {
                    Text(
                        text = "No active projects loaded.",
                        fontSize = 12.sp,
                        color = Color(0xFF64748B),
                        modifier = Modifier.padding(14.dp)
                    )
                }
            }
        } else {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        projects.take(4).forEach { proj ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { onJumpTab(2) },
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Folder, null, tint = ManagerTeal, modifier = Modifier.size(15.dp))
                                        Text(
                                            text = proj.name,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 13.sp,
                                            color = Color(0xFF0F172A),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Text(
                                        text = "${proj.progressPercent}%",
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp,
                                        color = ManagerTeal
                                    )
                                }
                                LinearProgressIndicator(
                                    progress = { (proj.progressPercent / 100f).coerceIn(0f, 1f) },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(6.dp)),
                                    color = ManagerTeal,
                                    trackColor = Color(0xFFE2E8F0)
                                )
                                if (proj.clientName.isNotBlank()) {
                                    Text(proj.clientName, fontSize = 11.sp, color = Color(0xFF64748B), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Field Operations Pulse (Tools & PPM quick bar)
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
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .weight(1f)
                            .clickable { onJumpFieldSub(3) }
                    ) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(ManagerTealBg),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Build, null, tint = ManagerTeal, modifier = Modifier.size(18.dp))
                        }
                        Column {
                            Text("Tools & Assets", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF0F172A))
                            Text("$deployedTools in use • ${tools.size} total", fontSize = 11.sp, color = Color(0xFF64748B))
                        }
                    }
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFF1F5F9))
                            .clickable { onJumpFieldSub(0) }
                            .padding(horizontal = 10.dp, vertical = 7.dp)
                    ) {
                        Icon(Icons.Default.CheckCircle, null, tint = ManagerTeal, modifier = Modifier.size(14.dp))
                        Text("PPM (${amcs.size})", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ManagerNavy)
                    }
                }
            }
        }

        // Recent Staff Updates (from live notifications)
        if (recentUpdates.isNotEmpty()) {
            item {
                Text(
                    text = "RECENT TEAM UPDATES",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF64748B)
                )
            }
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        recentUpdates.forEach { n ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .clickable { onOpenNotification(n) }
                                    .padding(vertical = 4.dp, horizontal = 4.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = n.title,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 12.sp,
                                    color = Color(0xFF0F172A),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = n.body,
                                    fontSize = 11.sp,
                                    color = Color(0xFF64748B),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }
}

@Composable
private fun ManagerStatTile(
    title: String,
    value: String,
    subtitle: String,
    accent: Color,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(title, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
                Icon(icon, null, tint = accent, modifier = Modifier.size(16.dp))
            }
            Text(value, fontSize = 22.sp, fontWeight = FontWeight.Black, color = accent)
            Text(subtitle, fontSize = 11.sp, color = Color(0xFF64748B), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
