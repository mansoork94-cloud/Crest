package com.crestsolutions.field.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AddCircleOutline
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.crestsolutions.field.data.DailyTaskLogEntry
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.ProjectTaskItem
import com.crestsolutions.field.data.ProjectWorkScope
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.UserSession
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

private data class DailyTaskRowState(
    val localId: String,
    val workScopeId: String = "",
    val taskId: String = "",
    val quantityDoneText: String = "0",
    val logStatus: String = "Complete",
    val showAgainInList: Boolean = false,
    val hasNote: Boolean = false,
    val note: String = ""
)

@Composable
fun ProjectsScreen(
    projects: List<ProjectItem>,
    currentUser: UserSession,
    staffUsers: List<StaffUser>,
    serverBaseUrl: String = "",
    isBusy: Boolean,
    focusedProjectId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onLogWork: (
        projectId: String,
        date: String,
        timeIn: String,
        timeOut: String,
        hours: Double,
        selectedStaff: List<StaffUser>,
        loggedTasks: List<DailyTaskLogEntry>
    ) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var selectedProjectId by remember { mutableStateOf<String?>(null) }
    var showLogDialogFor by remember { mutableStateOf<ProjectItem?>(null) }

    val selectedProject = remember(selectedProjectId, projects) {
        selectedProjectId?.let { id -> projects.firstOrNull { it.id == id } }
    }

    LaunchedEffect(focusedProjectId, projects) {
        if (!focusedProjectId.isNullOrBlank()) {
            val match = projects.firstOrNull { it.id == focusedProjectId }
            if (match != null) {
                selectedProjectId = match.id
                onFocusConsumed()
            }
        }
    }

    if (selectedProject != null) {
        BackHandler { selectedProjectId = null }
        ProjectDetailView(
            project = selectedProject,
            staffUsers = staffUsers,
            serverBaseUrl = serverBaseUrl,
            onBack = { selectedProjectId = null },
            onLogDailyTask = { showLogDialogFor = selectedProject }
        )
    } else {
        var statusFilter by remember { mutableStateOf("Active") }
        val activeCount = remember(projects) { projects.count { it.progressPercent < 100 } }
        val doneCount = remember(projects) { projects.count { it.progressPercent >= 100 } }

        val filtered = remember(projects, search, statusFilter) {
            projects.filter {
                val matchesStatus = when (statusFilter) {
                    "Active" -> it.progressPercent < 100
                    "Completed" -> it.progressPercent >= 100
                    else -> true
                }
                val matchesSearch = search.isBlank() ||
                    it.name.contains(search, ignoreCase = true) ||
                    it.clientName.contains(search, ignoreCase = true) ||
                    it.category.contains(search, ignoreCase = true)
                matchesStatus && matchesSearch
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item { Spacer(modifier = Modifier.height(4.dp)) }

            // KPI Row matching Projects Matrix
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiMiniCard(
                        label = "Total",
                        value = projects.size.toString(),
                        modifier = Modifier.weight(1f)
                    )
                    KpiMiniCard(
                        label = "Active",
                        value = activeCount.toString(),
                        modifier = Modifier.weight(1f)
                    )
                    KpiMiniCard(
                        label = "Done",
                        value = doneCount.toString(),
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            // Status Filter Chips (Default: Active)
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf(
                        "Active" to activeCount,
                        "Completed" to doneCount,
                        "All" to projects.size
                    ).forEach { (label, count) ->
                        FilterChip(
                            selected = statusFilter == label,
                            onClick = { statusFilter = label },
                            label = { Text("$label ($count)", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                        )
                    }
                }
            }

            // Search Bar
            item {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search project, client, category...", fontSize = 13.sp) },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
            }

            if (filtered.isEmpty()) {
                item {
                    EmptyStateCard(
                        title = "No projects found",
                        subtitle = if (search.isNotBlank()) "Try a different search term." else "No assigned projects available."
                    )
                }
            } else {
                items(filtered, key = { it.id }) { project ->
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedProjectId = project.id },
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Brush.linearGradient(listOf(CrestGreen, CrestForest))),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = project.name.firstOrNull()?.uppercase() ?: "P",
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp
                                    )
                                }

                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = project.name,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp,
                                        color = Color(0xFF111827)
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Business,
                                            contentDescription = null,
                                            tint = Color.Gray,
                                            modifier = Modifier.size(13.dp)
                                        )
                                        Text(
                                            text = project.clientName.ifBlank { "No Client" },
                                            fontSize = 12.sp,
                                            color = Color.Gray
                                        )
                                    }
                                    if (!project.leadName.isNullOrBlank()) {
                                        val resolvedLeadPhoto = project.leadPhotoUrl?.takeIf { it.isNotBlank() }
                                            ?: staffUsers.firstOrNull {
                                                it.displayName.equals(project.leadName, ignoreCase = true) ||
                                                    it.email.equals(project.leadName, ignoreCase = true)
                                            }?.photoURL
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                            modifier = Modifier.padding(top = 4.dp)
                                        ) {
                                            UserAvatar(
                                                photoUrl = resolvedLeadPhoto,
                                                displayName = project.leadName,
                                                serverBaseUrl = serverBaseUrl,
                                                size = 42.dp,
                                                borderWidth = 2.dp
                                            )
                                            Text(
                                                text = "Lead: ${project.leadName}",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = CrestForest,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }

                                Column(
                                    horizontalAlignment = Alignment.End,
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    if (project.isScheduledToday) {
                                        Row(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(20.dp))
                                                .background(Color(0xFFD1FAE5))
                                                .padding(horizontal = 8.dp, vertical = 3.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(6.dp)
                                                    .clip(CircleShape)
                                                    .background(Color(0xFF10B981))
                                            )
                                            Text(
                                                text = "Progress",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = Color(0xFF065F46)
                                            )
                                        }
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(20.dp))
                                            .background(CrestMintBg)
                                            .padding(horizontal = 8.dp, vertical = 4.dp)
                                    ) {
                                        Text(
                                            text = project.category,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = CrestForest
                                        )
                                    }
                                }
                            }

                            // Progress bar
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                LinearProgressIndicator(
                                    progress = { project.progressPercent / 100f },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(7.dp)
                                        .clip(RoundedCornerShape(4.dp)),
                                    color = CrestGreen,
                                    trackColor = Color(0xFFE5E7EB)
                                )
                                Text(
                                    text = "${project.progressPercent}%",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = CrestForest
                                )
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                val totalTasks = project.workScopes.sumOf { it.tasks.size }
                                Text(
                                    text = "${project.workScopes.size} scopes • $totalTasks tasks • ${project.groupWorkLogs.size} logs",
                                    fontSize = 11.sp,
                                    color = Color.Gray
                                )
                                OutlinedButton(
                                    onClick = { showLogDialogFor = project },
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                    Spacer(modifier = Modifier.size(4.dp))
                                    Text("Daily Task", fontSize = 12.sp, color = CrestForest)
                                }
                            }
                        }
                    }
                }
            }

            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }

    // Complete Daily Task / Group Work Log Dialog
    showLogDialogFor?.let { proj ->
        DailyTaskLogDialog(
            project = proj,
            currentUser = currentUser,
            staffUsers = staffUsers,
            isBusy = isBusy,
            onDismiss = { showLogDialogFor = null },
            onSubmit = { date, timeIn, timeOut, hours, selectedStaff, entries ->
                onLogWork(proj.id, date, timeIn, timeOut, hours, selectedStaff, entries)
                showLogDialogFor = null
            }
        )
    }
}

