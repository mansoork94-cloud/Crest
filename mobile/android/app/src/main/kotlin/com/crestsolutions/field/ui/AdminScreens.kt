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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Alarm
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AdminMobileSummary
import com.crestsolutions.field.data.AdminUserRecord
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.AnnouncementItem
import com.crestsolutions.field.data.AttendanceRequestItem
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.SpecialDayInfo
import com.crestsolutions.field.data.ToolItem
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val AdminDark = Color(0xFF0F291E)
private val AdminGold = Color(0xFFFBBF24)

private fun fmtIso(iso: String?): String {
    if (iso.isNullOrBlank()) return "—"
    return runCatching {
        DateTimeFormatter.ofPattern("hh:mm a")
            .withZone(ZoneId.systemDefault())
            .format(Instant.parse(iso))
    }.getOrElse { iso.takeLast(8) }
}

private fun fmtIsoDateTime(iso: String?): String? {
    if (iso.isNullOrBlank()) return null
    return runCatching {
        DateTimeFormatter.ofPattern("MMM dd, hh:mm a")
            .withZone(ZoneId.systemDefault())
            .format(Instant.parse(iso))
    }.getOrElse { iso.take(16).replace("T", " ") }
}

@Composable
fun AdminOverviewScreen(
    summary: AdminMobileSummary?,
    requests: List<AttendanceRequestItem>,
    projects: List<ProjectItem>,
    troubleshootingList: List<TroubleshootingItem>,
    generalTasks: List<GeneralTaskItem>,
    amcs: List<AmcItem>,
    tools: List<ToolItem>,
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
    onJumpTab: (Int) -> Unit
) {
    val todayStr = summary?.date?.ifBlank { LocalDate.now().toString() } ?: LocalDate.now().toString()
    val onShift = summary?.liveAttendance?.count { it.checkOutTime.isNullOrBlank() } ?: 0
    val notInCount = summary?.notCheckedIn?.size ?: 0
    val totalTrackable = (onShift + notInCount).coerceAtLeast(1)
    val readinessRatio = (onShift.toFloat() / totalTrackable.toFloat()).coerceIn(0f, 1f)
    val readinessPct = (readinessRatio * 100).toInt()
    val activeUsersCount = summary?.users?.count { it.status.equals("active", true) } ?: 0
    val inactiveUsersCount = (summary?.users?.size ?: 0) - activeUsersCount

    val pendingReqs = requests.filter { it.status == "Pending" }
    val openTs = troubleshootingList.count { it.status.lowercase() !in setOf("resolved", "cancelled", "closed") }
    val resolvedTs = troubleshootingList.count { it.status.equals("resolved", true) }
    val tsRatio = if (troubleshootingList.isEmpty()) 1f else (resolvedTs.toFloat() / troubleshootingList.size.toFloat()).coerceIn(0f, 1f)

    val openTasks = generalTasks.count { it.status.lowercase() !in setOf("done", "completed", "cancelled", "closed") }
    val doneTasks = generalTasks.count { it.status.lowercase() in setOf("done", "completed") }
    val taskRatio = if (generalTasks.isEmpty()) 1f else (doneTasks.toFloat() / generalTasks.size.toFloat()).coerceIn(0f, 1f)

    val deployedTools = tools.count { it.status.equals("In Use", true) }
    val toolRatio = if (tools.isEmpty()) 0f else (deployedTools.toFloat() / tools.size.toFloat()).coerceIn(0f, 1f)

    val openTickets = summary?.tickets?.count { it.status.lowercase() !in setOf("resolved", "closed") } ?: 0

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

        // Announcements Card (Admin can publish role-targeted broadcasts)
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

        // Executive Command Center Hero Card (Gradient + Workforce Readiness Meter)
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = Color.Transparent),
                elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            Brush.linearGradient(
                                listOf(Color(0xFF0A1F16), Color(0xFF143A29), Color(0xFF1E523A))
                            )
                        )
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(AdminGold.copy(alpha = 0.18f))
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = "EXECUTIVE COMMAND CENTER",
                                    color = AdminGold,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    letterSpacing = 0.8.sp
                                )
                            }
                            Text(
                                text = "CREST Operations Live",
                                color = Color.White,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Black
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(text = todayStr, color = Color(0xFFA7F3D0), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(
                                            if (summary?.todayScheduleConfigured == true) Color(0xFF10B981).copy(alpha = 0.25f)
                                            else AdminGold.copy(alpha = 0.25f)
                                        )
                                        .padding(horizontal = 7.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = if (summary?.todayScheduleConfigured == true) "Plan Active" else "Plan Pending",
                                        color = if (summary?.todayScheduleConfigured == true) Color(0xFF6EE7B7) else AdminGold,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                        Box(
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.12f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.Shield,
                                contentDescription = null,
                                tint = AdminGold,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }

                    // Live Workforce Readiness Box
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White.copy(alpha = 0.08f))
                            .clickable { onJumpTab(1) }
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Workforce Readiness", color = Color(0xFFD1FAE5), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Text("$onShift on shift • $readinessPct%", color = Color(0xFF6EE7B7), fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        LinearProgressIndicator(
                            progress = { readinessRatio },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(7.dp)
                                .clip(RoundedCornerShape(8.dp)),
                            color = Color(0xFF34D399),
                            trackColor = Color.White.copy(alpha = 0.16f)
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Active Staff: $activeUsersCount", color = Color(0xFFA7F3D0), fontSize = 10.sp)
                            Text("Not In: $notInCount", color = if (notInCount > 0) AdminGold else Color(0xFFA7F3D0), fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            Text("Pending/Inactive: $inactiveUsersCount", color = Color(0xFF94A3B8), fontSize = 10.sp)
                        }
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
                            Icon(Icons.Default.CalendarMonth, null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(5.dp))
                            Text("New Schedule", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        Button(
                            onClick = { onBroadcastSchedule(todayStr) },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = AdminGold,
                                contentColor = Color(0xFF0F172A)
                            )
                        ) {
                            Icon(Icons.Default.NotificationsActive, null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.size(5.dp))
                            Text("Push Schedule", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                        }
                    }
                    if (notInCount > 0) {
                        OutlinedButton(
                            onClick = { onRemindNotCheckedIn(summary!!.notCheckedIn.map { it.uid }) },
                            enabled = !isBusy,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Default.Alarm, null, tint = Color.White, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.size(4.dp))
                            Text("Remind Not Checked In ($notInCount)", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Operations Health Pulse Card (3 Live Progress Meters)
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "OPERATIONS HEALTH PULSE",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CrestForest,
                        letterSpacing = 0.8.sp
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AdminPulseColumn(
                            label = "Troubleshooting",
                            headline = "$resolvedTs/${troubleshootingList.size}",
                            sub = "$openTs open",
                            progress = tsRatio,
                            barColor = if (openTs > 0) Color(0xFFDC2626) else CrestGreen,
                            modifier = Modifier.weight(1f).clickable { onJumpTab(2) }
                        )
                        AdminPulseColumn(
                            label = "General Tasks",
                            headline = "$doneTasks/${generalTasks.size}",
                            sub = "$openTasks open",
                            progress = taskRatio,
                            barColor = Color(0xFF0284C7),
                            modifier = Modifier.weight(1f).clickable { onJumpTab(2) }
                        )
                        AdminPulseColumn(
                            label = "Tools Deployed",
                            headline = "$deployedTools/${tools.size}",
                            sub = "${(toolRatio * 100).toInt()}% active",
                            progress = toolRatio,
                            barColor = Color(0xFF7C3AED),
                            modifier = Modifier.weight(1f).clickable { onJumpTab(3) }
                        )
                    }
                }
            }
        }

        // 6-KPI Executive Grid
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    AdminKpiTile("On Shift Now", "$onShift", "$notInCount not checked in", CrestGreen, Modifier.weight(1f)) { onJumpTab(1) }
                    AdminKpiTile("Pending Approvals", "${pendingReqs.size}", "Leave / Punch / OT", Color(0xFFB45309), Modifier.weight(1f)) { onJumpTab(1) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    AdminKpiTile("Active Projects", "${projects.size}", "$openTasks open tasks", CrestForest, Modifier.weight(1f)) { onJumpTab(2) }
                    AdminKpiTile("Troubleshooting", "$openTs", "$resolvedTs resolved total", Color(0xFFDC2626), Modifier.weight(1f)) { onJumpTab(2) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    AdminKpiTile("AMCs & Field", "${amcs.size}", "$deployedTools/${tools.size} tools in use", Color(0xFF0D9488), Modifier.weight(1f)) { onJumpTab(3) }
                    AdminKpiTile("Clients & CRM", "${summary?.clients?.size ?: 0}", "${summary?.enquiries?.size ?: 0} enq • $openTickets tkt", Color(0xFF1D4ED8), Modifier.weight(1f)) { onJumpTab(4) }
                }
            }
        }

        // Active Projects Progress Snapshot
        if (projects.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "ACTIVE PROJECTS PROGRESS (${projects.size})",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CrestForest
                    )
                    Text(
                        text = "View All →",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = CrestGreen,
                        modifier = Modifier.clickable { onJumpTab(2) }
                    )
                }
            }
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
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
                                        Icon(Icons.Default.Folder, null, tint = CrestGreen, modifier = Modifier.size(14.dp))
                                        Text(
                                            text = proj.name,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 12.sp,
                                            color = Color(0xFF111827),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Text(
                                        text = "${proj.progressPercent}%",
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp,
                                        color = CrestForest
                                    )
                                }
                                LinearProgressIndicator(
                                    progress = { (proj.progressPercent / 100f).coerceIn(0f, 1f) },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(6.dp)),
                                    color = CrestGreen,
                                    trackColor = Color(0xFFE5E7EB)
                                )
                                if (proj.clientName.isNotBlank()) {
                                    Text(proj.clientName, fontSize = 10.sp, color = Color.Gray, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }
        }

        item {
            Text(
                text = "PENDING STAFF APPROVALS (${pendingReqs.size})",
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                color = CrestForest,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        if (pendingReqs.isEmpty()) {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp),
                    colors = CardDefaults.cardColors(containerColor = CrestMintBg)
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Default.CheckCircle, null, tint = CrestGreen, modifier = Modifier.size(18.dp))
                        Text("All staff attendance & leave requests are up to date.", fontSize = 12.sp, color = CrestForest, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        } else {
            items(pendingReqs.take(5), key = { it.id }) { req ->
                AdminRequestCard(req, isBusy, onReviewRequest)
            }
        }

        item {
            Text(
                text = "TODAY'S LIVE ATTENDANCE (${summary?.liveAttendance?.size ?: 0})",
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                color = CrestForest,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        val liveList = summary?.liveAttendance ?: emptyList()
        if (liveList.isEmpty()) {
            item { EmptyStateCard("No check-ins today", "Staff GPS check-ins appear here live.") }
        } else {
            items(liveList.take(8), key = { it.id }) { item ->
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(item.userName, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("In: ${fmtIso(item.checkInTime)} • Out: ${fmtIso(item.checkOutTime)}", fontSize = 11.sp, color = Color.Gray)
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (item.checkOutTime.isNullOrBlank()) CrestMintBg else Color(0xFFF1F5F9))
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = if (item.checkOutTime.isNullOrBlank()) "ON SHIFT" else "DONE",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (item.checkOutTime.isNullOrBlank()) CrestForest else Color.DarkGray
                            )
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }
}

@Composable
fun AdminPeopleScreen(
    summary: AdminMobileSummary?,
    requests: List<AttendanceRequestItem>,
    isBusy: Boolean,
    canManageUsers: Boolean = false,
    onCreateUser: () -> Unit = {},
    onEditUser: (AdminUserRecord) -> Unit = {},
    onRemindNotCheckedIn: (List<String>) -> Unit,
    onReviewRequest: (String, String) -> Unit,
    onToggleUserStatus: (String, String) -> Unit
) {
    var sub by remember { mutableIntStateOf(0) }
    var search by remember { mutableStateOf("") }
    val pendingCount = requests.count { it.status == "Pending" }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterChip(selected = sub == 0, onClick = { sub = 0 }, label = { Text("Live (${summary?.liveAttendance?.size ?: 0})", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
            FilterChip(selected = sub == 1, onClick = { sub = 1 }, label = { Text("Approvals ($pendingCount)", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
            FilterChip(selected = sub == 2, onClick = { sub = 2 }, label = { Text("Staff (${summary?.users?.size ?: 0})", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
        }

        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            when (sub) {
                0 -> {
                    val missing = summary?.notCheckedIn ?: emptyList()
                    if (missing.isNotEmpty()) {
                        item {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF7ED))
                            ) {
                                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("Not Checked In (${missing.size})", fontWeight = FontWeight.ExtraBold, fontSize = 13.sp, color = Color(0xFF9A3412))
                                        Button(
                                            onClick = { onRemindNotCheckedIn(missing.map { it.uid }) },
                                            enabled = !isBusy,
                                            colors = ButtonDefaults.buttonColors(containerColor = AdminGold, contentColor = Color(0xFF0F172A)),
                                            shape = RoundedCornerShape(8.dp)
                                        ) { Text("Remind All", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                                    }
                                    missing.forEach { u ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(u.displayName, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                            Text(
                                                text = "Send Push",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = Color(0xFFC2410C),
                                                modifier = Modifier.clickable { onRemindNotCheckedIn(listOf(u.uid)) }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                    items(summary?.liveAttendance ?: emptyList(), key = { it.id }) { a ->
                        Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Row(modifier = Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Column {
                                    Text(a.userName, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                    Text("In: ${fmtIso(a.checkInTime)} • Out: ${fmtIso(a.checkOutTime)}", fontSize = 11.sp, color = Color.Gray)
                                }
                                Text(
                                    text = if (a.checkOutTime.isNullOrBlank()) "ON SHIFT" else "DONE",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = if (a.checkOutTime.isNullOrBlank()) CrestForest else Color.Gray
                                )
                            }
                        }
                    }
                }
                1 -> {
                    if (requests.isEmpty()) {
                        item { EmptyStateCard("No staff requests", "Leave and punch correction requests appear here.") }
                    } else {
                        items(requests, key = { it.id }) { req ->
                            AdminRequestCard(req, isBusy, onReviewRequest)
                        }
                    }
                }
                2 -> {
                    if (canManageUsers) {
                        item {
                            Button(
                                onClick = onCreateUser,
                                enabled = !isBusy,
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen, contentColor = Color.White)
                            ) {
                                Text("+ Add New User", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            label = { Text("Search staff...") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    val filtered = (summary?.users ?: emptyList()).filter {
                        val q = search.trim().lowercase()
                        q.isBlank() || it.displayName.lowercase().contains(q) || it.role.lowercase().contains(q)
                    }
                    items(filtered, key = { it.uid }) { u ->
                        val isActive = u.status.equals("active", true)
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .then(if (canManageUsers) Modifier.clickable { onEditUser(u) } else Modifier),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(u.displayName, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                    Text("${u.role.uppercase()} • ${u.email}", fontSize = 11.sp, color = Color.Gray)
                                    val hrMeta = listOfNotNull(
                                        u.staffId.takeIf { it.isNotBlank() }?.let { "ID: $it" },
                                        u.branch.takeIf { it.isNotBlank() }
                                    ).joinToString(" • ")
                                    if (hrMeta.isNotBlank()) {
                                        Text(
                                            text = hrMeta,
                                            fontSize = 10.sp,
                                            color = CrestForest,
                                            fontWeight = FontWeight.SemiBold,
                                            modifier = Modifier.padding(top = 2.dp)
                                        )
                                    }
                                    val devSummary = listOfNotNull(
                                        u.lastPlatform,
                                        u.lastDeviceModel,
                                        fmtIsoDateTime(u.lastLoginAt)
                                    ).joinToString(" • ")
                                    if (devSummary.isNotBlank()) {
                                        Text(
                                            text = "📱 $devSummary${if (!u.lastIp.isNullOrBlank()) " • ${u.lastIp}" else ""}",
                                            fontSize = 10.sp,
                                            color = Color(0xFF0F766E),
                                            modifier = Modifier.padding(top = 3.dp)
                                        )
                                    }
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    if (canManageUsers) {
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color(0xFFEFF6FF))
                                                .clickable(enabled = !isBusy) { onEditUser(u) }
                                                .padding(horizontal = 8.dp, vertical = 4.dp)
                                        ) {
                                            Text("EDIT", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF1D4ED8))
                                        }
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(if (isActive) CrestMintBg else Color(0xFFFEE2E2))
                                            .clickable(enabled = !isBusy && canManageUsers) {
                                                onToggleUserStatus(u.uid, if (isActive) "inactive" else "active")
                                            }
                                            .padding(horizontal = 8.dp, vertical = 4.dp)
                                    ) {
                                        Text(
                                            text = if (isActive) "ACTIVE" else "INACTIVE",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (isActive) CrestForest else Color(0xFFB91C1C)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }
}

@Composable
fun AdminBusinessScreen(
    summary: AdminMobileSummary?,
    projects: List<ProjectItem>,
    troubleshootingList: List<TroubleshootingItem>,
    amcs: List<AmcItem>,
    inspections: List<InspectionItemData>,
    tools: List<ToolItem>,
    specialDay: SpecialDayInfo? = null,
    isBusy: Boolean,
    onBroadcastSchedule: (String) -> Unit
) {
    var sub by remember { mutableIntStateOf(0) }
    var search by remember { mutableStateOf("") }
    val avgProgress = if (projects.isEmpty()) 0 else projects.sumOf { it.progressPercent } / projects.size

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            FilterChip(selected = sub == 0, onClick = { sub = 0 }, label = { Text("Clients", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
            FilterChip(selected = sub == 1, onClick = { sub = 1 }, label = { Text("CRM", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
            FilterChip(selected = sub == 2, onClick = { sub = 2 }, label = { Text("Schedule", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
            FilterChip(selected = sub == 3, onClick = { sub = 3 }, label = { Text("Reports", fontSize = 11.sp) }, modifier = Modifier.weight(1f))
        }

        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            when (sub) {
                0 -> {
                    item {
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            label = { Text("Search clients...") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    val filtered = (summary?.clients ?: emptyList()).filter {
                        val q = search.trim().lowercase()
                        q.isBlank() || it.companyName.lowercase().contains(q) || it.name.lowercase().contains(q)
                    }
                    items(filtered, key = { it.id }) { c ->
                        Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(c.companyName.ifBlank { c.name }, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("${c.name} ${if (c.emirates.isNotBlank()) "• ${c.emirates}" else ""}", fontSize = 11.sp, color = Color.Gray)
                                if (c.mobileNumber.isNotBlank()) Text("Tel: ${c.mobileNumber}", fontSize = 11.sp, color = CrestForest)
                            }
                        }
                    }
                }
                1 -> {
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            AdminKpiTile("Leads", "${summary?.salesCompaniesCount ?: 0}", "Sales Companies", CrestForest, Modifier.weight(1f)) {}
                            AdminKpiTile("Enquiries", "${summary?.enquiries?.size ?: 0}", "${summary?.followUpsCount ?: 0} follow-ups", Color(0xFF1D4ED8), Modifier.weight(1f)) {}
                        }
                    }
                    items(summary?.enquiries?.take(12) ?: emptyList(), key = { it.id }) { e ->
                        Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(e.title, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("${e.prospectName} • ${e.status}", fontSize = 11.sp, color = Color.Gray)
                            }
                        }
                    }
                }
                2 -> {
                    items(summary?.recentSchedules ?: emptyList(), key = { it.id }) { s ->
                        Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(s.date, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text("${s.offCount} staff off / swap", fontSize = 11.sp, color = Color.Gray)
                                }
                                Button(
                                    onClick = { onBroadcastSchedule(s.date) },
                                    enabled = !isBusy,
                                    colors = ButtonDefaults.buttonColors(containerColor = AdminGold, contentColor = Color(0xFF0F172A)),
                                    shape = RoundedCornerShape(8.dp)
                                ) { Text("Push Notify", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold) }
                            }
                        }
                    }
                }
                3 -> {
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                AdminKpiTile("Avg Progress", "$avgProgress%", "${projects.size} projects", CrestForest, Modifier.weight(1f)) {}
                                AdminKpiTile(
                                    "Resolved TS",
                                    "${troubleshootingList.count { it.status.equals("resolved", true) }}",
                                    "of ${troubleshootingList.size}",
                                    CrestGreen,
                                    Modifier.weight(1f)
                                ) {}
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                AdminKpiTile("Active AMCs", "${amcs.size}", "${inspections.size} inspections", Color(0xFF1D4ED8), Modifier.weight(1f)) {}
                                AdminKpiTile("Tools In Use", "${tools.count { it.status == "In Use" }}/${tools.size}", "Asset utilization", Color(0xFFB45309), Modifier.weight(1f)) {}
                            }
                        }
                    }
                    items(summary?.tickets?.take(6) ?: emptyList(), key = { it.id }) { t ->
                        Card(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Ticket: ${t.title}", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("${t.clientName} • ${t.status} (${t.priority})", fontSize = 11.sp, color = Color.Gray)
                            }
                        }
                    }
                }
            }
            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }
}

@Composable
private fun AdminKpiTile(
    label: String,
    value: String,
    meta: String,
    valueColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        modifier = modifier.clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = Color.Gray)
            Text(value, fontSize = 22.sp, fontWeight = FontWeight.Black, color = valueColor)
            Text(meta, fontSize = 11.sp, color = Color.Gray)
        }
    }
}

@Composable
private fun AdminRequestCard(
    req: AttendanceRequestItem,
    isBusy: Boolean,
    onReviewRequest: (String, String) -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${req.userName} • ${req.requestType}", fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                Text(
                    text = req.status.uppercase(),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = when (req.status) {
                        "Approved" -> CrestForest
                        "Rejected" -> Color(0xFFB91C1C)
                        else -> Color(0xFFB45309)
                    }
                )
            }
            Text(
                text = if (req.startDate == req.endDate) req.startDate else "${req.startDate} → ${req.endDate}",
                fontSize = 11.sp,
                color = Color.Gray
            )
            Text(req.reason, fontSize = 12.sp, color = Color(0xFF374151))
            if (req.status == "Pending") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { onReviewRequest(req.id, "Approved") },
                        enabled = !isBusy,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                    ) { Text("Approve", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                    Button(
                        onClick = { onReviewRequest(req.id, "Rejected") },
                        enabled = !isBusy,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                    ) { Text("Reject", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                }
            }
        }
    }
}

@Composable
private fun AdminPulseColumn(
    label: String,
    headline: String,
    sub: String,
    progress: Float,
    barColor: Color,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color.Gray, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(headline, fontSize = 15.sp, fontWeight = FontWeight.Black, color = Color(0xFF111827))
        LinearProgressIndicator(
            progress = { progress.coerceIn(0f, 1f) },
            modifier = Modifier
                .fillMaxWidth()
                .height(5.dp)
                .clip(RoundedCornerShape(4.dp)),
            color = barColor,
            trackColor = Color(0xFFE5E7EB)
        )
        Text(sub, fontSize = 10.sp, color = barColor, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
