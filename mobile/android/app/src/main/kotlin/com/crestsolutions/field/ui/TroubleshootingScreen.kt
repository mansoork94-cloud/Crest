package com.crestsolutions.field.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.TroubleshootingItem
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.Duration
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun TroubleshootingScreen(
    items: List<TroubleshootingItem>,
    staffUsers: List<StaffUser>,
    isBusy: Boolean,
    focusedTroubleshootingId: String? = null,
    onFocusConsumed: () -> Unit = {},
    canRemind: Boolean = false,
    onRemind: (troubleshootingId: String?) -> Unit = {},
    canCreate: Boolean = false,
    onCreateNew: () -> Unit = {},
    onUpdateTroubleshooting: (
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        resolvedSummary: String,
        assistanceUids: List<String>
    ) -> Unit
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Pending") }
    var editingItem by remember { mutableStateOf<TroubleshootingItem?>(null) }
    val projectStaffOnly = remember(staffUsers) {
        staffUsers.filter { it.role.equals("project staff", ignoreCase = true) }
    }
    val staffNameByUid = remember(staffUsers) {
        staffUsers.associate { it.uid to it.displayName }
    }

    LaunchedEffect(focusedTroubleshootingId, items) {
        if (!focusedTroubleshootingId.isNullOrBlank()) {
            val match = items.firstOrNull { it.id == focusedTroubleshootingId }
            if (match != null) {
                editingItem = match
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(items, search, filter) {
        items.filter { ts ->
            val matchesFilter = filter == "All" || ts.status.equals(filter, ignoreCase = true)
            val matchesSearch = search.isBlank() ||
                ts.title.contains(search, ignoreCase = true) ||
                (ts.clientName ?: "").contains(search, ignoreCase = true) ||
                (ts.projectName ?: "").contains(search, ignoreCase = true) ||
                (ts.concernPerson ?: "").contains(search, ignoreCase = true)
            matchesFilter && matchesSearch
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item { Spacer(modifier = Modifier.height(4.dp)) }

        item {
            val unresolvedCount = items.count {
                it.status.lowercase() !in setOf("resolved", "completed", "cancelled", "closed")
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiMiniCard("Total", items.size.toString(), Modifier.weight(1f))
                    KpiMiniCard(
                        "Active",
                        unresolvedCount.toString(),
                        Modifier.weight(1f)
                    )
                    KpiMiniCard(
                        "Resolved",
                        items.count { it.status.equals("Resolved", true) }.toString(),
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
                        Text("+ New Troubleshooting", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
                if (canRemind && unresolvedCount > 0) {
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
                            text = "Remind Assigned Users ($unresolvedCount Unresolved)",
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
                listOf("Pending", "In Progress", "Resolved", "Cancelled", "All").forEach { tab ->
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
                placeholder = { Text("Search issue, client, project, contact...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No troubleshooting sessions",
                    subtitle = "Assigned troubleshooting tickets will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { ts ->
                val (badgeBg, badgeText) = when (ts.status.lowercase()) {
                    "resolved" -> CrestMintBg to CrestForest
                    "in progress" -> Color(0xFFE0F2FE) to Color(0xFF0369A1)
                    "cancelled" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                    else -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                }

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingItem = ts },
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
                            Text(
                                text = ts.title,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                color = Color(0xFF111827),
                                modifier = Modifier.weight(1f)
                            )
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(badgeBg)
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = ts.status,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = badgeText
                                )
                            }
                        }

                        if (canRemind && ts.status.lowercase() !in setOf("resolved", "completed", "cancelled", "closed")) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                OutlinedButton(
                                    onClick = { onRemind(ts.id) },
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

                        if (!ts.clientName.isNullOrBlank() || !ts.projectName.isNullOrBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Default.Business, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(14.dp))
                                Text(
                                    text = listOfNotNull(ts.clientName, ts.projectName).joinToString(" • "),
                                    fontSize = 12.sp,
                                    color = Color.DarkGray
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
                                Icon(Icons.Default.CalendarToday, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                                Text(
                                    text = buildString {
                                        val baseDate = ts.sessionDate.ifBlank { ts.date }.ifBlank { "No date" }
                                        append(baseDate)
                                        if (ts.timeIn.isNotBlank()) {
                                            append(" • In: ")
                                            append(formatDateTimeForDisplay(ts.timeIn))
                                        }
                                    },
                                    fontSize = 12.sp,
                                    color = Color.Gray
                                )
                            }
                            if (!ts.supportType.isNullOrBlank()) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(CrestMintBg)
                                        .padding(horizontal = 8.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = ts.supportType,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = CrestForest
                                    )
                                }
                            }
                        }

                        if (!ts.concernPerson.isNullOrBlank() || !ts.contactNumber.isNullOrBlank()) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(Icons.Default.Person, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(13.dp))
                                    Text(
                                        text = ts.concernPerson ?: "Contact",
                                        fontSize = 12.sp,
                                        color = Color.Gray
                                    )
                                }
                                if (!ts.contactNumber.isNullOrBlank()) {
                                    OutlinedButton(
                                        onClick = {
                                            runCatching {
                                                context.startActivity(
                                                    Intent(Intent.ACTION_DIAL, Uri.parse("tel:${ts.contactNumber}"))
                                                )
                                            }
                                        },
                                        shape = RoundedCornerShape(8.dp)
                                    ) {
                                        Icon(Icons.Default.Phone, contentDescription = null, modifier = Modifier.size(13.dp))
                                        Spacer(modifier = Modifier.size(4.dp))
                                        Text(ts.contactNumber, fontSize = 11.sp)
                                    }
                                }
                            }
                        }

                        val assistanceNames = ts.assistanceUids.mapNotNull { staffNameByUid[it] }
                        if (assistanceNames.isNotEmpty()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Default.Group, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                                Text(
                                    text = "Assistance: ${assistanceNames.joinToString(", ")}",
                                    fontSize = 12.sp,
                                    color = CrestForest,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }

                        if (!ts.issueNotes.isNullOrBlank()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = "ISSUE NOTES",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestForest
                                )
                                Text(
                                    text = ts.issueNotes,
                                    fontSize = 12.sp,
                                    color = Color(0xFF374151)
                                )
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }

    editingItem?.let { ts ->
        val isResolvedLocked = ts.status.equals("Resolved", ignoreCase = true)
        var status by remember(ts.id) { mutableStateOf(ts.status) }
        var timeIn by remember(ts.id) { mutableStateOf(ts.timeIn) }
        var timeOut by remember(ts.id) { mutableStateOf(ts.timeOut ?: "") }
        var resolvedSummary by remember(ts.id) { mutableStateOf(ts.resolvedSummary ?: "") }
        var selectedAssistanceUids by remember(ts.id) { mutableStateOf(ts.assistanceUids) }
        var showAssistancePicker by remember(ts.id) { mutableStateOf(false) }

        AlertDialog(
            onDismissRequest = { editingItem = null },
            title = {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.Build, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(18.dp))
                    Text("Update Troubleshooting", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(ts.title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = CrestForest)

                    if (!ts.clientName.isNullOrBlank() || !ts.projectName.isNullOrBlank()) {
                        Text(
                            text = listOfNotNull(ts.clientName, ts.projectName).joinToString(" • "),
                            fontSize = 12.sp,
                            color = Color.Gray
                        )
                    }

                    if (isResolvedLocked) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFFFEF3C7))
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                        ) {
                            Text(
                                text = "Resolved session is locked. Only Resolution Summary can be amended.",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color(0xFF92400E)
                            )
                        }
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFF8FAFC))
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "ISSUE NOTES",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = CrestForest
                        )
                        Text(
                            text = ts.issueNotes?.takeIf { it.isNotBlank() } ?: "No issue notes provided.",
                            fontSize = 12.sp,
                            color = Color(0xFF1F2937)
                        )
                    }

                    Text("Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("Pending", "In Progress", "Resolved", "Cancelled").forEach { s ->
                            FilterChip(
                                selected = status.equals(s, ignoreCase = true),
                                onClick = { if (!isResolvedLocked) status = s },
                                enabled = !isResolvedLocked,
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
                                color = if (isResolvedLocked) Color(0xFF9CA3AF) else Color(0xFF374151)
                            )
                            if (selectedAssistanceUids.isNotEmpty()) {
                                Text(
                                    text = "${selectedAssistanceUids.size} selected",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (isResolvedLocked) Color(0xFF9CA3AF) else CrestGreen
                                )
                            }
                        }

                        val selectedNames = selectedAssistanceUids.mapNotNull { staffNameByUid[it] }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                                .background(if (isResolvedLocked) Color(0xFFF3F4F6) else Color.White)
                                .then(
                                    if (!isResolvedLocked) {
                                        Modifier.clickable { showAssistancePicker = true }
                                    } else {
                                        Modifier
                                    }
                                )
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
                                    tint = if (isResolvedLocked) Color(0xFF9CA3AF) else CrestGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (selectedNames.isNotEmpty()) {
                                        selectedNames.joinToString(", ")
                                    } else {
                                        "Select assistant staff..."
                                    },
                                    fontSize = 13.sp,
                                    color = when {
                                        isResolvedLocked -> Color(0xFF6B7280)
                                        selectedNames.isEmpty() -> Color(0xFF9CA3AF)
                                        else -> Color(0xFF111827)
                                    }
                                )
                            }
                            if (selectedAssistanceUids.isNotEmpty() && !isResolvedLocked) {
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

                    DateTimePickerField(
                        label = "Time In (Date & Time)",
                        value = timeIn,
                        enabled = !isResolvedLocked,
                        onValueChange = { if (!isResolvedLocked) timeIn = it }
                    )

                    DateTimePickerField(
                        label = "Time Out (Date & Time)",
                        value = timeOut,
                        enabled = !isResolvedLocked,
                        onValueChange = { if (!isResolvedLocked) timeOut = it }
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
                        value = resolvedSummary,
                        onValueChange = { resolvedSummary = it },
                        label = { Text("Resolution Summary") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = !isBusy,
                    onClick = {
                        if (isResolvedLocked) {
                            onUpdateTroubleshooting(
                                ts.id,
                                ts.status,
                                ts.timeIn,
                                ts.timeOut,
                                resolvedSummary,
                                ts.assistanceUids
                            )
                        } else {
                            onUpdateTroubleshooting(
                                ts.id,
                                status,
                                timeIn,
                                timeOut.ifBlank { null },
                                resolvedSummary,
                                selectedAssistanceUids
                            )
                        }
                        editingItem = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingItem = null }) {
                    Text("Cancel")
                }
            }
        )

        if (showAssistancePicker && !isResolvedLocked) {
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

private val ISO_LOCAL_DATE_TIME_FORMAT: DateTimeFormatter =
    DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm", Locale.US)

private val DISPLAY_DATE_TIME_FORMAT: DateTimeFormatter =
    DateTimeFormatter.ofPattern("dd/MM/yyyy hh:mm a", Locale.US)

private fun parseLocalDateTimeOrNull(raw: String?): LocalDateTime? {
    if (raw.isNullOrBlank()) return null
    val trimmed = raw.trim()
    return runCatching { LocalDateTime.parse(trimmed, ISO_LOCAL_DATE_TIME_FORMAT) }.getOrNull()
        ?: runCatching { LocalDateTime.parse(trimmed) }.getOrNull()
}

internal fun formatDateTimeForDisplay(raw: String?): String {
    if (raw.isNullOrBlank()) return ""
    val parsed = parseLocalDateTimeOrNull(raw) ?: return raw
    return parsed.format(DISPLAY_DATE_TIME_FORMAT)
}

internal fun calculateDurationLabel(timeIn: String, timeOut: String): String? {
    val start = parseLocalDateTimeOrNull(timeIn) ?: return null
    val end = parseLocalDateTimeOrNull(timeOut) ?: return null
    val minutes = Duration.between(start, end).toMinutes()
    if (minutes < 0) return "Invalid range"
    return "${minutes / 60}h ${minutes % 60}m"
}

private fun openDateTimePicker(
    context: Context,
    initialValue: String,
    onPicked: (String) -> Unit
) {
    val initial = parseLocalDateTimeOrNull(initialValue) ?: LocalDateTime.now()
    DatePickerDialog(
        context,
        { _, year, month, dayOfMonth ->
            TimePickerDialog(
                context,
                { _, hourOfDay, minute ->
                    val picked = LocalDateTime.of(year, month + 1, dayOfMonth, hourOfDay, minute)
                    onPicked(picked.format(ISO_LOCAL_DATE_TIME_FORMAT))
                },
                initial.hour,
                initial.minute,
                false
            ).show()
        },
        initial.year,
        initial.monthValue - 1,
        initial.dayOfMonth
    ).show()
}

@Composable
internal fun DateTimePickerField(
    label: String,
    value: String,
    enabled: Boolean = true,
    onValueChange: (String) -> Unit
) {
    val context = LocalContext.current
    val displayValue = remember(value) { formatDateTimeForDisplay(value) }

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
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = if (enabled) Color(0xFF374151) else Color(0xFF9CA3AF)
            )
            if (enabled) {
                Text(
                    text = "Set Now",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = CrestGreen,
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .clickable {
                            onValueChange(LocalDateTime.now().format(ISO_LOCAL_DATE_TIME_FORMAT))
                        }
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                )
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                .background(if (enabled) Color.White else Color(0xFFF3F4F6))
                .then(
                    if (enabled) {
                        Modifier.clickable { openDateTimePicker(context, value, onValueChange) }
                    } else {
                        Modifier
                    }
                )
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
                    imageVector = Icons.Default.CalendarToday,
                    contentDescription = null,
                    tint = if (enabled) CrestGreen else Color(0xFF9CA3AF),
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = displayValue.ifBlank { "dd/mm/yyyy --:-- --" },
                    fontSize = 13.sp,
                    color = when {
                        !enabled -> Color(0xFF6B7280)
                        displayValue.isBlank() -> Color(0xFF9CA3AF)
                        else -> Color(0xFF111827)
                    }
                )
            }

            if (value.isNotBlank() && enabled) {
                IconButton(
                    onClick = { onValueChange("") },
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
}
