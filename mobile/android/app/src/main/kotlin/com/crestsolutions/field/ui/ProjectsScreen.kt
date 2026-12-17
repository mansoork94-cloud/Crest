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
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.material.icons.filled.Assignment
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckBox
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.StickyNote2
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
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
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
    val quantityDoneText: String = "",
    val logStatus: String = "Complete",
    val showAgainInList: Boolean = false,
    val hasNote: Boolean = false,
    val note: String = ""
)

private data class DailyTaskScopeSection(
    val key: String,
    val scopeId: String,
    val scopeName: String,
    val rows: List<DailyTaskRowState>
)

private fun isProjectStaffRole(role: String): Boolean {
    val normalized = role.lowercase(Locale.US)
        .replace(Regex("[-_]+"), " ")
        .replace(Regex("\\s+"), " ")
        .trim()
    return normalized == "project staff"
}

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

@OptIn(ExperimentalLayoutApi::class)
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
    val deepForest = Color(0xFF1D442D)
    val midForest = Color(0xFF2B5E40)
    val lightForest = Color(0xFF52946C)
    val softInputBg = Color(0xFFF8FBF9)
    val softInputBorder = Color(0xFFA7F3D0)
    val emeraldBorder = Color(0xFFC7E6D3)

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
    var quickPickScopeId by remember(project.id) { mutableStateOf("") }
    var quickPickSearch by remember(project.id) { mutableStateOf("") }
    var quickPickTaskIds by remember(project.id) { mutableStateOf<Set<String>>(emptySet()) }
    var showAddScopePicker by remember(project.id) { mutableStateOf(false) }
    var validationError by remember(project.id) { mutableStateOf<String?>(null) }

    val hours = remember(timeIn, timeOut) { calculateDailyHours(timeIn, timeOut) }
    val allTasksById = remember(project.workScopes) {
        project.workScopes.flatMap { it.tasks }.associateBy { it.id }
    }
    val taskToScopeMap = remember(project.workScopes) {
        buildMap<String, Pair<String, String>> {
            project.workScopes.forEach { ws ->
                ws.tasks.forEach { t ->
                    put(t.id, ws.id to ws.name)
                }
            }
        }
    }
    val staffByUid = remember(staffUsers, currentUser) {
        val map = staffUsers.associateBy { it.uid }.toMutableMap()
        if (!map.containsKey(currentUser.uid)) {
            map[currentUser.uid] = StaffUser(currentUser.uid, currentUser.displayName, currentUser.email, currentUser.role)
        }
        map
    }
    val projectStaffOnly = remember(staffUsers, currentUser) {
        val list = staffUsers.filter { isProjectStaffRole(it.role) }.toMutableList()
        if (isProjectStaffRole(currentUser.role) && list.none { it.uid == currentUser.uid }) {
            list.add(0, StaffUser(currentUser.uid, currentUser.displayName, currentUser.email, currentUser.role))
        }
        list.sortedBy { it.displayName.lowercase(Locale.US) }
    }

    fun getTaskRemainingQty(
        task: ProjectTaskItem?,
        excludeLocalId: String? = null,
        taskList: List<DailyTaskRowState> = rows
    ): Int {
        if (task == null) return 0
        val total = task.quantity ?: 0
        val doneOutside = task.quantityDone ?: 0
        val otherInForm = taskList
            .filter { it.localId != excludeLocalId && it.taskId == task.id && it.logStatus == "Complete" }
            .sumOf { it.quantityDoneText.toIntOrNull() ?: 0 }
        return (total - doneOutside - otherInForm).coerceAtLeast(0)
    }

    val selectedLockedTaskIds = remember(rows) {
        rows.filter { !it.showAgainInList && it.taskId.isNotBlank() }.map { it.taskId }.toSet()
    }
    val scopeOpenTasks = remember(project.workScopes, selectedLockedTaskIds) {
        project.workScopes.map { ws ->
            ws to ws.tasks.filter { !it.status.equals("Done", ignoreCase = true) && !selectedLockedTaskIds.contains(it.id) }
        }
    }
    val allOpenTasks = remember(scopeOpenTasks) {
        scopeOpenTasks.flatMap { (ws, tasks) -> tasks.map { Triple(ws.id, ws.name, it) } }
    }
    val activeQuickScope = remember(scopeOpenTasks, quickPickScopeId) {
        if (quickPickScopeId.isBlank() || quickPickScopeId == "ALL") null
        else scopeOpenTasks.firstOrNull { it.first.id == quickPickScopeId }
    }
    val filteredQuickPickTasks = remember(quickPickScopeId, activeQuickScope, allOpenTasks, quickPickSearch) {
        if (quickPickScopeId.isBlank()) {
            emptyList()
        } else {
            val base = if (quickPickScopeId == "ALL") {
                allOpenTasks
            } else {
                val (ws, tasks) = activeQuickScope ?: return@remember emptyList()
                tasks.map { Triple(ws.id, ws.name, it) }
            }
            val q = quickPickSearch.trim().lowercase(Locale.US)
            if (q.isBlank()) base
            else base.filter { (_, scopeName, task) ->
                task.name.lowercase(Locale.US).contains(q) || scopeName.lowercase(Locale.US).contains(q)
            }
        }
    }

    val groupedSections = remember(rows, project.workScopes) {
        val order = mutableListOf<String>()
        val map = linkedMapOf<String, MutableList<DailyTaskRowState>>()
        rows.forEach { r ->
            val key = r.workScopeId.ifBlank { "__unassigned__" }
            if (!map.containsKey(key)) {
                order.add(key)
                map[key] = mutableListOf()
            }
            map[key]!!.add(r)
        }
        order.map { key ->
            val scopeId = if (key == "__unassigned__") "" else key
            val scopeName = project.workScopes.firstOrNull { it.id == scopeId }?.name ?: "Choose Scope..."
            DailyTaskScopeSection(key = key, scopeId = scopeId, scopeName = scopeName, rows = map[key]!!)
        }
    }
    val activeScopeIds = remember(rows) { rows.map { it.workScopeId }.filter { it.isNotBlank() }.toSet() }
    val addedTaskCount = remember(rows) { rows.count { it.taskId.isNotBlank() } }

    fun bulkAddTasks(scopeId: String, taskIds: Collection<String>) {
        if (taskIds.isEmpty()) return
        val cleaned = rows.filter { it.taskId.isNotBlank() }.toMutableList()
        val now = System.currentTimeMillis()
        taskIds.forEachIndexed { idx, tid ->
            val taskObj = allTasksById[tid] ?: return@forEachIndexed
            val resolvedScopeId = if (scopeId == "ALL") (taskToScopeMap[tid]?.first ?: "") else scopeId
            if (resolvedScopeId.isBlank()) return@forEachIndexed
            val remain = getTaskRemainingQty(taskObj, null, cleaned)
            cleaned.add(
                DailyTaskRowState(
                    localId = "row-$now-$idx-${cleaned.size}",
                    workScopeId = resolvedScopeId,
                    taskId = tid,
                    quantityDoneText = if (remain > 0) remain.toString() else "",
                    logStatus = "Complete"
                )
            )
        }
        if (cleaned.isNotEmpty()) rows = cleaned
        quickPickTaskIds = emptySet()
        quickPickSearch = ""
    }

    fun fillAllRemaining() {
        val next = rows.toMutableList()
        for (i in next.indices) {
            val row = next[i]
            if (row.taskId.isBlank()) continue
            val taskObj = allTasksById[row.taskId] ?: continue
            val remain = getTaskRemainingQty(taskObj, row.localId, next)
            next[i] = row.copy(
                quantityDoneText = if (remain > 0) remain.toString() else "",
                logStatus = "Complete"
            )
        }
        rows = next
    }

    fun addTaskToScope(scopeId: String) {
        rows = rows + DailyTaskRowState(
            localId = "row-${System.currentTimeMillis()}-${rows.size}",
            workScopeId = scopeId
        )
    }

    fun addScopeGroup(scopeId: String) {
        val cleaned = rows.filter { it.taskId.isNotBlank() || it.workScopeId.isNotBlank() }
        rows = cleaned + DailyTaskRowState(
            localId = "row-${System.currentTimeMillis()}-${cleaned.size}",
            workScopeId = scopeId
        )
        showAddScopePicker = false
    }

    fun changeScopeGroup(oldScopeId: String, newScopeId: String) {
        rows = rows.map { r ->
            if (r.workScopeId == oldScopeId) {
                r.copy(
                    workScopeId = newScopeId,
                    taskId = "",
                    quantityDoneText = "",
                    logStatus = "Complete",
                    showAgainInList = false,
                    hasNote = false,
                    note = ""
                )
            } else r
        }
    }

    fun removeScopeGroup(scopeId: String) {
        val remaining = rows.filterNot { it.workScopeId == scopeId }
        rows = remaining.ifEmpty {
            listOf(DailyTaskRowState(localId = "row-${System.currentTimeMillis()}"))
        }
    }

    CrestModalDialog(
        title = "Daily Task Entry",
        subtitle = project.name,
        icon = Icons.Default.Assignment,
        onDismiss = onDismiss,
        headerGradient = listOf(deepForest, midForest, lightForest),
        maxBodyHeight = 580.dp,
        footer = {
            CrestDialogFooter(
                confirmText = if (isBusy) "Saving..." else "Create Log",
                confirmEnabled = !isBusy,
                confirmColor = deepForest,
                confirmIcon = Icons.Default.Send,
                onCancel = onDismiss,
                onConfirm = {
                    if (selectedUserIds.isEmpty()) {
                        validationError = "Please select at least one technical staff member."
                        return@CrestDialogFooter
                    }
                    if (rows.any { it.workScopeId.isBlank() || it.taskId.isBlank() }) {
                        validationError = "Please select Scope and Task for every row."
                        return@CrestDialogFooter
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
                }
            )
        }
    ) {
        // Date / Time In / Time Out + Duration Pill
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Column(modifier = Modifier.weight(1.15f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Date", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = CrestForest)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(softInputBg)
                            .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(12.dp))
                            .clickable {
                                val d = runCatching { LocalDate.parse(date) }.getOrElse { LocalDate.now() }
                                DatePickerDialog(
                                    context,
                                    { _, y, m, day -> date = LocalDate.of(y, m + 1, day).toString() },
                                    d.year,
                                    d.monthValue - 1,
                                    d.dayOfMonth
                                ).show()
                            }
                            .padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = formatDateDDMMYYYY(date),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFF111827),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Icon(Icons.Default.CalendarToday, contentDescription = null, tint = CrestForest, modifier = Modifier.size(13.dp))
                    }
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Time In", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = CrestForest)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(softInputBg)
                            .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(12.dp))
                            .clickable {
                                val t = parseLocalTimeOrDefault(timeIn, 9, 0)
                                TimePickerDialog(
                                    context,
                                    { _, h, m -> timeIn = String.format(Locale.US, "%02d:%02d", h, m) },
                                    t.hour,
                                    t.minute,
                                    false
                                ).show()
                            }
                            .padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = formatTime12h(timeIn),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFF111827),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestForest, modifier = Modifier.size(13.dp))
                    }
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Time Out", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = CrestForest)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(softInputBg)
                            .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(12.dp))
                            .clickable {
                                val t = parseLocalTimeOrDefault(timeOut, 17, 0)
                                TimePickerDialog(
                                    context,
                                    { _, h, m -> timeOut = String.format(Locale.US, "%02d:%02d", h, m) },
                                    t.hour,
                                    t.minute,
                                    false
                                ).show()
                            }
                            .padding(horizontal = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = formatTime12h(timeOut),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFF111827),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestForest, modifier = Modifier.size(13.dp))
                    }
                }
            }

            // Duration pill
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(CrestMintBg)
                    .padding(horizontal = 10.dp, vertical = 5.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestForest, modifier = Modifier.size(13.dp))
                Text(
                    text = "Duration: ${formatHoursHHMM(hours)} hrs",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = deepForest
                )
            }
        }

        // Technical Staff with removable chips
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text("Technical Staff", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF6B7280))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 42.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White)
                    .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                    .clickable { showStaffPicker = true }
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                if (selectedUserIds.isEmpty()) {
                    Text(
                        text = "Select technical staff",
                        fontSize = 12.sp,
                        color = Color(0xFF9CA3AF),
                        modifier = Modifier.weight(1f)
                    )
                } else {
                    FlowRow(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        selectedUserIds.forEach { uid ->
                            val label = staffByUid[uid]?.displayName ?: uid
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(Color(0xFFECFDF5))
                                    .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(7.dp))
                                    .padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = label,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = CrestForest,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Icon(
                                    imageVector = Icons.Default.Close,
                                    contentDescription = "Remove $label",
                                    tint = CrestForest,
                                    modifier = Modifier
                                        .size(13.dp)
                                        .clickable { selectedUserIds = selectedUserIds.filterNot { it == uid } }
                                )
                            }
                        }
                    }
                }
                Icon(
                    imageVector = Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = Color(0xFF6B7280),
                    modifier = Modifier
                        .padding(start = 6.dp)
                        .size(18.dp)
                )
            }
        }

        // TASKS Header + count badge + Fill All Remaining
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "TASKS",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF111827),
                    letterSpacing = 0.5.sp
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color(0xFFECFDF5))
                        .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(20.dp))
                        .padding(horizontal = 8.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = "$addedTaskCount added",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = CrestForest
                    )
                }
            }

            if (addedTaskCount > 0) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(8.dp))
                        .background(Color.White)
                        .clickable { fillAllRemaining() }
                        .padding(horizontal = 8.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                    Text("Fill Remaining", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                }
            }
        }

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

        // Quick Pick Bar (unselected by default)
        if (allOpenTasks.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color(0xFFF6FBF8))
                    .border(BorderStroke(1.dp, emeraldBorder.copy(alpha = 0.85f)), RoundedCornerShape(12.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    itemVerticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.padding(end = 2.dp)
                    ) {
                        Icon(Icons.Default.Checklist, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(15.dp))
                        Text(
                            text = "QUICK PICK:",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = CrestForest,
                            letterSpacing = 0.4.sp
                        )
                    }

                    val allActive = quickPickScopeId == "ALL"
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (allActive) deepForest else Color.White)
                            .border(
                                BorderStroke(1.dp, if (allActive) deepForest else Color(0xFFE5E7EB)),
                                RoundedCornerShape(8.dp)
                            )
                            .clickable {
                                quickPickScopeId = if (allActive) "" else "ALL"
                                quickPickTaskIds = emptySet()
                                quickPickSearch = ""
                            }
                            .padding(horizontal = 9.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Text(
                            text = "All Scopes",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (allActive) Color.White else Color(0xFF1F2937)
                        )
                        Box(
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(if (allActive) Color.White.copy(alpha = 0.2f) else CrestMintBg)
                                .padding(horizontal = 5.dp, vertical = 1.dp)
                        ) {
                            Text(
                                text = allOpenTasks.size.toString(),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (allActive) Color.White else CrestForest
                            )
                        }
                    }

                    scopeOpenTasks.filter { it.second.isNotEmpty() }.forEach { (ws, openList) ->
                        val active = quickPickScopeId == ws.id
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) deepForest else Color.White)
                                .border(
                                    BorderStroke(1.dp, if (active) deepForest else Color(0xFFE5E7EB)),
                                    RoundedCornerShape(8.dp)
                                )
                                .clickable {
                                    quickPickScopeId = if (active) "" else ws.id
                                    quickPickTaskIds = emptySet()
                                    quickPickSearch = ""
                                }
                                .padding(horizontal = 9.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Text(
                                text = ws.name,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (active) Color.White else Color(0xFF1F2937),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Box(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(if (active) Color.White.copy(alpha = 0.2f) else CrestMintBg)
                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                            ) {
                                Text(
                                    text = openList.size.toString(),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (active) Color.White else CrestForest
                                )
                            }
                        }
                    }
                }

                // Expanded Quick Pick panel (stays open after adding)
                AnimatedVisibility(visible = quickPickScopeId.isNotBlank()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color.White)
                            .border(BorderStroke(1.dp, Color(0xFFD1FAE5)), RoundedCornerShape(10.dp))
                            .padding(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = quickPickSearch,
                            onValueChange = { quickPickSearch = it },
                            placeholder = {
                                Text(
                                    text = activeQuickScope?.first?.name?.let { "Search $it tasks..." }
                                        ?: "Search tasks across all scopes...",
                                    fontSize = 11.sp
                                )
                            },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            singleLine = true,
                            textStyle = TextStyle(fontSize = 12.sp),
                            shape = RoundedCornerShape(10.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                unfocusedContainerColor = softInputBg,
                                focusedContainerColor = softInputBg,
                                unfocusedBorderColor = emeraldBorder,
                                focusedBorderColor = CrestForest
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )

                        val allVisibleIds = filteredQuickPickTasks.map { it.third.id }.toSet()
                        val allChecked = allVisibleIds.isNotEmpty() && allVisibleIds.all { quickPickTaskIds.contains(it) }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    quickPickTaskIds = if (allChecked) emptySet() else allVisibleIds
                                },
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                border = BorderStroke(1.dp, Color(0xFFD1D5DB)),
                                modifier = Modifier.height(32.dp)
                            ) {
                                Icon(Icons.Default.CheckBox, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (allChecked) "Unselect All" else "Select All (${filteredQuickPickTasks.size})",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color(0xFF374151)
                                )
                            }

                            Button(
                                onClick = { bulkAddTasks(quickPickScopeId, quickPickTaskIds) },
                                enabled = quickPickTaskIds.isNotEmpty(),
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(32.dp)
                            ) {
                                Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(13.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Add Selected (${quickPickTaskIds.size})", fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }

                            IconButton(
                                onClick = {
                                    quickPickScopeId = ""
                                    quickPickTaskIds = emptySet()
                                    quickPickSearch = ""
                                },
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(Icons.Default.Close, contentDescription = "Close quick pick", tint = Color.Gray, modifier = Modifier.size(16.dp))
                            }
                        }

                        if (filteredQuickPickTasks.isEmpty()) {
                            Text(
                                text = "No matching open tasks.",
                                fontSize = 11.sp,
                                color = Color.Gray,
                                modifier = Modifier.padding(vertical = 6.dp, horizontal = 4.dp)
                            )
                        } else {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 180.dp)
                                    .verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                filteredQuickPickTasks.forEach { (_, scopeName, task) ->
                                    val checked = quickPickTaskIds.contains(task.id)
                                    val rem = getTaskRemainingQty(task)
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (checked) Color(0xFFECFDF5) else Color.White)
                                            .border(
                                                BorderStroke(1.dp, if (checked) Color(0xFF34D399) else Color(0xFFF3F4F6)),
                                                RoundedCornerShape(8.dp)
                                            )
                                            .clickable {
                                                quickPickTaskIds = if (checked) quickPickTaskIds - task.id else quickPickTaskIds + task.id
                                            }
                                            .padding(horizontal = 8.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Checkbox(
                                            checked = checked,
                                            onCheckedChange = null,
                                            colors = CheckboxDefaults.colors(checkedColor = deepForest),
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = task.name,
                                                fontSize = 11.sp,
                                                fontWeight = if (checked) FontWeight.Bold else FontWeight.Medium,
                                                color = if (checked) deepForest else Color(0xFF1F2937),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            if (quickPickScopeId == "ALL") {
                                                Text(
                                                    text = scopeName.uppercase(Locale.US),
                                                    fontSize = 9.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = CrestForest.copy(alpha = 0.75f),
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(Color(0xFFD1FAE5).copy(alpha = 0.7f))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = "Rem: $rem",
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = CrestForest
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Grouped Scope Cards (Scope selected ONCE per card)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            groupedSections.forEach { section ->
                val sectionTaskCount = section.rows.count { it.taskId.isNotBlank() }
                val sectionQtyTotal = section.rows.sumOf { it.quantityDoneText.toIntOrNull() ?: 0 }
                val canRemoveSection = groupedSections.size > 1 || section.scopeId.isNotBlank()
                val remainingInScopeList = if (section.scopeId.isNotBlank()) {
                    scopeOpenTasks.firstOrNull { it.first.id == section.scopeId }?.second ?: emptyList()
                } else emptyList()

                var scopeHeaderMenuExpanded by remember(section.key) { mutableStateOf(false) }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(12.dp))
                        .background(Color.White)
                ) {
                    // Scope Card Header
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(CrestMintBg)
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(deepForest),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.Folder, contentDescription = null, tint = Color.White, modifier = Modifier.size(15.dp))
                            }

                            Box(modifier = Modifier.weight(1f)) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(34.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(Color.White)
                                        .border(BorderStroke(1.dp, Color(0xFF9ED4B4)), RoundedCornerShape(8.dp))
                                        .clickable { scopeHeaderMenuExpanded = true }
                                        .padding(horizontal = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = section.scopeName,
                                        fontSize = 12.sp,
                                        fontWeight = if (section.scopeId.isNotBlank()) FontWeight.ExtraBold else FontWeight.SemiBold,
                                        color = if (section.scopeId.isNotBlank()) deepForest else Color(0xFF4B5563),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Icon(Icons.Default.KeyboardArrowDown, contentDescription = null, tint = Color(0xFF6B7280), modifier = Modifier.size(16.dp))
                                }

                                DropdownMenu(
                                    expanded = scopeHeaderMenuExpanded,
                                    onDismissRequest = { scopeHeaderMenuExpanded = false },
                                    modifier = Modifier
                                        .background(Color.White)
                                        .heightIn(max = 260.dp)
                                ) {
                                    project.workScopes.forEach { ws ->
                                        val usedElsewhere = ws.id != section.scopeId && activeScopeIds.contains(ws.id)
                                        val isCurrent = ws.id == section.scopeId
                                        DropdownMenuItem(
                                            text = {
                                                Text(
                                                    text = ws.name + if (usedElsewhere) " (added below)" else "",
                                                    fontSize = 12.sp,
                                                    fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.SemiBold,
                                                    color = when {
                                                        usedElsewhere -> Color(0xFF9CA3AF)
                                                        isCurrent -> deepForest
                                                        else -> Color(0xFF1F2937)
                                                    }
                                                )
                                            },
                                            enabled = !usedElsewhere,
                                            modifier = Modifier.background(if (isCurrent) CrestMintBg else Color.Transparent),
                                            onClick = {
                                                scopeHeaderMenuExpanded = false
                                                changeScopeGroup(section.scopeId, ws.id)
                                            }
                                        )
                                    }
                                }
                            }

                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(Color.White)
                                    .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(20.dp))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = buildString {
                                        append("$sectionTaskCount ${if (sectionTaskCount == 1) "task" else "tasks"}")
                                        if (sectionQtyTotal > 0) append(" • $sectionQtyTotal qty")
                                    },
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestForest,
                                    maxLines = 1
                                )
                            }

                            if (canRemoveSection) {
                                IconButton(
                                    onClick = { removeScopeGroup(section.scopeId) },
                                    modifier = Modifier.size(26.dp)
                                ) {
                                    Icon(Icons.Default.Delete, contentDescription = "Remove scope", tint = Color(0xFFEF4444), modifier = Modifier.size(16.dp))
                                }
                            }
                        }

                        if (section.scopeId.isNotBlank()) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.End),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (remainingInScopeList.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(7.dp))
                                            .background(Color.White)
                                            .border(BorderStroke(1.dp, Color(0xFF9ED4B4)), RoundedCornerShape(7.dp))
                                            .clickable {
                                                bulkAddTasks(section.scopeId, remainingInScopeList.map { it.id })
                                            }
                                            .padding(horizontal = 8.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.Default.CheckBox, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(12.dp))
                                        Text("Add All (${remainingInScopeList.size})", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                                    }
                                }
                                Row(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(7.dp))
                                        .background(CrestGreen)
                                        .clickable { addTaskToScope(section.scopeId) }
                                        .padding(horizontal = 9.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Icon(Icons.Default.AddCircleOutline, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                                    Text("Add Task", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color.White)
                                }
                            }
                        }
                    }

                    HorizontalDivider(color = Color(0xFFD1FAE5), thickness = 1.dp)

                    // Task rows inside this scope card
                    section.rows.forEachIndexed { rIdx, row ->
                        if (rIdx > 0) {
                            HorizontalDivider(color = Color(0xFFF1F5F3), thickness = 1.dp)
                        }

                        val selectedTask = allTasksById[row.taskId]
                        val totalQty = selectedTask?.quantity
                        val remainQty = getTaskRemainingQty(selectedTask, row.localId, rows)
                        val otherSelectedIds = rows
                            .filter { it.localId != row.localId && !it.showAgainInList && it.taskId.isNotBlank() }
                            .map { it.taskId }
                            .toSet()

                        val availableTasks = if (section.scopeId.isNotBlank()) {
                            (project.workScopes.firstOrNull { it.id == section.scopeId }?.tasks ?: emptyList())
                                .filter { !otherSelectedIds.contains(it.id) && !it.status.equals("Done", ignoreCase = true) }
                                .map { section.scopeId to it }
                        } else {
                            project.workScopes.flatMap { ws ->
                                ws.tasks
                                    .filter { !otherSelectedIds.contains(it.id) && !it.status.equals("Done", ignoreCase = true) }
                                    .map { ws.id to it }
                            }
                        }

                        var taskMenuExpanded by remember(row.localId) { mutableStateOf(false) }
                        var statusMenuExpanded by remember(row.localId) { mutableStateOf(false) }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 9.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            // Task picker + delete button
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(modifier = Modifier.weight(1f)) {
                                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text("TASK", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f))
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(36.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(Color.White)
                                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(8.dp))
                                                .clickable { taskMenuExpanded = true }
                                                .padding(horizontal = 9.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = selectedTask?.name ?: if (section.scopeId.isNotBlank()) {
                                                    "Select task in ${section.scopeName}..."
                                                } else {
                                                    "Pick any task (auto-fills scope)"
                                                },
                                                fontSize = 12.sp,
                                                color = if (selectedTask == null) Color(0xFF9CA3AF) else Color(0xFF111827),
                                                fontWeight = if (selectedTask == null) FontWeight.Normal else FontWeight.Medium,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            Icon(Icons.Default.KeyboardArrowDown, contentDescription = null, tint = Color(0xFF6B7280), modifier = Modifier.size(16.dp))
                                        }
                                    }

                                    DropdownMenu(
                                        expanded = taskMenuExpanded,
                                        onDismissRequest = { taskMenuExpanded = false },
                                        modifier = Modifier
                                            .background(Color.White)
                                            .heightIn(max = 260.dp)
                                    ) {
                                        if (availableTasks.isEmpty() && row.taskId.isBlank()) {
                                            DropdownMenuItem(
                                                text = { Text("No open tasks available", fontSize = 12.sp, color = Color.Gray) },
                                                onClick = { taskMenuExpanded = false }
                                            )
                                        } else {
                                            availableTasks.forEach { (wsId, task) ->
                                                val scopeLabel = if (section.scopeId.isBlank()) {
                                                    taskToScopeMap[task.id]?.second?.let { "[$it] " } ?: ""
                                                } else ""
                                                val isCurrent = task.id == row.taskId
                                                DropdownMenuItem(
                                                    text = {
                                                        Text(
                                                            text = "$scopeLabel${task.name}",
                                                            fontSize = 12.sp,
                                                            fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Normal,
                                                            color = if (isCurrent) deepForest else Color(0xFF1F2937)
                                                        )
                                                    },
                                                    modifier = Modifier.background(if (isCurrent) CrestMintBg else Color.Transparent),
                                                    onClick = {
                                                        taskMenuExpanded = false
                                                        val autoRemain = getTaskRemainingQty(task, row.localId, rows)
                                                        rows = rows.map {
                                                            if (it.localId == row.localId) {
                                                                it.copy(
                                                                    workScopeId = wsId,
                                                                    taskId = task.id,
                                                                    quantityDoneText = if (autoRemain > 0) autoRemain.toString() else "",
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
                                            if (row.taskId.isNotBlank() && availableTasks.none { it.second.id == row.taskId }) {
                                                DropdownMenuItem(
                                                    text = {
                                                        Text(
                                                            text = selectedTask?.name ?: "Selected Task",
                                                            fontSize = 12.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            color = deepForest
                                                        )
                                                    },
                                                    modifier = Modifier.background(CrestMintBg),
                                                    onClick = { taskMenuExpanded = false }
                                                )
                                            }
                                        }
                                    }
                                }

                                IconButton(
                                    onClick = {
                                        if (rows.size > 1) {
                                            rows = rows.filterNot { it.localId == row.localId }
                                        }
                                    },
                                    enabled = rows.size > 1,
                                    modifier = Modifier
                                        .padding(top = 14.dp)
                                        .size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Delete,
                                        contentDescription = "Remove task",
                                        tint = if (rows.size > 1) Color(0xFFEF4444) else Color(0xFFD1D5DB),
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }

                            // TOTAL / REMAIN (clickable) / QTY DONE
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.Bottom
                            ) {
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("TOTAL", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Color(0xFFF3F4F6))
                                            .border(BorderStroke(1.dp, Color(0xFFE5E7EB)), RoundedCornerShape(8.dp)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = totalQty?.toString() ?: "",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF374151)
                                        )
                                    }
                                }

                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("REMAIN", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(CrestMintBg)
                                            .border(BorderStroke(1.dp, emeraldBorder), RoundedCornerShape(8.dp))
                                            .then(
                                                if (row.taskId.isNotBlank()) {
                                                    Modifier.clickable {
                                                        rows = rows.map {
                                                            if (it.localId == row.localId) {
                                                                it.copy(quantityDoneText = if (remainQty > 0) remainQty.toString() else "")
                                                            } else it
                                                        }
                                                    }
                                                } else Modifier
                                            ),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = remainQty.toString(),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (row.taskId.isNotBlank()) deepForest else CrestForest.copy(alpha = 0.55f)
                                        )
                                    }
                                }

                                Column(modifier = Modifier.weight(1.1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Text("QTY DONE", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(
                                        value = row.quantityDoneText,
                                        onValueChange = { raw ->
                                            val digits = raw.filter { it.isDigit() }.trimStart('0')
                                            val parsed = digits.toIntOrNull()
                                            val clamped = if (parsed != null && totalQty != null && row.logStatus == "Complete" && parsed > remainQty) {
                                                if (remainQty > 0) remainQty.toString() else ""
                                            } else {
                                                digits
                                            }
                                            rows = rows.map {
                                                if (it.localId == row.localId) it.copy(quantityDoneText = clamped) else it
                                            }
                                        },
                                        placeholder = {
                                            Text(
                                                text = "0",
                                                fontSize = 12.sp,
                                                color = Color(0xFF9CA3AF),
                                                textAlign = TextAlign.Center,
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                        },
                                        textStyle = TextStyle(
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            textAlign = TextAlign.Center,
                                            color = Color(0xFF111827)
                                        ),
                                        enabled = row.taskId.isNotBlank(),
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                        shape = RoundedCornerShape(8.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            unfocusedContainerColor = Color.White,
                                            focusedContainerColor = softInputBg,
                                            disabledContainerColor = Color(0xFFF9FAFB),
                                            unfocusedBorderColor = Color(0xFFD1D5DB),
                                            focusedBorderColor = CrestForest
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                    )
                                }
                            }

                            // LOG STATUS / REPEAT / NOTE
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(modifier = Modifier.weight(1.35f)) {
                                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text("LOG STATUS", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f))
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(34.dp)
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(if (row.taskId.isNotBlank()) Color.White else Color(0xFFF9FAFB))
                                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(8.dp))
                                                .then(
                                                    if (row.taskId.isNotBlank()) Modifier.clickable { statusMenuExpanded = true } else Modifier
                                                )
                                                .padding(horizontal = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = row.logStatus,
                                                fontSize = 11.sp,
                                                color = if (row.taskId.isNotBlank()) Color(0xFF111827) else Color(0xFF9CA3AF)
                                            )
                                            Icon(Icons.Default.KeyboardArrowDown, contentDescription = null, tint = Color(0xFF6B7280), modifier = Modifier.size(15.dp))
                                        }
                                    }
                                    DropdownMenu(
                                        expanded = statusMenuExpanded,
                                        onDismissRequest = { statusMenuExpanded = false },
                                        modifier = Modifier.background(Color.White)
                                    ) {
                                        listOf("Complete", "Incomplete").forEach { st ->
                                            val isCurrent = st == row.logStatus
                                            DropdownMenuItem(
                                                text = {
                                                    Text(
                                                        text = st,
                                                        fontSize = 12.sp,
                                                        fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Normal,
                                                        color = if (isCurrent) deepForest else Color(0xFF1F2937)
                                                    )
                                                },
                                                modifier = Modifier.background(if (isCurrent) CrestMintBg else Color.Transparent),
                                                onClick = {
                                                    statusMenuExpanded = false
                                                    rows = rows.map {
                                                        if (it.localId == row.localId) {
                                                            val curQty = it.quantityDoneText.toIntOrNull() ?: 0
                                                            val nextQty = if (st == "Complete" && totalQty != null && curQty > remainQty) {
                                                                if (remainQty > 0) remainQty.toString() else ""
                                                            } else it.quantityDoneText
                                                            it.copy(logStatus = st, quantityDoneText = nextQty)
                                                        } else it
                                                    }
                                                }
                                            )
                                        }
                                    }
                                }

                                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(0.75f)) {
                                    Text("REPEAT", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f))
                                    Checkbox(
                                        checked = row.showAgainInList,
                                        enabled = row.taskId.isNotBlank(),
                                        onCheckedChange = { checked ->
                                            rows = rows.map { if (it.localId == row.localId) it.copy(showAgainInList = checked) else it }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = deepForest),
                                        modifier = Modifier.size(34.dp)
                                    )
                                }

                                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(0.75f)) {
                                    Text("NOTE", fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = CrestForest.copy(alpha = 0.85f))
                                    Checkbox(
                                        checked = row.hasNote,
                                        enabled = row.taskId.isNotBlank(),
                                        onCheckedChange = { checked ->
                                            rows = rows.map {
                                                if (it.localId == row.localId) it.copy(hasNote = checked, note = if (checked) it.note else "") else it
                                            }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = deepForest),
                                        modifier = Modifier.size(34.dp)
                                    )
                                }
                            }

                            AnimatedVisibility(visible = row.hasNote) {
                                OutlinedTextField(
                                    value = row.note,
                                    onValueChange = { txt ->
                                        rows = rows.map { if (it.localId == row.localId) it.copy(note = txt) else it }
                                    },
                                    placeholder = { Text("Add a specific note for this work entry...", fontSize = 11.sp) },
                                    leadingIcon = { Icon(Icons.Default.StickyNote2, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(16.dp)) },
                                    singleLine = false,
                                    minLines = 2,
                                    textStyle = TextStyle(fontSize = 12.sp),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        unfocusedContainerColor = softInputBg,
                                        focusedContainerColor = softInputBg,
                                        unfocusedBorderColor = emeraldBorder,
                                        focusedBorderColor = CrestForest
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }

                    // Card footer: Add Another Task in <Scope>
                    if (section.scopeId.isNotBlank()) {
                        HorizontalDivider(color = Color(0xFFF1F5F3), thickness = 1.dp)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color(0xFFFAFCFB))
                                .clickable { addTaskToScope(section.scopeId) }
                                .padding(vertical = 8.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.AddCircleOutline, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                            Spacer(modifier = Modifier.width(5.dp))
                            Text(
                                text = "Add Another Task in ${section.scopeName}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = CrestForest
                            )
                        }
                    }
                }
            }
        }

        // Bottom dashed "+ Add Scope" button
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(42.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Color(0xFFECFDF5).copy(alpha = 0.4f))
                .drawBehind {
                    drawRoundRect(
                        color = CrestGreen.copy(alpha = 0.65f),
                        style = Stroke(
                            width = 1.dp.toPx(),
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f)
                        ),
                        cornerRadius = CornerRadius(12.dp.toPx(), 12.dp.toPx())
                    )
                }
                .clickable { showAddScopePicker = true },
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(Icons.Default.CreateNewFolder, contentDescription = null, tint = CrestForest, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text("Add Scope", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = deepForest)
            Spacer(modifier = Modifier.width(4.dp))
            Icon(Icons.Default.KeyboardArrowDown, contentDescription = null, tint = CrestForest.copy(alpha = 0.7f), modifier = Modifier.size(16.dp))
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

    // Add Scope Picker Dialog
    if (showAddScopePicker) {
        CrestModalDialog(
            title = "Select a Scope to Add",
            subtitle = project.name,
            icon = Icons.Default.CreateNewFolder,
            headerGradient = listOf(deepForest, midForest, lightForest),
            onDismiss = { showAddScopePicker = false },
            scrollable = false,
            footer = {
                OutlinedButton(
                    onClick = { showAddScopePicker = false },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(42.dp),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, Color(0xFFD1D5DB))
                ) {
                    Text("Cancel", fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                }
            }
        ) {
            if (project.workScopes.isEmpty()) {
                Text("No work scopes defined.", fontSize = 12.sp, color = Color.Gray)
            } else {
                Column(
                    modifier = Modifier
                        .heightIn(max = 280.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    project.workScopes.forEach { ws ->
                        val alreadyAdded = activeScopeIds.contains(ws.id)
                        val openCount = scopeOpenTasks.firstOrNull { it.first.id == ws.id }?.second?.size ?: 0
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (alreadyAdded) Color(0xFFF9FAFB) else softInputBg)
                                .border(
                                    BorderStroke(1.dp, if (alreadyAdded) Color(0xFFE5E7EB) else emeraldBorder),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable { addScopeGroup(ws.id) }
                                .padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Folder,
                                    contentDescription = null,
                                    tint = if (alreadyAdded) Color(0xFF9CA3AF) else CrestGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = ws.name,
                                    fontSize = 12.sp,
                                    fontWeight = if (alreadyAdded) FontWeight.Medium else FontWeight.Bold,
                                    color = if (alreadyAdded) Color(0xFF6B7280) else deepForest,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(if (openCount > 0) Color(0xFFD1FAE5) else Color(0xFFF3F4F6))
                                    .padding(horizontal = 8.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = when {
                                        alreadyAdded -> "+1 row"
                                        openCount > 0 -> "$openCount open"
                                        else -> "Done"
                                    },
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (openCount > 0) CrestForest else Color(0xFF6B7280)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // Technical Staff Multi-Select Picker Dialog (Project Staff only)
    if (showStaffPicker) {
        val filteredStaff = remember(projectStaffOnly, staffSearch) {
            val q = staffSearch.trim()
            if (q.isBlank()) projectStaffOnly
            else projectStaffOnly.filter {
                it.displayName.contains(q, ignoreCase = true) ||
                    it.email.contains(q, ignoreCase = true)
            }
        }

        CrestModalDialog(
            title = "Select Technical Staff",
            subtitle = "${selectedUserIds.size} selected • Project Staff",
            icon = Icons.Default.Group,
            headerGradient = listOf(deepForest, midForest, lightForest),
            onDismiss = {
                showStaffPicker = false
                staffSearch = ""
            },
            scrollable = false,
            footer = {
                Button(
                    onClick = {
                        showStaffPicker = false
                        staffSearch = ""
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(42.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = deepForest)
                ) {
                    Text("Done", fontWeight = FontWeight.Bold)
                }
            }
        ) {
            OutlinedTextField(
                value = staffSearch,
                onValueChange = { staffSearch = it },
                placeholder = { Text("Search project staff...", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(16.dp)) },
                singleLine = true,
                textStyle = TextStyle(fontSize = 12.sp),
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    unfocusedContainerColor = softInputBg,
                    focusedContainerColor = softInputBg,
                    unfocusedBorderColor = emeraldBorder,
                    focusedBorderColor = CrestForest
                ),
                modifier = Modifier.fillMaxWidth()
            )
            if (filteredStaff.isEmpty()) {
                Text(
                    text = if (projectStaffOnly.isEmpty()) "No project staff users found." else "No matching project staff found.",
                    fontSize = 12.sp,
                    color = Color.Gray
                )
            } else {
                Column(
                    modifier = Modifier
                        .heightIn(max = 280.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    filteredStaff.forEach { staff ->
                        val checked = selectedUserIds.contains(staff.uid)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (checked) Color(0xFFECFDF5) else Color.White)
                                .border(
                                    BorderStroke(1.dp, if (checked) softInputBorder else Color.Transparent),
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable {
                                    selectedUserIds = if (checked) {
                                        selectedUserIds.filterNot { it == staff.uid }
                                    } else {
                                        selectedUserIds + staff.uid
                                    }
                                }
                                .padding(horizontal = 6.dp, vertical = 4.dp),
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
                                colors = CheckboxDefaults.colors(checkedColor = deepForest)
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = staff.displayName,
                                    fontSize = 13.sp,
                                    fontWeight = if (checked) FontWeight.Bold else FontWeight.SemiBold,
                                    color = if (checked) deepForest else Color(0xFF111827)
                                )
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
