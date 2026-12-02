package com.crestsolutions.field.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.LocationCity
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.InspectionItemData
import com.crestsolutions.field.data.InspectionUpdatePayload
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

private val INSPECTION_TYPES = listOf("ADMCC", "SIRA", "NONE")
private val INSPECTION_STATUSES = listOf("Scheduled", "In Progress", "Completed", "Cancelled")
private val INSPECTION_RESULTS = listOf("Complied", "Failed")

@Composable
fun InspectionsScreen(
    inspections: List<InspectionItemData>,
    isBusy: Boolean,
    focusedInspectionId: String? = null,
    onFocusConsumed: () -> Unit = {},
    canRemind: Boolean = false,
    onRemind: (inspectionId: String?) -> Unit = {},
    canCreate: Boolean = false,
    onCreateNew: () -> Unit = {},
    onUpdateInspection: (id: String, updates: InspectionUpdatePayload) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("All") }
    var editingInspection by remember { mutableStateOf<InspectionItemData?>(null) }

    LaunchedEffect(focusedInspectionId, inspections) {
        if (!focusedInspectionId.isNullOrBlank()) {
            val match = inspections.firstOrNull { it.id == focusedInspectionId }
            if (match != null) {
                editingInspection = match
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(inspections, search, filter) {
        inspections.filter { item ->
            val matchesFilter = filter == "All" || item.status.equals(filter, ignoreCase = true)
            val matchesSearch = search.isBlank() ||
                item.title.contains(search, ignoreCase = true) ||
                item.siteName.contains(search, ignoreCase = true) ||
                (item.inspectionType ?: "").contains(search, ignoreCase = true) ||
                (item.admccInspectorName ?: "").contains(search, ignoreCase = true)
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
            val pendingCount = inspections.count {
                it.status.lowercase() !in setOf("completed", "cancelled", "closed")
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiMiniCard("Total", inspections.size.toString(), Modifier.weight(1f))
                    KpiMiniCard("Scheduled", inspections.count { it.status.equals("Scheduled", true) }.toString(), Modifier.weight(1f))
                    KpiMiniCard("Completed", inspections.count { it.status.equals("Completed", true) }.toString(), Modifier.weight(1f))
                }
                if (canCreate) {
                    Button(
                        onClick = onCreateNew,
                        enabled = !isBusy,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CrestGreen, contentColor = Color.White)
                    ) {
                        Text("+ New Inspection", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
                if (canRemind && pendingCount > 0) {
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
                            text = "Remind Assigned Users ($pendingCount Pending)",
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
                (listOf("All") + INSPECTION_STATUSES).forEach { tab ->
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
                placeholder = { Text("Search inspection, site, inspector...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No inspections found",
                    subtitle = "Scheduled site inspections will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { insp ->
                val isCompleted = insp.status.equals("Completed", ignoreCase = true)
                val isCancelled = insp.status.equals("Cancelled", ignoreCase = true)
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingInspection = insp },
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
                                text = insp.title,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                color = Color(0xFF111827),
                                modifier = Modifier.weight(1f)
                            )
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (!insp.inspectionType.isNullOrBlank()) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(20.dp))
                                            .background(Color(0xFFF3F4F6))
                                            .padding(horizontal = 8.dp, vertical = 3.dp)
                                    ) {
                                        Text(
                                            text = insp.inspectionType,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = Color(0xFF374151)
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(20.dp))
                                        .background(
                                            when {
                                                isCompleted -> CrestMintBg
                                                isCancelled -> Color(0xFFFEE2E2)
                                                else -> Color(0xFFE0F2FE)
                                            }
                                        )
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = insp.status,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = when {
                                            isCompleted -> CrestForest
                                            isCancelled -> Color(0xFFB91C1C)
                                            else -> Color(0xFF0369A1)
                                        }
                                    )
                                }
                            }
                        }

                        if (canRemind && !isCompleted && !isCancelled) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                OutlinedButton(
                                    onClick = { onRemind(insp.id) },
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

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.LocationCity, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(14.dp))
                            Text(text = insp.siteName.ifBlank { "Site N/A" }, fontSize = 12.sp, color = Color.DarkGray)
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
                                Text(text = insp.date.ifBlank { "No date" }, fontSize = 12.sp, color = Color.Gray)
                            }
                            if (!insp.result.isNullOrBlank()) {
                                val isFailed = insp.result.equals("Failed", ignoreCase = true)
                                Text(
                                    text = "Result: ${insp.result}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isFailed) Color(0xFFB91C1C) else CrestForest
                                )
                            }
                        }

                        if (!insp.admccInspectorName.isNullOrBlank()) {
                            Text(
                                text = "Inspector: ${insp.admccInspectorName}" +
                                    (insp.admccInspectorMobile?.let { " ($it)" } ?: ""),
                                fontSize = 11.sp,
                                color = Color.Gray
                            )
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }

    editingInspection?.let { insp ->
        var inspectionType by remember(insp.id) {
            mutableStateOf(
                INSPECTION_TYPES.firstOrNull { it.equals(insp.inspectionType, ignoreCase = true) } ?: "ADMCC"
            )
        }
        var title by remember(insp.id) { mutableStateOf(insp.title) }
        var date by remember(insp.id) { mutableStateOf(insp.date) }
        var status by remember(insp.id) { mutableStateOf(insp.status.ifBlank { "Scheduled" }) }
        var result by remember(insp.id) {
            mutableStateOf(
                INSPECTION_RESULTS.firstOrNull { it.equals(insp.result, ignoreCase = true) } ?: ""
            )
        }
        var inspectorName by remember(insp.id) { mutableStateOf(insp.admccInspectorName ?: "") }
        var inspectorMobile by remember(insp.id) { mutableStateOf(insp.admccInspectorMobile ?: "") }
        var summary by remember(insp.id) { mutableStateOf(insp.summary) }

        val isCompleted = status.equals("Completed", ignoreCase = true)
        val resultMissing = isCompleted && result.isBlank()
        val canSave = !isBusy && title.isNotBlank() && date.isNotBlank() && !resultMissing

        AlertDialog(
            onDismissRequest = { editingInspection = null },
            title = { Text("Edit Inspection", fontWeight = FontWeight.Bold, fontSize = 17.sp) },
            text = {
                Column(
                    modifier = Modifier
                        .heightIn(max = 460.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Inspection Type", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        INSPECTION_TYPES.forEach { t ->
                            FilterChip(
                                selected = inspectionType == t,
                                onClick = { inspectionType = t },
                                label = { Text(t, fontSize = 11.sp) }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Inspection Site / Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = date,
                        onValueChange = { date = it },
                        label = { Text("Inspection Date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    Text("Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        INSPECTION_STATUSES.forEach { s ->
                            FilterChip(
                                selected = status.equals(s, ignoreCase = true),
                                onClick = { status = s },
                                label = { Text(s, fontSize = 11.sp) }
                            )
                        }
                    }

                    if (isCompleted) {
                        Text("Inspection Result", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            INSPECTION_RESULTS.forEach { r ->
                                FilterChip(
                                    selected = result.equals(r, ignoreCase = true),
                                    onClick = { result = r },
                                    label = { Text(r, fontSize = 11.sp) }
                                )
                            }
                        }
                        if (resultMissing) {
                            Text(
                                text = "Result is required when status is Completed.",
                                fontSize = 11.sp,
                                color = Color(0xFFB91C1C)
                            )
                        }
                    }

                    OutlinedTextField(
                        value = inspectorName,
                        onValueChange = { inspectorName = it },
                        label = { Text("Inspector Name (Optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = inspectorMobile,
                        onValueChange = { inspectorMobile = it },
                        label = { Text("Mobile Number (Optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = summary,
                        onValueChange = { summary = it },
                        label = { Text("Overall Summary & Recommendations") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = canSave,
                    onClick = {
                        onUpdateInspection(
                            insp.id,
                            InspectionUpdatePayload(
                                title = title.trim(),
                                siteId = insp.siteId.ifBlank { title.trim() },
                                siteName = title.trim(),
                                clientId = insp.clientId,
                                date = date.trim(),
                                status = status,
                                result = if (isCompleted) result.ifBlank { null } else null,
                                inspectionType = inspectionType,
                                admccInspectorName = inspectorName.trim(),
                                admccInspectorMobile = inspectorMobile.trim(),
                                summary = summary.trim()
                            )
                        )
                        editingInspection = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Text("Save Changes")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingInspection = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}