@Composable
private fun ProjectDetailView(
    project: ProjectItem,
    staffUsers: List<StaffUser> = emptyList(),
    serverBaseUrl: String = "",
    onBack: () -> Unit,
    onLogDailyTask: () -> Unit
) {
    // Expand the first work scope by default so the Deliverables Breakdown is immediately visible
    var expandedScopeIds by remember(project.id) {
        mutableStateOf(
            project.workScopes.firstOrNull()?.id?.let { setOf(it) } ?: emptySet()
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(modifier = Modifier.height(2.dp)) }

        // Top Navigation Bar (Back + Daily Task action)
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onBack() }
                        .padding(horizontal = 6.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.ArrowBack,
                        contentDescription = "Back",
                        tint = CrestForest,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "Projects",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = CrestForest
                    )
                }

                Button(
                    onClick = onLogDailyTask,
                    shape = RoundedCornerShape(10.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Daily Task", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        // Project Summary Header Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2EBE5)),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Brush.linearGradient(listOf(CrestGreen, CrestForest))),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = project.name.firstOrNull()?.uppercase() ?: "P",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = project.name,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 15.sp,
                                color = Color(0xFF111827)
                            )
                            Text(
                                text = project.clientName.ifBlank { "No Client" },
                                fontSize = 12.sp,
                                color = Color(0xFF6B7280)
                            )
                            if (!project.leadName.isNullOrBlank()) {
                                val resolvedLeadPhoto = project.leadPhotoUrl?.takeIf { it.isNotBlank() }
                                    ?: staffUsers.firstOrNull {
                                        it.displayName.equals(project.leadName, ignoreCase = true) ||
                                            it.email.equals(project.leadName, ignoreCase = true)
                                    }?.photoURL
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.padding(top = 4.dp)
                                ) {
                                    UserAvatar(
                                        photoUrl = resolvedLeadPhoto,
                                        displayName = project.leadName,
                                        serverBaseUrl = serverBaseUrl,
                                        size = 48.dp,
                                        borderWidth = 2.dp
                                    )
                                    Text(
                                        text = "Project Lead: ${project.leadName}",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = CrestForest,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(20.dp))
                                .background(CrestMintBg)
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = project.category,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = CrestForest
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        LinearProgressIndicator(
                            progress = { project.progressPercent / 100f },
                            modifier = Modifier
                                .weight(1f)
                                .height(8.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = CrestGreen,
                            trackColor = Color(0xFFE5E7EB)
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFFEDF6F0))
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = "${project.progressPercent}%",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = CrestForest
                            )
                        }
                    }
                }
            }
        }

        // Work Scopes Section Title (matching screenshot header)
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.FolderOpen,
                    contentDescription = null,
                    tint = CrestGreen,
                    modifier = Modifier.size(22.dp)
                )
                Text(
                    text = "Work Scopes",
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 18.sp,
                    color = Color(0xFF111827)
                )
            }
        }

        // Unified Work Scopes Table Card (matching screenshot 1:1)
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2EBE5)),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    // Mint Header Row
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFFECF5F0))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "NO.",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest,
                            modifier = Modifier.width(42.dp)
                        )
                        Text(
                            text = "NAME",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest,
                            modifier = Modifier.weight(1.3f)
                        )
                        Text(
                            text = "TASKS",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest,
                            modifier = Modifier.width(54.dp),
                            textAlign = TextAlign.End
                        )
                        Text(
                            text = "PROGRESS",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest,
                            modifier = Modifier.width(96.dp),
                            textAlign = TextAlign.End
                        )
                    }

                    if (project.workScopes.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(20.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "No work scopes defined for this project.",
                                fontSize = 12.sp,
                                color = Color(0xFF6B7280)
                            )
                        }
                    } else {
                        project.workScopes.forEachIndexed { index, ws ->
                            val isExpanded = expandedScopeIds.contains(ws.id)
                            val scopePercent = calculateScopeProgress(ws)

                            if (index > 0) {
                                HorizontalDivider(color = Color(0xFFE5EFE9), thickness = 1.dp)
                            }

                            // Work Scope Accordion Header Row
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        expandedScopeIds = if (isExpanded) {
                                            expandedScopeIds - ws.id
                                        } else {
                                            expandedScopeIds + ws.id
                                        }
                                    }
                                    .padding(horizontal = 12.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    modifier = Modifier.width(42.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = if (isExpanded) Icons.Default.KeyboardArrowDown else Icons.Default.KeyboardArrowRight,
                                        contentDescription = if (isExpanded) "Collapse" else "Expand",
                                        tint = Color(0xFF4B5563),
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Text(
                                        text = "${index + 1}",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFF374151)
                                    )
                                }

                                Column(modifier = Modifier.weight(1.3f).padding(end = 6.dp)) {
                                    Text(
                                        text = ws.name,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF111827),
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = ws.description.ifBlank { "No description provided" },
                                        fontSize = 11.sp,
                                        fontStyle = if (ws.description.isBlank()) FontStyle.Italic else FontStyle.Normal,
                                        color = Color(0xFF9CA3AF),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                Text(
                                    text = "${ws.tasks.size} ${if (ws.tasks.size == 1) "item" else "items"}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF1F2937),
                                    modifier = Modifier.width(54.dp),
                                    textAlign = TextAlign.End
                                )

                                Row(
                                    modifier = Modifier
                                        .width(96.dp)
                                        .padding(start = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    LinearProgressIndicator(
                                        progress = { scopePercent / 100f },
                                        modifier = Modifier
                                            .weight(1f)
                                            .height(7.dp)
                                            .clip(RoundedCornerShape(4.dp)),
                                        color = CrestGreen,
                                        trackColor = Color(0xFFE5E7EB)
                                    )
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(Color(0xFFEDF6F0))
                                            .padding(horizontal = 5.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            text = "$scopePercent%",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = CrestForest
                                        )
                                    }
                                }
                            }

                            // Deliverables Breakdown Expanded Panel
                            AnimatedVisibility(visible = isExpanded) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(Color(0xFFF6FBF8))
                                        .padding(start = 10.dp, end = 10.dp, top = 8.dp, bottom = 12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = "DELIVERABLES BREAKDOWN: ${ws.name.uppercase()}",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        letterSpacing = 0.4.sp,
                                        color = Color(0xFF1F2937),
                                        modifier = Modifier.padding(horizontal = 4.dp)
                                    )

                                    Card(
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = CardDefaults.cardColors(containerColor = Color.White),
                                        border = BorderStroke(1.dp, Color(0xFFE5EFE9)),
                                        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
                                    ) {
                                        Column(modifier = Modifier.fillMaxWidth()) {
                                            // Inner Table Column Header Bar
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .background(Color(0xFFEEF6F1))
                                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Text(
                                                    text = "TASK DELIVERABLE",
                                                    fontSize = 9.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = CrestForest
                                                )
                                                Text(
                                                    text = "DONE / TARGET  •  STATUS  •  PROGRESS",
                                                    fontSize = 9.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = CrestForest
                                                )
                                            }

                                            if (ws.tasks.isEmpty()) {
                                                Text(
                                                    text = "No deliverables in this work scope.",
                                                    fontSize = 11.sp,
                                                    color = Color(0xFF6B7280),
                                                    modifier = Modifier.padding(12.dp)
                                                )
                                            } else {
                                                ws.tasks.forEachIndexed { tIdx, task ->
                                                    if (tIdx > 0) {
                                                        HorizontalDivider(color = Color(0xFFF1F5F3), thickness = 1.dp)
                                                    }
                                                    DeliverableTaskRow(task = task)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Recent Daily Logs Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE2EBE5)),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Recent Daily Logs (${project.groupWorkLogs.size})",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                        color = CrestForest
                    )
                    if (project.groupWorkLogs.isEmpty()) {
                        Text(
                            text = "No daily logs recorded yet.",
                            fontSize = 12.sp,
                            color = Color(0xFF6B7280)
                        )
                    } else {
                        project.groupWorkLogs.take(5).forEachIndexed { idx, log ->
                            if (idx > 0) {
                                HorizontalDivider(color = Color(0xFFF3F4F6))
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = "${log.date} (${formatTime12h(log.timeIn)} - ${formatTime12h(log.timeOut)}) • ${formatHoursHHMM(log.hours)}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color(0xFF111827)
                                )
                                Text(log.usersSummary, fontSize = 11.sp, color = CrestForest)
                                Text(log.taskSummary, fontSize = 11.sp, color = Color(0xFF6B7280))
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
private fun DeliverableTaskRow(task: ProjectTaskItem) {
    val isDone = task.status.equals("Done", ignoreCase = true)
    val isInProgress = task.status.equals("In Progress", ignoreCase = true)
    val targetQty = task.quantity?.takeIf { it > 0 } ?: 1
    val doneQty = if (task.quantity != null && task.quantity > 0) {
        (task.quantityDone ?: 0).coerceAtLeast(0)
    } else {
        if (isDone) 1 else 0
    }
    val progressPct = if (task.quantity != null && task.quantity > 0) {
        ((doneQty.toDouble() / targetQty.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
    } else {
        when {
            isDone -> 100
            isInProgress -> 50
            else -> 0
        }
    }

    val statusBg = when {
        isDone -> Color(0xFFEAF7EE)
        isInProgress -> Color(0xFFFEF3C7)
        else -> Color(0xFFF3F4F6)
    }
    val statusBorder = when {
        isDone -> Color(0xFFBBF7D0)
        isInProgress -> Color(0xFFFDE68A)
        else -> Color(0xFFE5E7EB)
    }
    val statusTextColor = when {
        isDone -> Color(0xFF15803D)
        isInProgress -> Color(0xFFB45309)
        else -> Color(0xFF4B5563)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        // Line 1: Deliverable Name + Status Pill
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = task.name,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF111827),
                modifier = Modifier.weight(1f).padding(end = 8.dp),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(statusBg)
                    .border(BorderStroke(1.dp, statusBorder), RoundedCornerShape(12.dp))
                    .padding(horizontal = 8.dp, vertical = 2.dp)
            ) {
                Text(
                    text = task.status.uppercase(),
                    fontSize = 9.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = statusTextColor
                )
            }
        }

        // Line 2: Done / Target • Due Date • Progress Bar + %
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Done / Target
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "$doneQty",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (doneQty >= targetQty) Color(0xFF15803D) else CrestForest
                )
                Text(
                    text = " / $targetQty",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF374151)
                )
            }

            // Due Date
            Text(
                text = "•  ${formatDueDatePretty(task.dueDate)}",
                fontSize = 11.sp,
                color = Color(0xFF6B7280),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )

            // Progress Bar + Percentage Pill
            Row(
                modifier = Modifier.width(104.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                LinearProgressIndicator(
                    progress = { progressPct / 100f },
                    modifier = Modifier
                        .weight(1f)
                        .height(7.dp)
                        .clip(RoundedCornerShape(4.dp)),
                    color = CrestGreen,
                    trackColor = Color(0xFFE5E7EB)
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFFEDF6F0))
                        .padding(horizontal = 5.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = "$progressPct%",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = CrestForest
                    )
                }
            }
        }
    }
}

