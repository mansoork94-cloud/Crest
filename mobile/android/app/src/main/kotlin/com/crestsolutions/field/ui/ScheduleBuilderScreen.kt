package com.crestsolutions.field.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.FactCheck
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.NightsStay
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.ScheduleDraft
import com.crestsolutions.field.data.SiteVisitItem
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.LocalDate
import java.time.LocalTime
import java.util.Locale

private data class SchedulableRow(
    val categoryKey: String,
    val id: String,
    val title: String,
    val subtitle: String
)

@Composable
fun ScheduleBuilderDialog(
    initialDate: String,
    draft: ScheduleDraft?,
    isLoadingDraft: Boolean,
    isBusy: Boolean,
    staffUsers: List<StaffUser>,
    projects: List<ProjectItem>,
    troubleshootingList: List<TroubleshootingItem>,
    generalTasks: List<GeneralTaskItem>,
    siteVisits: List<SiteVisitItem>,
    inspections: List<InspectionItemData>,
    amcs: List<AmcItem>,
    onLoadDate: (String) -> Unit,
    onSave: (ScheduleDraft, Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var selectedDate by remember { mutableStateOf(initialDate.ifBlank { LocalDate.now().toString() }) }

    // Local editable state synced from loaded draft
    var offDayUids by remember { mutableStateOf<List<String>>(emptyList()) }
    var dayInLieuUids by remember { mutableStateOf<List<String>>(emptyList()) }
    var restDaySwapUids by remember { mutableStateOf<List<String>>(emptyList()) }
    var approvedLeaveUids by remember { mutableStateOf<List<String>>(emptyList()) }
    var offDayNote by remember { mutableStateOf("") }
    var assignments by remember { mutableStateOf<Map<String, Map<String, List<String>>>>(emptyMap()) }
    var times by remember { mutableStateOf<Map<String, Map<String, String>>>(emptyMap()) }
    var notes by remember { mutableStateOf<Map<String, Map<String, String>>>(emptyMap()) }
    var isExisting by remember { mutableStateOf(false) }

    // All sections collapsed by default!
    var expandedSections by remember { mutableStateOf<Set<String>>(emptySet()) }
    var includeAllRoles by remember { mutableStateOf(false) }

    // Modal editors
    var offPickerMode by remember { mutableStateOf<String?>(null) } // "off" | "lieu" | "swap"
    var editingRow by remember { mutableStateOf<SchedulableRow?>(null) }

    LaunchedEffect(selectedDate) {
        expandedSections = emptySet()
        onLoadDate(selectedDate)
    }

    LaunchedEffect(draft) {
        if (draft != null && draft.date == selectedDate) {
            offDayUids = draft.offDayUids
            dayInLieuUids = draft.dayInLieuUids
            restDaySwapUids = draft.restDaySwapUids
            approvedLeaveUids = draft.approvedLeaveUids
            offDayNote = draft.offDayNote
            assignments = draft.assignments
            times = draft.times
            notes = draft.notes
            isExisting = draft.isExisting
        }
    }

    val allStaffRoleSet = remember {
        setOf("project staff", "admin", "administrator", "manager", "supervisor", "office-staff", "office staff", "sales")
    }
    val eligibleStaff = remember(staffUsers, includeAllRoles) {
        staffUsers.filter { u ->
            val r = u.role.trim().lowercase()
            if (includeAllRoles) r in allStaffRoleSet else r == "project staff"
        }
    }
    val staffNameByUid = remember(staffUsers) {
        staffUsers.associate { it.uid to it.displayName.ifBlank { it.email } }
    }
    val blockedUids = remember(offDayUids, dayInLieuUids, restDaySwapUids, approvedLeaveUids) {
        (offDayUids + dayInLieuUids + restDaySwapUids + approvedLeaveUids).toSet()
    }
    val availableStaffForAssign = remember(eligibleStaff, blockedUids) {
        eligibleStaff.filter { it.uid !in blockedUids }
    }
    val assignedUidSet = remember(assignments, blockedUids) {
        assignments.values
            .flatMap { it.values }
            .flatten()
            .filter { it !in blockedUids }
            .toSet()
    }

    val officeRows = remember {
        listOf(SchedulableRow("officeDuty", "office", "Duty at Office", "In-Office Technical / Admin Duty"))
    }
    val projectRows = remember(projects) {
        projects.map { SchedulableRow("projects", it.id, it.name, it.clientName.ifBlank { "Project" }) }
    }
    val tsRows = remember(troubleshootingList) {
        troubleshootingList
            .filter { it.status.lowercase() !in setOf("resolved", "completed", "cancelled", "closed") }
            .map {
                SchedulableRow(
                    "troubleshootings",
                    it.id,
                    it.title,
                    listOfNotNull(it.clientName, it.projectName).joinToString(" • ").ifBlank { it.status }
                )
            }
    }
    val gtRows = remember(generalTasks) {
        generalTasks
            .filter { it.status.lowercase() !in setOf("done", "completed", "cancelled", "closed") }
            .map {
                SchedulableRow(
                    "generalTasks",
                    it.id,
                    it.title,
                    listOfNotNull(it.clientName, it.projectName).joinToString(" • ").ifBlank { "General Task" }
                )
            }
    }
    val svRows = remember(siteVisits) {
        siteVisits
            .filter { it.status.lowercase() !in setOf("completed", "cancelled") }
            .map { SchedulableRow("siteVisits", it.id, it.title, it.clientName ?: it.date) }
    }
    val inspRows = remember(inspections) {
        inspections
            .filter { it.status.lowercase() !in setOf("completed", "cancelled") }
            .map { SchedulableRow("inspections", it.id, it.title, it.siteName.ifBlank { it.date }) }
    }
    val ppmRows = remember(amcs) {
        amcs.flatMap { amc ->
            amc.ppmVisits
                .filter { it.status.equals("Scheduled", ignoreCase = true) }
                .map { v ->
                    SchedulableRow(
                        "ppmVisits",
                        v.id,
                        "${amc.clientName.ifBlank { amc.name }} — PPM",
                        "Scheduled: ${v.scheduledDate}"
                    )
                }
        }
    }

    fun buildCurrentDraft(): ScheduleDraft = ScheduleDraft(
        date = selectedDate,
        offDayUids = (offDayUids + approvedLeaveUids).distinct(),
        dayInLieuUids = dayInLieuUids,
        restDaySwapUids = restDaySwapUids,
        offDayNote = offDayNote.trim(),
        assignments = assignments,
        times = times,
        notes = notes,
        approvedLeaveUids = approvedLeaveUids,
        isExisting = isExisting
    )

    fun toggleSection(key: String) {
        expandedSections = if (key in expandedSections) expandedSections - key else expandedSections + key
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Scaffold(
            containerColor = Color(0xFFF3F6F4),
            bottomBar = {
                Surface(shadowElevation = 8.dp, color = Color.White) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = { onSave(buildCurrentDraft(), false) },
                            enabled = !isBusy && !isLoadingDraft,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, CrestGreen)
                        ) {
                            Icon(Icons.Default.Check, null, tint = CrestForest, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Save Plan", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                        }
                        Button(
                            onClick = { onSave(buildCurrentDraft(), true) },
                            enabled = !isBusy && !isLoadingDraft,
                            modifier = Modifier.weight(1.25f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                        ) {
                            Icon(Icons.Default.NotificationsActive, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (isBusy) "Saving..." else "Save & Notify",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                }
            }
        ) { innerPadding ->
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .padding(horizontal = 14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item { Spacer(Modifier.height(6.dp)) }

                // Hero Header Card
                item {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.Transparent)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    Brush.linearGradient(
                                        listOf(Color(0xFF143325), Color(0xFF1F4C36), Color(0xFF2E5B3E))
                                    )
                                )
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (isExisting) "EDIT DAILY SCHEDULE" else "CREATE NEW SCHEDULE",
                                        color = Color(0xFF6EE7B7),
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        letterSpacing = 1.sp
                                    )
                                    Text(
                                        text = "Daily Schedule Planner",
                                        color = Color.White,
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Black
                                    )
                                }
                                IconButton(onClick = onDismiss) {
                                    Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White)
                                }
                            }

                            // Date Selector + Today / Tomorrow pills
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Color.White.copy(alpha = 0.14f))
                                        .clickable {
                                            val parsed = runCatching { LocalDate.parse(selectedDate) }
                                                .getOrDefault(LocalDate.now())
                                            DatePickerDialog(
                                                context,
                                                { _, y, m, d ->
                                                    selectedDate = String.format(Locale.US, "%04d-%02d-%02d", y, m + 1, d)
                                                },
                                                parsed.year,
                                                parsed.monthValue - 1,
                                                parsed.dayOfMonth
                                            ).show()
                                        }
                                        .padding(horizontal = 12.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Default.CalendarToday, null, tint = Color(0xFF6EE7B7), modifier = Modifier.size(16.dp))
                                    Text(selectedDate, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                }
                                val today = LocalDate.now().toString()
                                val tomorrow = LocalDate.now().plusDays(1).toString()
                                QuickDatePill("Today", selectedDate == today) { selectedDate = today }
                                QuickDatePill("Tomorrow", selectedDate == tomorrow) { selectedDate = tomorrow }
                            }
                        }
                    }
                }

                // KPI Summary Row
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KpiMiniCard("Assigned", assignedUidSet.size.toString(), Modifier.weight(1f))
                        KpiMiniCard(
                            "Available",
                            (availableStaffForAssign.size - assignedUidSet.size).coerceAtLeast(0).toString(),
                            Modifier.weight(1f)
                        )
                        KpiMiniCard("Leave / Off", blockedUids.size.toString(), Modifier.weight(1f))
                    }
                }

                // Staff Filter Toggle: Project Staff Only (default) vs Show All Active Staff
                item {
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { includeAllRoles = !includeAllRoles }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Show All Active Staff",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF111827)
                                )
                                Text(
                                    text = if (includeAllRoles) {
                                        "Admin, Manager, Supervisor, Office, Sales & Project Staff (${eligibleStaff.size})"
                                    } else {
                                        "Project Staff only (${eligibleStaff.size})"
                                    },
                                    fontSize = 10.sp,
                                    color = Color.Gray
                                )
                            }
                            Switch(
                                checked = includeAllRoles,
                                onCheckedChange = { includeAllRoles = it },
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = Color.White,
                                    checkedTrackColor = CrestGreen
                                )
                            )
                        }
                    }
                }

                if (isLoadingDraft) {
                    item {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(color = CrestGreen)
                        }
                    }
                } else {
                    // 1. Absence, Approved Leave & Day Swaps
                    item {
                        ScheduleAccordionCard(
                            title = "Absence, Leave & Swaps",
                            count = blockedUids.size,
                            icon = Icons.Default.NightsStay,
                            accentColor = Color(0xFFBE123C),
                            expanded = "off-day" in expandedSections,
                            onToggle = { toggleSection("off-day") }
                        ) {
                            if (approvedLeaveUids.isNotEmpty()) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(Color(0xFFFFF1F2))
                                        .border(1.dp, Color(0xFFFECDD3), RoundedCornerShape(10.dp))
                                        .padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Text(
                                        text = "APPROVED LEAVE (AUTO-LISTED)",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFFBE123C)
                                    )
                                    Text(
                                        text = approvedLeaveUids.mapNotNull { staffNameByUid[it] }.joinToString(", ")
                                            .ifBlank { "${approvedLeaveUids.size} staff on approved leave" },
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFF881337)
                                    )
                                }
                            }

                            StaffSelectorRow(
                                label = "Staff on Leave / Off-Day",
                                selectedNames = (offDayUids + approvedLeaveUids).distinct().mapNotNull { staffNameByUid[it] },
                                onClick = { offPickerMode = "off" }
                            )
                            StaffSelectorRow(
                                label = "Staff on Day in Lieu",
                                selectedNames = dayInLieuUids.mapNotNull { staffNameByUid[it] },
                                onClick = { offPickerMode = "lieu" }
                            )
                            StaffSelectorRow(
                                label = "Rest Day Swap",
                                selectedNames = restDaySwapUids.mapNotNull { staffNameByUid[it] },
                                onClick = { offPickerMode = "swap" }
                            )

                            OutlinedTextField(
                                value = offDayNote,
                                onValueChange = { offDayNote = it },
                                label = { Text("Absence / General Note", fontSize = 12.sp) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = false,
                                minLines = 2
                            )
                        }
                    }

                    // 1B. Duty at Office
                    item {
                        ScheduleCategorySection(
                            title = "Duty at Office",
                            rows = officeRows,
                            icon = Icons.Default.Business,
                            accentColor = Color(0xFF0F766E),
                            expanded = "officeDuty" in expandedSections,
                            onToggle = { toggleSection("officeDuty") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 2. Projects
                    item {
                        ScheduleCategorySection(
                            title = "Projects",
                            rows = projectRows,
                            icon = Icons.Default.Folder,
                            accentColor = CrestGreen,
                            expanded = "projects" in expandedSections,
                            onToggle = { toggleSection("projects") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 3. Troubleshooting
                    item {
                        ScheduleCategorySection(
                            title = "Troubleshooting",
                            rows = tsRows,
                            icon = Icons.Default.Build,
                            accentColor = Color(0xFFD97706),
                            expanded = "troubleshootings" in expandedSections,
                            onToggle = { toggleSection("troubleshootings") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 4. General Tasks
                    item {
                        ScheduleCategorySection(
                            title = "General Tasks",
                            rows = gtRows,
                            icon = Icons.Default.Checklist,
                            accentColor = Color(0xFF0284C7),
                            expanded = "generalTasks" in expandedSections,
                            onToggle = { toggleSection("generalTasks") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 5. Site Visits
                    item {
                        ScheduleCategorySection(
                            title = "Site Visits",
                            rows = svRows,
                            icon = Icons.Default.LocationOn,
                            accentColor = Color(0xFF0D9488),
                            expanded = "siteVisits" in expandedSections,
                            onToggle = { toggleSection("siteVisits") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 6. Inspections
                    item {
                        ScheduleCategorySection(
                            title = "Inspections",
                            rows = inspRows,
                            icon = Icons.Default.FactCheck,
                            accentColor = Color(0xFF7C3AED),
                            expanded = "inspections" in expandedSections,
                            onToggle = { toggleSection("inspections") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }

                    // 7. PPM Visits
                    item {
                        ScheduleCategorySection(
                            title = "PPM Visits",
                            rows = ppmRows,
                            icon = Icons.Default.VerifiedUser,
                            accentColor = Color(0xFF2563EB),
                            expanded = "ppmVisits" in expandedSections,
                            onToggle = { toggleSection("ppmVisits") },
                            assignments = assignments,
                            times = times,
                            staffNameByUid = staffNameByUid,
                            onEditRow = { editingRow = it }
                        )
                    }
                }

                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }

    // Off-day / Lieu / Swap multi-select dialog
    offPickerMode?.let { mode ->
        val title = when (mode) {
            "off" -> "Select Leave / Off-Day Staff"
            "lieu" -> "Select Day in Lieu Staff"
            else -> "Select Rest Day Swap Staff"
        }
        val currentSelection = when (mode) {
            "off" -> (offDayUids + approvedLeaveUids).distinct()
            "lieu" -> dayInLieuUids
            else -> restDaySwapUids
        }
        var tempSelected by remember(mode) { mutableStateOf(currentSelection) }

        AlertDialog(
            onDismissRequest = { offPickerMode = null },
            title = { Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp) },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    eligibleStaff.forEach { staff ->
                        val isApprovedLeave = mode == "off" && staff.uid in approvedLeaveUids
                        val checked = staff.uid in tempSelected || isApprovedLeave
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (checked) CrestMintBg else Color.Transparent)
                                .clickable(enabled = !isApprovedLeave) {
                                    tempSelected = if (checked) tempSelected - staff.uid else tempSelected + staff.uid
                                }
                                .padding(horizontal = 6.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Checkbox(
                                checked = checked,
                                enabled = !isApprovedLeave,
                                onCheckedChange = { isChecked ->
                                    if (!isApprovedLeave) {
                                        tempSelected = if (isChecked) tempSelected + staff.uid else tempSelected - staff.uid
                                    }
                                },
                                colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                            )
                            Column {
                                Text(staff.displayName.ifBlank { staff.email }, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                if (isApprovedLeave) {
                                    Text("Approved Leave (Auto)", fontSize = 10.sp, color = Color(0xFFBE123C), fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        when (mode) {
                            "off" -> offDayUids = (tempSelected + approvedLeaveUids).distinct()
                            "lieu" -> dayInLieuUids = tempSelected.distinct()
                            else -> restDaySwapUids = tempSelected.distinct()
                        }
                        offPickerMode = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) { Text("Done") }
            },
            dismissButton = {
                TextButton(onClick = { offPickerMode = null }) { Text("Cancel") }
            }
        )
    }

    // Assign Staff + Time + Note Dialog for any SchedulableRow
    editingRow?.let { row ->
        val existingUids = assignments[row.categoryKey]?.get(row.id) ?: emptyList()
        var pickedUids by remember(row) { mutableStateOf(existingUids.filter { it !in blockedUids }) }
        var pickedTime by remember(row) { mutableStateOf(times[row.categoryKey]?.get(row.id) ?: "") }
        var pickedNote by remember(row) { mutableStateOf(notes[row.categoryKey]?.get(row.id) ?: "") }

        AlertDialog(
            onDismissRequest = { editingRow = null },
            title = {
                Column {
                    Text(row.title, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(row.subtitle, fontSize = 11.sp, color = Color.Gray)
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // Time at Site picker
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                            .clickable {
                                val now = LocalTime.now()
                                val parts = pickedTime.split(":")
                                val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: now.hour
                                val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: now.minute
                                TimePickerDialog(
                                    context,
                                    { _, ph, pm -> pickedTime = String.format(Locale.US, "%02d:%02d", ph, pm) },
                                    h,
                                    m,
                                    false
                                ).show()
                            }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Default.AccessTime, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                            Text(
                                text = if (pickedTime.isBlank()) "Time at Site (optional)" else "Time: $pickedTime",
                                fontSize = 13.sp,
                                color = if (pickedTime.isBlank()) Color.Gray else Color(0xFF111827)
                            )
                        }
                        if (pickedTime.isNotBlank()) {
                            Text(
                                "Clear",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFBE123C),
                                modifier = Modifier.clickable { pickedTime = "" }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = pickedNote,
                        onValueChange = { pickedNote = it },
                        label = { Text("Dispatch Note (optional)", fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )

                    Text(
                        text = "Assign Staff (${pickedUids.size} selected)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = CrestForest
                    )

                    if (availableStaffForAssign.isEmpty()) {
                        Text("No available staff (all marked off/leave).", fontSize = 12.sp, color = Color.Gray)
                    } else {
                        availableStaffForAssign.forEach { staff ->
                            val checked = staff.uid in pickedUids
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (checked) CrestMintBg else Color.Transparent)
                                    .clickable {
                                        pickedUids = if (checked) pickedUids - staff.uid else pickedUids + staff.uid
                                    }
                                    .padding(horizontal = 4.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Checkbox(
                                    checked = checked,
                                    onCheckedChange = { isChecked ->
                                        pickedUids = if (isChecked) pickedUids + staff.uid else pickedUids - staff.uid
                                    },
                                    colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                                )
                                Text(staff.displayName.ifBlank { staff.email }, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val updatedCatAssign = (assignments[row.categoryKey] ?: emptyMap()).toMutableMap()
                        updatedCatAssign[row.id] = pickedUids.distinct()
                        assignments = assignments + (row.categoryKey to updatedCatAssign)

                        val updatedCatTimes = (times[row.categoryKey] ?: emptyMap()).toMutableMap()
                        if (pickedTime.isBlank()) updatedCatTimes.remove(row.id) else updatedCatTimes[row.id] = pickedTime
                        times = times + (row.categoryKey to updatedCatTimes)

                        val updatedCatNotes = (notes[row.categoryKey] ?: emptyMap()).toMutableMap()
                        if (pickedNote.isBlank()) updatedCatNotes.remove(row.id) else updatedCatNotes[row.id] = pickedNote.trim()
                        notes = notes + (row.categoryKey to updatedCatNotes)

                        editingRow = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) { Text("Apply") }
            },
            dismissButton = {
                TextButton(onClick = { editingRow = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun QuickDatePill(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) Color(0xFF6EE7B7) else Color.White.copy(alpha = 0.14f))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 9.dp)
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = FontWeight.ExtraBold,
            color = if (selected) Color(0xFF0F291E) else Color.White
        )
    }
}

@Composable
private fun StaffSelectorRow(label: String, selectedNames: List<String>, onClick: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                .background(Color.White)
                .clickable(onClick = onClick)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(Icons.Default.Group, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
            Text(
                text = if (selectedNames.isEmpty()) "Tap to select staff..." else selectedNames.joinToString(", "),
                fontSize = 12.sp,
                color = if (selectedNames.isEmpty()) Color(0xFF9CA3AF) else Color(0xFF111827),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun ScheduleAccordionCard(
    title: String,
    count: Int,
    icon: ImageVector,
    accentColor: Color,
    expanded: Boolean,
    onToggle: () -> Unit,
    content: @Composable () -> Unit
) {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable(onClick = onToggle)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(accentColor.copy(alpha = 0.12f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(icon, null, tint = accentColor, modifier = Modifier.size(17.dp))
                    }
                    Text(title, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF111827))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(accentColor.copy(alpha = 0.12f))
                            .padding(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text(count.toString(), fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = accentColor)
                    }
                }
                Icon(
                    imageVector = if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                    contentDescription = null,
                    tint = Color.Gray
                )
            }
            AnimatedVisibility(visible = expanded) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 14.dp, end = 14.dp, bottom = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    content()
                }
            }
        }
    }
}

@Composable
private fun ScheduleCategorySection(
    title: String,
    rows: List<SchedulableRow>,
    icon: ImageVector,
    accentColor: Color,
    expanded: Boolean,
    onToggle: () -> Unit,
    assignments: Map<String, Map<String, List<String>>>,
    times: Map<String, Map<String, String>>,
    staffNameByUid: Map<String, String>,
    onEditRow: (SchedulableRow) -> Unit
) {
    ScheduleAccordionCard(
        title = title,
        count = rows.size,
        icon = icon,
        accentColor = accentColor,
        expanded = expanded,
        onToggle = onToggle
    ) {
        if (rows.isEmpty()) {
            Text("No open items in $title.", fontSize = 12.sp, color = Color.Gray)
        } else {
            rows.forEach { row ->
                val assignedUids = assignments[row.categoryKey]?.get(row.id) ?: emptyList()
                val assignedNames = assignedUids.mapNotNull { staffNameByUid[it] }
                val timeStr = times[row.categoryKey]?.get(row.id) ?: ""

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (assignedNames.isNotEmpty()) CrestMintBg.copy(alpha = 0.55f) else Color(0xFFF8FAFC))
                        .border(
                            1.dp,
                            if (assignedNames.isNotEmpty()) CrestGreen.copy(alpha = 0.35f) else Color(0xFFE5E7EB),
                            RoundedCornerShape(10.dp)
                        )
                        .clickable { onEditRow(row) }
                        .padding(10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(row.title, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color(0xFF111827), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(row.subtitle, fontSize = 11.sp, color = Color.Gray, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (assignedNames.isNotEmpty()) {
                            Text(
                                text = assignedNames.joinToString(", ") + if (timeStr.isNotBlank()) " • @$timeStr" else "",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = CrestForest,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        } else {
                            Text("Tap to assign staff...", fontSize = 11.sp, color = Color(0xFF9CA3AF))
                        }
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (assignedNames.isNotEmpty()) CrestGreen else Color(0xFFE5E7EB))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = if (assignedNames.isNotEmpty()) "${assignedNames.size}" else "+",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (assignedNames.isNotEmpty()) Color.White else Color(0xFF374151)
                        )
                    }
                }
            }
        }
    }
}
