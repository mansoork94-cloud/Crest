package com.crestsolutions.field.ui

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

@Composable
fun GeneralTasksScreen(
    tasks: List<GeneralTaskItem>,
    staffUsers: List<StaffUser> = emptyList(),
    isBusy: Boolean,
    focusedTaskId: String? = null,
    onFocusConsumed: () -> Unit = {},
    canRemind: Boolean = false,
    onRemind: (taskId: String?) -> Unit = {},
    canCreate: Boolean = false,
    onCreateNew: () -> Unit = {},
    onUpdateGeneralTask: (
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        description: String,
        assistanceUids: List<String>
    ) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Active") }
    var editingTask by remember { mutableStateOf<GeneralTaskItem?>(null) }

    val projectStaffOnly = remember(staffUsers) {
        staffUsers.filter { it.role.equals("project staff", ignoreCase = true) }
    }
    val staffNameByUid = remember(staffUsers) {
        staffUsers.associate { it.uid to it.displayName }
    }

    LaunchedEffect(focusedTaskId, tasks) {
        if (!focusedTaskId.isNullOrBlank()) {
            val match = tasks.firstOrNull { it.id == focusedTaskId }
            if (match != null) {
                editingTask = match
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(tasks, search, filter) {
        tasks.filter { task ->
            val matchesFilter = when (filter) {
                "All" -> true
                "Active" -> !task.status.equals("Done", true) && !task.status.equals("Cancelled", true)
                else -> task.status.equals(filter, ignoreCase = true)
            }
            val matchesSearch = search.isBlank() ||
                task.title.contains(search, ignoreCase = true) ||
                task.description.contains(search, ignoreCase = true) ||
                (task.clientName ?: "").contains(search, ignoreCase = true) ||
                (task.projectName ?: "").contains(search, ignoreCase = true)
            matchesFilter && matchesSearch
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(modifier = Modifier.height(2.dp)) }

        item {
            val activeCount = tasks.count {
                it.status.lowercase() !in setOf("done", "completed", "cancelled", "closed")
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiMiniCard("Total", tasks.size.toString(), Modifier.weight(1f))
                    KpiMiniCard("Active", activeCount.toString(), Modifier.weight(1f))
                    KpiMiniCard(
                        "Done",
                        tasks.count { it.status.equals("Done", true) }.toString(),
                        Modifier.weight(1f)
                    )
                }
                if (canCreate) {
                    Button(
                        onClick = onCreateNew,
                        enabled = !isBusy,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CrestGreen, contentColor = Color.White)
                    ) {
                        Text("+ New General Task", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
                if (canRemind && activeCount > 0) {
                    Button(
                        onClick = { onRemind(null) },
                        enabled = !isBusy,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFFD97706),
                            contentColor = Color.White
                        )
                    ) {
                        Icon(Icons.Default.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.size(6.dp))
                        Text(
                            text = "Remind Assigned Users ($activeCount Pending)",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("Active", "To-do", "In Progress", "Done", "All").forEach { tab ->
                    FilterChip(
                        selected = filter == tab,
                        onClick = { filter = tab },
                        label = { Text(tab, fontSize = 11.sp) }
                    )
                }
            }
        }

        item {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search task, client, project...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No general tasks found",
                    subtitle = if (search.isNotBlank()) "Try a different search keyword." else "Assigned general tasks will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { task ->
                val (statusBg, statusFg) = when (task.status.lowercase()) {
                    "done" -> CrestMintBg to CrestForest
                    "in progress" -> Color(0xFFE0F2FE) to Color(0xFF0369A1)
                    "cancelled" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                    else -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                }
                val (prioBg, prioFg) = when (task.priority.lowercase()) {
                    "urgent", "high" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                    "medium" -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                    else -> Color(0xFFF3F4F6) to Color(0xFF4B5563)
                }

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingTask = task },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(34.dp)
                                        .clip(RoundedCornerShape(9.dp))
                                        .background(CrestMintBg),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Checklist,
                                        contentDescription = null,
                                        tint = CrestForest,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                                Text(
                                    text = task.title,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    color = Color(0xFF111827),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                            }

                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(statusBg)
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = task.status,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = statusFg
                                )
                            }
                        }

                        if (canRemind && task.status.lowercase() !in setOf("done", "completed", "cancelled", "closed")) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                OutlinedButton(
                                    onClick = { onRemind(task.id) },
                                    enabled = !isBusy,
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, Color(0xFFF59E0B))
                                ) {
                                    Icon(
                                        Icons.Default.NotificationsActive,
                                        contentDescription = null,
                                        tint = Color(0xFFB45309),
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(modifier = Modifier.size(5.dp))
                                    Text(
                                        text = "Remind Assigned User",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFFB45309)
                                    )
                                }
                            }
                        }

                        if (!task.clientName.isNullOrBlank() || !task.projectName.isNullOrBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Default.Business, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(12.dp))
                                Text(
                                    text = listOfNotNull(task.clientName, task.projectName).joinToString(" • "),
                                    fontSize = 12.sp,
                                    color = Color.DarkGray,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Default.CalendarToday, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(12.dp))
                                Text(
                                    text = buildString {
                                        append("Due: ")
                                        append(task.dueDate.ifBlank { task.taskDate }.ifBlank { "No date" })
                                        if (task.timeIn.isNotBlank()) {
                                            append(" • ")
                                            append(formatDateTimeForDisplay(task.timeIn))
                                            if (!task.timeOut.isNullOrBlank()) {
                                                append(" - ")
                                                append(formatDateTimeForDisplay(task.timeOut))
                                            }
                                        }
                                    },
                                    fontSize = 11.sp,
                                    color = Color.Gray
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(prioBg)
                                    .padding(horizontal = 7.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = task.priority,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = prioFg
                                )
                            }
                        }

                        val assistNames = task.assistanceUids.mapNotNull { staffNameByUid[it] }
                        if (assistNames.isNotEmpty()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Default.Group, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(12.dp))
                                Text(
                                    text = "Assistance: ${assistNames.joinToString(", ")}",
                                    fontSize = 11.sp,
                                    color = Color(0xFF374151),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        if (task.description.isNotBlank()) {
                            Text(
                                text = task.description,
                                fontSize = 12.sp,
                                color = Color(0xFF4B5563),
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }

    editingTask?.let { task ->
        var status by remember(task.id) { mutableStateOf(task.status) }
        var timeIn by remember(task.id) { mutableStateOf(task.timeIn) }
        var timeOut by remember(task.id) { mutableStateOf(task.timeOut ?: "") }
        var description by remember(task.id) { mutableStateOf(task.description) }
        var selectedAssistanceUids by remember(task.id) { mutableStateOf(task.assistanceUids) }
        var showAssistancePicker by remember(task.id) { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { editingTask = null },
            title = {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.Checklist, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(18.dp))
                    Text("Update General Task", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(task.title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = CrestForest)
                    if (!task.clientName.isNullOrBlank() || !task.projectName.isNullOrBlank()) {
                        Text(
                            text = listOfNotNull(task.clientName, task.projectName).joinToString(" • "),
                            fontSize = 12.sp,
                            color = Color.Gray
                        )
                    }

                    Text("Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("To-do", "In Progress", "Done", "Cancelled").forEach { s ->
                            FilterChip(
                                selected = status.equals(s, ignoreCase = true),
                                onClick = { status = s },
                                label = { Text(s, fontSize = 11.sp) }
                            )
                        }
                    }

                    // Assistance Staff (Optional) multi-select field
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Assistance Staff (Optional)",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF374151)
                            )
                            if (selectedAssistanceUids.isNotEmpty()) {
                                Text(
                                    text = "${selectedAssistanceUids.size} selected",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = CrestGreen
                                )
                            }
                        }

                        val selectedNames = selectedAssistanceUids.mapNotNull { staffNameByUid[it] }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                .background(Color.White)
                                .clickable { showAssistancePicker = true }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Group,
                                    contentDescription = null,
                                    tint = CrestGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (selectedNames.isNotEmpty()) {
                                        selectedNames.joinToString(", ")
                                    } else {
                                        "Select project staff for assistance..."
                                    },
                                    fontSize = 13.sp,
                                    color = if (selectedNames.isEmpty()) Color(0xFF9CA3AF) else Color(0xFF111827)
                                )
                            }
                            if (selectedAssistanceUids.isNotEmpty()) {
                                IconButton(
                                    onClick = { selectedAssistanceUids = emptyList() },
                                    modifier = Modifier.size(24.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Clear,
                                        contentDescription = "Clear",
                                        tint = Color(0xFF6B7280),
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(top = 4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.AccessTime,
                            contentDescription = null,
                            tint = CrestGreen,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "TIMING & TASK DETAILS",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest
                        )
                    }

                    DateTimePickerField(
                        label = "Time In (Date & Time)",
                        value = timeIn,
                        onValueChange = { timeIn = it }
                    )

                    DateTimePickerField(
                        label = "Time Out (Date & Time)",
                        value = timeOut,
                        onValueChange = { timeOut = it }
                    )

                    val durationText = remember(timeIn, timeOut) {
                        calculateDurationLabel(timeIn, timeOut)
                    }
                    if (durationText != null) {
                        val isInvalid = durationText == "Invalid range"
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (isInvalid) Color(0xFFFEE2E2) else CrestMintBg)
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.AccessTime,
                                contentDescription = null,
                                tint = if (isInvalid) Color(0xFFB91C1C) else CrestGreen,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "Calculated Duration: $durationText",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isInvalid) Color(0xFFB91C1C) else CrestForest
                            )
                        }
                    }

                    OutlinedTextField(
                        value = description,
                        onValueChange = { description = it },
                        label = { Text("Description / Notes") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = !isBusy,
                    onClick = {
                        onUpdateGeneralTask(
                            task.id,
                            status,
                            timeIn,
                            timeOut.ifBlank { null },
                            description,
                            selectedAssistanceUids
                        )
                        editingTask = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingTask = null }) {
                    Text("Cancel")
                }
            }
        )

        if (showAssistancePicker) {
            AlertDialog(
                onDismissRequest = { showAssistancePicker = false },
                title = {
                    Text("Select Assistance Staff", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                },
                text = {
                    if (projectStaffOnly.isEmpty()) {
                        Text(
                            text = "No active project staff available.",
                            fontSize = 13.sp,
                            color = Color.Gray
                        )
                    } else {
                        Column(
                            modifier = Modifier.verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            projectStaffOnly.forEach { staff ->
                                val checked = selectedAssistanceUids.contains(staff.uid)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (checked) CrestMintBg else Color.Transparent)
                                        .clickable {
                                            selectedAssistanceUids = if (checked) {
                                                selectedAssistanceUids.filterNot { it == staff.uid }
                                            } else {
                                                selectedAssistanceUids + staff.uid
                                            }
                                        }
                                        .padding(horizontal = 6.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Checkbox(
                                        checked = checked,
                                        onCheckedChange = { isChecked ->
                                            selectedAssistanceUids = if (isChecked) {
                                                if (selectedAssistanceUids.contains(staff.uid)) selectedAssistanceUids else selectedAssistanceUids + staff.uid
                                            } else {
                                                selectedAssistanceUids.filterNot { it == staff.uid }
                                            }
                                        },
                                        colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                                    )
                                    Column {
                                        Text(
                                            text = staff.displayName,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF111827)
                                        )
                                        if (staff.email.isNotBlank() && staff.email != staff.displayName) {
                                            Text(
                                                text = staff.email,
                                                fontSize = 11.sp,
                                                color = Color.Gray
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                confirmButton = {
                    Button(
                        onClick = { showAssistancePicker = false },
                        colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                    ) {
                        Text("Done")
                    }
                }
            )
        }
    }
}