private fun calculateScopeProgress(ws: ProjectWorkScope): Int {
    if (ws.tasks.isEmpty()) return 0
    val totalQty = ws.tasks.sumOf { (it.quantity ?: 0).coerceAtLeast(0) }
    val doneQty = ws.tasks.sumOf { (it.quantityDone ?: 0).coerceAtLeast(0) }
    if (totalQty > 0) {
        return ((doneQty.toDouble() / totalQty.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
    }
    val doneCount = ws.tasks.count { it.status.equals("Done", ignoreCase = true) }
    return ((doneCount.toDouble() / ws.tasks.size.toDouble()) * 100.0).roundToInt().coerceIn(0, 100)
}

private fun formatDueDatePretty(raw: String): String {
    if (raw.isBlank()) return "No due date"
    val datePart = raw.trim().take(10)
    return runCatching {
        LocalDate.parse(datePart).format(DateTimeFormatter.ofPattern("MMM dd, yyyy", Locale.US))
    }.getOrElse { datePart }
}

@Composable
private fun DailyTaskLogDialog(
    project: ProjectItem,
    currentUser: UserSession,
    staffUsers: List<StaffUser>,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (
        date: String,
        timeIn: String,
        timeOut: String,
        hours: Double,
        selectedStaff: List<StaffUser>,
        loggedTasks: List<DailyTaskLogEntry>
    ) -> Unit
) {
    val context = LocalContext.current

    var date by remember(project.id) { mutableStateOf(LocalDate.now().toString()) }
    var timeIn by remember(project.id) { mutableStateOf("09:00") }
    var timeOut by remember(project.id) { mutableStateOf("17:00") }

    val initialSelectedStaff = remember(project.id, currentUser.uid) {
        val isAdmin = currentUser.role.equals("admin", true) || currentUser.role.equals("administrator", true)
        if (!isAdmin) listOf(currentUser.uid) else emptyList()
    }
    var selectedUserIds by remember(project.id) { mutableStateOf(initialSelectedStaff) }
    var showStaffPicker by remember(project.id) { mutableStateOf(false) }
    var staffSearch by remember(project.id) { mutableStateOf("") }

    var rows by remember(project.id) {
        mutableStateOf(listOf(DailyTaskRowState(localId = "row-0")))
    }
    var validationError by remember(project.id) { mutableStateOf<String?>(null) }

    val hours = remember(timeIn, timeOut) { calculateDailyHours(timeIn, timeOut) }
    val allTasksById = remember(project.workScopes) {
        project.workScopes.flatMap { it.tasks }.associateBy { it.id }
    }
    val staffByUid = remember(staffUsers, currentUser) {
        val map = staffUsers.associateBy { it.uid }.toMutableMap()
        if (!map.containsKey(currentUser.uid)) {
            map[currentUser.uid] = StaffUser(currentUser.uid, currentUser.displayName, currentUser.email, currentUser.role)
        }
        map
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.95f)
                .heightIn(max = 720.dp),
            shape = RoundedCornerShape(22.dp),
            color = Color.White,
            shadowElevation = 10.dp
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                // CREST Forest Emerald Hero Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(listOf(Color(0xFF173824), CrestForest, CrestGreen)))
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Daily Task Log",
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 16.sp,
                                color = Color.White
                            )
                            Text(
                                text = project.name,
                                fontSize = 11.sp,
                                color = Color(0xFFD1FAE5),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.14f))
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                // Body
                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Date + Total Hours row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        // Date picker
                        Column(modifier = Modifier.weight(1.3f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Date", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                    .clickable {
                                        val d = runCatching { LocalDate.parse(date) }.getOrElse { LocalDate.now() }
                                        DatePickerDialog(
                                            context,
                                            { _, y, m, day ->
                                                date = LocalDate.of(y, m + 1, day).toString()
                                            },
                                            d.year,
                                            d.monthValue - 1,
                                            d.dayOfMonth
                                        ).show()
                                    }
                                    .padding(horizontal = 10.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(formatDateDDMMYYYY(date), fontSize = 12.sp, color = Color(0xFF111827))
                                Icon(Icons.Default.CalendarToday, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(15.dp))
                            }
                        }

                        // Total Hours (read-only)
                        Column(modifier = Modifier.weight(0.9f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Total Hours", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(BorderStroke(1.dp, Color(0xFFE5E7EB)), RoundedCornerShape(10.dp))
                                    .background(Color(0xFFF3F4F6))
                                    .padding(vertical = 10.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = formatHoursHHMM(hours),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestForest
                                )
                            }
                        }
                    }

                    // Time In + Time Out row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Time In", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                    .clickable {
                                        val t = parseLocalTimeOrDefault(timeIn, 9, 0)
                                        TimePickerDialog(
                                            context,
                                            { _, h, m ->
                                                timeIn = String.format(Locale.US, "%02d:%02d", h, m)
                                            },
                                            t.hour,
                                            t.minute,
                                            false
                                        ).show()
                                    }
                                    .padding(horizontal = 10.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(formatTime12h(timeIn), fontSize = 12.sp, color = Color(0xFF111827))
                                Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(15.dp))
                            }
                        }

                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Time Out", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                    .clickable {
                                        val t = parseLocalTimeOrDefault(timeOut, 17, 0)
                                        TimePickerDialog(
                                            context,
                                            { _, h, m ->
                                                timeOut = String.format(Locale.US, "%02d:%02d", h, m)
                                            },
                                            t.hour,
                                            t.minute,
                                            false
                                        ).show()
                                    }
                                    .padding(horizontal = 10.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(formatTime12h(timeOut), fontSize = 12.sp, color = Color(0xFF111827))
                                Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(15.dp))
                            }
                        }
                    }

                    // Technical Staff multi-select
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Technical Staff", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                            if (selectedUserIds.isNotEmpty()) {
                                Text(
                                    "${selectedUserIds.size} selected",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = CrestGreen
                                )
                            }
                        }
                        val selectedStaffNames = selectedUserIds.mapNotNull { staffByUid[it]?.displayName }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                .clickable { showStaffPicker = true }
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Group, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                                Text(
                                    text = if (selectedStaffNames.isNotEmpty()) {
                                        selectedStaffNames.joinToString(", ")
                                    } else {
                                        "Select technical staff"
                                    },
                                    fontSize = 12.sp,
                                    color = if (selectedStaffNames.isEmpty()) Color(0xFF9CA3AF) else Color(0xFF111827),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = Color.Gray)
                        }
                    }

                    HorizontalDivider(color = Color(0xFFE5E7EB))

                    // TASKS header
                    Text(
                        text = "TASKS",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CrestForest
                    )

                    if (project.workScopes.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xFFFEF3C7))
                                .padding(10.dp)
                        ) {
                            Text(
                                text = "This project has no work scopes/tasks defined yet.",
                                fontSize = 12.sp,
                                color = Color(0xFF92400E)
                            )
                        }
                    }

                    // Task rows
                    rows.forEachIndexed { index, row ->
                        val selectedScope = project.workScopes.firstOrNull { it.id == row.workScopeId }
                        val selectedTask = allTasksById[row.taskId]

                        val otherEntriesInFormTotal = rows
                            .filter { it.localId != row.localId && it.taskId == row.taskId && it.logStatus == "Complete" }
                            .sumOf { it.quantityDoneText.toIntOrNull() ?: 0 }

                        val totalQty = selectedTask?.quantity
                        val alreadyDone = selectedTask?.quantityDone ?: 0
                        val remainQty = if (totalQty != null) {
                            (totalQty - alreadyDone - otherEntriesInFormTotal).coerceAtLeast(0)
                        } else {
                            0
                        }

                        val otherSelectedTaskIds = rows
                            .filter { it.localId != row.localId && !it.showAgainInList && it.taskId.isNotBlank() }
                            .map { it.taskId }
                            .toSet()

                        val availableTasks = (selectedScope?.tasks ?: emptyList())
                            .filter { t -> !otherSelectedTaskIds.contains(t.id) && !t.status.equals("Done", ignoreCase = true) }

                        var scopeMenuExpanded by remember(row.localId) { mutableStateOf(false) }
                        var taskMenuExpanded by remember(row.localId) { mutableStateOf(false) }
                        var statusMenuExpanded by remember(row.localId) { mutableStateOf(false) }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(12.dp))
                                .background(Color(0xFFFAFAFA))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Task #${index + 1}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestGreen
                                )
                                IconButton(
                                    onClick = {
                                        if (rows.size > 1) {
                                            rows = rows.filterNot { it.localId == row.localId }
                                        }
                                    },
                                    enabled = rows.size > 1,
                                    modifier = Modifier.size(26.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Delete,
                                        contentDescription = "Remove row",
                                        tint = if (rows.size > 1) Color(0xFFDC2626) else Color(0xFFD1D5DB),
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }

                            // SCOPE dropdown
                            Box(modifier = Modifier.fillMaxWidth()) {
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("SCOPE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(8.dp))
                                            .background(Color.White)
                                            .clickable { scopeMenuExpanded = true }
                                            .padding(horizontal = 10.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = selectedScope?.name ?: "Scope",
                                            fontSize = 12.sp,
                                            color = if (selectedScope == null) Color(0xFF9CA3AF) else Color(0xFF111827),
                                            modifier = Modifier.weight(1f),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(18.dp))
                                    }
                                }
                                DropdownMenu(
                                    expanded = scopeMenuExpanded,
                                    onDismissRequest = { scopeMenuExpanded = false }
                                ) {
                                    project.workScopes.forEach { ws ->
                                        DropdownMenuItem(
                                            text = { Text(ws.name, fontSize = 12.sp) },
                                            onClick = {
                                                scopeMenuExpanded = false
                                                rows = rows.map {
                                                    if (it.localId == row.localId) {
                                                        it.copy(
                                                            workScopeId = ws.id,
                                                            taskId = "",
                                                            quantityDoneText = "0",
                                                            logStatus = "Complete",
                                                            showAgainInList = false,
                                                            hasNote = false,
                                                            note = ""
                                                        )
                                                    } else it
                                                }
                                            }
                                        )
                                    }
                                }
                            }

                            // TASK dropdown
                            Box(modifier = Modifier.fillMaxWidth()) {
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("TASK", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(8.dp))
                                            .background(if (selectedScope != null) Color.White else Color(0xFFF3F4F6))
                                            .then(
                                                if (selectedScope != null) Modifier.clickable { taskMenuExpanded = true } else Modifier
                                            )
                                            .padding(horizontal = 10.dp, vertical = 9.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = selectedTask?.name ?: "Task",
                                            fontSize = 12.sp,
                                            color = if (selectedTask == null) Color(0xFF9CA3AF) else Color(0xFF111827),
                                            modifier = Modifier.weight(1f),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(18.dp))
                                    }
                                }
                                DropdownMenu(
                                    expanded = taskMenuExpanded,
                                    onDismissRequest = { taskMenuExpanded = false }
                                ) {
                                    if (availableTasks.isEmpty()) {
                                        DropdownMenuItem(
                                            text = { Text("No open tasks in this scope", fontSize = 12.sp, color = Color.Gray) },
                                            onClick = { taskMenuExpanded = false }
                                        )
                                    } else {
                                        availableTasks.forEach { task ->
                                            DropdownMenuItem(
                                                text = { Text(task.name, fontSize = 12.sp) },
                                                onClick = {
                                                    taskMenuExpanded = false
                                                    rows = rows.map {
                                                        if (it.localId == row.localId) {
                                                            it.copy(
                                                                taskId = task.id,
                                                                quantityDoneText = "0",
                                                                logStatus = "Complete",
                                                                showAgainInList = false,
                                                                hasNote = false,
                                                                note = ""
                                                            )
                                                        } else it
                                                    }
                                                }
                                            )
                                        }
                                    }
                                }
                            }

                            // TOTAL / REMAIN / QTY DONE row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.Bottom
                            ) {
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("TOTAL", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .border(BorderStroke(1.dp, Color(0xFFE5E7EB)), RoundedCornerShape(8.dp))
                                            .background(Color(0xFFF3F4F6))
                                            .padding(vertical = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = totalQty?.toString() ?: "-",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF374151)
                                        )
                                    }
                                }

                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("REMAIN", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .border(BorderStroke(1.dp, Color(0xFFD1FAE5)), RoundedCornerShape(8.dp))
                                            .background(CrestMintBg)
                                            .padding(vertical = 10.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = remainQty.toString(),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = CrestForest
                                        )
                                    }
                                }

                                Column(modifier = Modifier.weight(1.2f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("QTY DONE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(
                                        value = row.quantityDoneText,
                                        onValueChange = { raw ->
                                            val digits = raw.filter { it.isDigit() }
                                            val parsed = digits.toIntOrNull()
                                            val clamped = if (parsed != null && totalQty != null && row.logStatus == "Complete" && parsed > remainQty) {
                                                remainQty.toString()
                                            } else {
                                                digits
                                            }
                                            rows = rows.map {
                                                if (it.localId == row.localId) it.copy(quantityDoneText = clamped) else it
                                            }
                                        },
                                        enabled = row.taskId.isNotBlank(),
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(8.dp)
                                    )
                                }
                            }

                            // LOG STATUS + REPEAT + ADD NOTE row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                // LOG STATUS
                                Box(modifier = Modifier.weight(1.3f)) {
                                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text("LOG STATUS", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(8.dp))
                                                .background(if (row.taskId.isNotBlank()) Color.White else Color(0xFFF3F4F6))
                                                .then(
                                                    if (row.taskId.isNotBlank()) Modifier.clickable { statusMenuExpanded = true } else Modifier
                                                )
                                                .padding(horizontal = 8.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(row.logStatus, fontSize = 12.sp, color = Color(0xFF111827))
                                            Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                    DropdownMenu(
                                        expanded = statusMenuExpanded,
                                        onDismissRequest = { statusMenuExpanded = false }
                                    ) {
                                        listOf("Complete", "Incomplete").forEach { st ->
                                            DropdownMenuItem(
                                                text = { Text(st, fontSize = 12.sp) },
                                                onClick = {
                                                    statusMenuExpanded = false
                                                    rows = rows.map {
                                                        if (it.localId == row.localId) {
                                                            val curQty = it.quantityDoneText.toIntOrNull() ?: 0
                                                            val nextQty = if (st == "Complete" && totalQty != null && curQty > remainQty) {
                                                                remainQty.toString()
                                                            } else it.quantityDoneText
                                                            it.copy(logStatus = st, quantityDoneText = nextQty)
                                                        } else it
                                                    }
                                                }
                                            )
                                        }
                                    }
                                }

                                // REPEAT checkbox
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier.weight(0.75f)
                                ) {
                                    Text("REPEAT", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                                    Checkbox(
                                        checked = row.showAgainInList,
                                        enabled = row.taskId.isNotBlank(),
                                        onCheckedChange = { checked ->
                                            rows = rows.map {
                                                if (it.localId == row.localId) it.copy(showAgainInList = checked) else it
                                            }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                                    )
                                }

                                // ADD NOTE checkbox
                                Column(
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    modifier = Modifier.weight(0.85f)
                                ) {
                                    Text("ADD NOTE", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                                    Checkbox(
                                        checked = row.hasNote,
                                        enabled = row.taskId.isNotBlank(),
                                        onCheckedChange = { checked ->
                                            rows = rows.map {
                                                if (it.localId == row.localId) {
                                                    it.copy(hasNote = checked, note = if (checked) it.note else "")
                                                } else it
                                            }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                                    )
                                }
                            }

                            if (row.hasNote) {
                                OutlinedTextField(
                                    value = row.note,
                                    onValueChange = { txt ->
                                        rows = rows.map {
                                            if (it.localId == row.localId) it.copy(note = txt) else it
                                        }
                                    },
                                    placeholder = { Text("Add a specific note for this work entry...", fontSize = 12.sp) },
                                    singleLine = false,
                                    minLines = 2,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(8.dp)
                                )
                            }
                        }
                    }

                    // + Add Another Task Row button
                    OutlinedButton(
                        onClick = {
                            rows = rows + DailyTaskRowState(localId = "row-${System.currentTimeMillis()}-${rows.size}")
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.dp, CrestGreen.copy(alpha = 0.5f))
                    ) {
                        Icon(Icons.Default.AddCircleOutline, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text("Add Another Task Row", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                    }

                    if (!validationError.isNullOrBlank()) {
                        Text(
                            text = validationError!!,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFFDC2626)
                        )
                    }
                }

                // Footer buttons
                HorizontalDivider(color = Color(0xFFE5E7EB))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(onClick = onDismiss) {
                        Text("Cancel")
                    }
                    Spacer(modifier = Modifier.size(8.dp))
                    Button(
                        enabled = !isBusy,
                        onClick = {
                            if (selectedUserIds.isEmpty()) {
                                validationError = "Please select at least one technical staff member."
                                return@Button
                            }
                            if (rows.any { it.workScopeId.isBlank() || it.taskId.isBlank() }) {
                                validationError = "Please select Scope and Task for every row."
                                return@Button
                            }
                            validationError = null
                            val selectedStaff = selectedUserIds.mapNotNull { uid -> staffByUid[uid] }
                            val entries = rows.map { r ->
                                DailyTaskLogEntry(
                                    workScopeId = r.workScopeId,
                                    taskId = r.taskId,
                                    quantityDone = r.quantityDoneText.toIntOrNull() ?: 0,
                                    logStatus = r.logStatus,
                                    showAgainInList = r.showAgainInList,
                                    note = if (r.hasNote && r.note.isNotBlank()) r.note.trim() else null
                                )
                            }
                            onSubmit(date, timeIn, timeOut, hours, selectedStaff, entries)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = CrestGreen),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("Create Log", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }

    // Technical Staff Multi-Select Picker Dialog
    if (showStaffPicker) {
        val allSelectableStaff = remember(staffUsers, currentUser) {
            val list = staffUsers.toMutableList()
            val isAdmin = currentUser.role.equals("admin", true) || currentUser.role.equals("administrator", true)
            if (!isAdmin && list.none { it.uid == currentUser.uid }) {
                list.add(0, StaffUser(currentUser.uid, currentUser.displayName, currentUser.email, currentUser.role))
            }
            list
        }
        val filteredStaff = remember(allSelectableStaff, staffSearch) {
            if (staffSearch.isBlank()) allSelectableStaff
            else allSelectableStaff.filter {
                it.displayName.contains(staffSearch, ignoreCase = true) ||
                    it.email.contains(staffSearch, ignoreCase = true)
            }
        }

        CrestModalDialog(
            title = "Select Technical Staff",
            subtitle = "${selectedUserIds.size} selected",
            onDismiss = { showStaffPicker = false },
            scrollable = false,
            footer = {
                Button(
                    onClick = { showStaffPicker = false },
                    modifier = Modifier.fillMaxWidth().height(42.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = CrestForest)
                ) {
                    Text("Done", fontWeight = FontWeight.Bold)
                }
            }
        ) {
                    OutlinedTextField(
                        value = staffSearch,
                        onValueChange = { staffSearch = it },
                        placeholder = { Text("Search staff...", fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp)
                    )
                    if (filteredStaff.isEmpty()) {
                        Text("No technical staff found.", fontSize = 12.sp, color = Color.Gray)
                    } else {
                        Column(
                            modifier = Modifier
                                .heightIn(max = 260.dp)
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            filteredStaff.forEach { staff ->
                                val checked = selectedUserIds.contains(staff.uid)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (checked) CrestMintBg else Color.Transparent)
                                        .clickable {
                                            selectedUserIds = if (checked) {
                                                selectedUserIds.filterNot { it == staff.uid }
                                            } else {
                                                selectedUserIds + staff.uid
                                            }
                                        }
                                        .padding(horizontal = 4.dp, vertical = 2.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Checkbox(
                                        checked = checked,
                                        onCheckedChange = { isChecked ->
                                            selectedUserIds = if (isChecked) {
                                                if (selectedUserIds.contains(staff.uid)) selectedUserIds else selectedUserIds + staff.uid
                                            } else {
                                                selectedUserIds.filterNot { it == staff.uid }
                                            }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                                    )
                                    Column {
                                        Text(staff.displayName, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF111827))
                                        if (staff.email.isNotBlank() && staff.email != staff.displayName) {
                                            Text(staff.email, fontSize = 11.sp, color = Color.Gray)
                                        }
                                    }
                                }
                            }
                        }
                    }
        }
    }
}

private fun parseLocalTimeOrDefault(raw: String, defH: Int, defM: Int): LocalTime {
    val parts = raw.split(":")
    val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: defH
    val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: defM
    return LocalTime.of(h, m)
}

private fun calculateDailyHours(timeIn: String, timeOut: String): Double {
    val start = parseLocalTimeOrDefault(timeIn, 9, 0)
    val end = parseLocalTimeOrDefault(timeOut, 17, 0)
    val startMin = start.hour * 60 + start.minute
    var endMin = end.hour * 60 + end.minute
    if (endMin <= startMin) endMin += 24 * 60
    val hrs = (endMin - startMin) / 60.0
    return (hrs * 100.0).roundToInt() / 100.0
}

private fun formatHoursHHMM(hours: Double): String {
    val totalMinutes = (hours * 60.0).roundToInt().coerceAtLeast(0)
    val h = totalMinutes / 60
    val m = totalMinutes % 60
    return String.format(Locale.US, "%02d:%02d", h, m)
}

private fun formatTime12h(raw: String): String {
    val t = parseLocalTimeOrDefault(raw, 9, 0)
    return t.format(DateTimeFormatter.ofPattern("hh:mm a", Locale.US))
}

private fun formatDateDDMMYYYY(raw: String): String {
    return runCatching {
        LocalDate.parse(raw).format(DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.US))
    }.getOrElse { raw }
}
