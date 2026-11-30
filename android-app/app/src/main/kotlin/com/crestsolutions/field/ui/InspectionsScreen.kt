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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.LocationCity
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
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
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

@Composable
fun InspectionsScreen(
    inspections: List<InspectionItemData>,
    isBusy: Boolean,
    focusedInspectionId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onUpdateInspection: (id: String, status: String, result: String?, summary: String) -> Unit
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                KpiMiniCard("Total", inspections.size.toString(), Modifier.weight(1f))
                KpiMiniCard("Scheduled", inspections.count { it.status.equals("Scheduled", true) }.toString(), Modifier.weight(1f))
                KpiMiniCard("Completed", inspections.count { it.status.equals("Completed", true) }.toString(), Modifier.weight(1f))
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Scheduled", "In Progress", "Completed").forEach { tab ->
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
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(if (isCompleted) CrestMintBg else Color(0xFFE0F2FE))
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = insp.status,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isCompleted) CrestForest else Color(0xFF0369A1)
                                )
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
                                Text(
                                    text = "Result: ${insp.result}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestForest
                                )
                            }
                        }

                        if (!insp.admccInspectorName.isNullOrBlank()) {
                            Text(
                                text = "ADMCC Inspector: ${insp.admccInspectorName}" +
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
        var status by remember(insp.id) { mutableStateOf(insp.status) }
        var result by remember(insp.id) { mutableStateOf(insp.result ?: "Pending") }
        var summary by remember(insp.id) { mutableStateOf(insp.summary) }

        AlertDialog(
            onDismissRequest = { editingInspection = null },
            title = { Text("Update Inspection", fontWeight = FontWeight.Bold, fontSize = 17.sp) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(insp.title, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = CrestForest)
                    Text("Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("Scheduled", "In Progress", "Completed").forEach { s ->
                            FilterChip(
                                selected = status.equals(s, ignoreCase = true),
                                onClick = { status = s },
                                label = { Text(s, fontSize = 11.sp) }
                            )
                        }
                    }

                    Text("Result", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("Pending", "Pass", "Fail").forEach { r ->
                            FilterChip(
                                selected = result.equals(r, ignoreCase = true),
                                onClick = { result = r },
                                label = { Text(r, fontSize = 11.sp) }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = summary,
                        onValueChange = { summary = it },
                        label = { Text("Inspection Summary / Notes") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = !isBusy,
                    onClick = {
                        onUpdateInspection(insp.id, status, result, summary)
                        editingInspection = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Text("Save")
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
