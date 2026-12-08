package com.crestsolutions.field.ui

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.EventRepeat
import androidx.compose.material.icons.filled.Group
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AmcItem
import com.crestsolutions.field.data.PpmVisitItem
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

@Composable
fun PpmScreen(
    amcs: List<AmcItem>,
    isBusy: Boolean,
    focusedAmcId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onUpdatePpmVisit: (amcId: String, visitId: String, status: String, notes: String) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Scheduled") }
    var editingVisit by remember { mutableStateOf<Pair<AmcItem, PpmVisitItem>?>(null) }

    // Only list PPM visits assigned to the logged-in user
    val assignedPpms = remember(amcs) {
        amcs.flatMap { amc ->
            amc.ppmVisits
                .filter { it.isAssignedToMe }
                .map { visit -> amc to visit }
        }.sortedBy { (_, visit) -> visit.scheduledDate }
    }

    LaunchedEffect(focusedAmcId, amcs) {
        if (!focusedAmcId.isNullOrBlank()) {
            val match = assignedPpms.firstOrNull { (amc, visit) ->
                amc.id == focusedAmcId || visit.id == focusedAmcId
            } ?: amcs.firstOrNull { it.id == focusedAmcId }?.let { amc ->
                amc.ppmVisits.firstOrNull()?.let { v -> amc to v }
            }
            if (match != null) {
                filter = "All"
                editingVisit = match
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(assignedPpms, search, filter) {
        assignedPpms.filter { (amc, visit) ->
            val matchesFilter = filter == "All" || visit.status.equals(filter, ignoreCase = true)
            val matchesSearch = search.isBlank() ||
                amc.name.contains(search, ignoreCase = true) ||
                amc.clientName.contains(search, ignoreCase = true) ||
                amc.amcType.contains(search, ignoreCase = true) ||
                (amc.mccId ?: "").contains(search, ignoreCase = true) ||
                visit.scheduledDate.contains(search, ignoreCase = true) ||
                (visit.notes ?: "").contains(search, ignoreCase = true)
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                KpiMiniCard("Assigned", assignedPpms.size.toString(), Modifier.weight(1f))
                KpiMiniCard(
                    "Scheduled",
                    assignedPpms.count { it.second.status.equals("Scheduled", true) }.toString(),
                    Modifier.weight(1f)
                )
                KpiMiniCard(
                    "Completed",
                    assignedPpms.count { it.second.status.equals("Completed", true) }.toString(),
                    Modifier.weight(1f)
                )
            }
        }

        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("Scheduled", "Completed", "Missed", "All").forEach { tab ->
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
                placeholder = { Text("Search AMC, client, date, notes...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No assigned PPM visits",
                    subtitle = if (search.isNotBlank()) "Try a different search keyword." else "PPM visits assigned to you will appear here."
                )
            }
        } else {
            items(filtered, key = { (amc, visit) -> "${amc.id}-${visit.id}" }) { (amc, visit) ->
                val (badgeBg, badgeFg) = when (visit.status.lowercase()) {
                    "completed" -> CrestMintBg to CrestForest
                    "missed" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                    else -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                }

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingVisit = amc to visit },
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
                                        imageVector = Icons.Default.EventRepeat,
                                        contentDescription = null,
                                        tint = CrestForest,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = amc.name,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp,
                                        color = Color(0xFF111827),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (amc.clientName.isNotBlank()) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Icon(Icons.Default.Business, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(12.dp))
                                            Text(
                                                text = amc.clientName,
                                                fontSize = 12.sp,
                                                color = Color.Gray,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }
                            }

                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(badgeBg)
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = visit.status,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = badgeFg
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
                                    text = "Scheduled: ${visit.scheduledDate.ifBlank { "No date" }}",
                                    fontSize = 12.sp,
                                    color = Color(0xFF374151),
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFF3F4F6))
                                    .padding(horizontal = 7.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = amc.amcType,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color(0xFF374151)
                                )
                            }
                        }

                        if (visit.assignedNames.isNotBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Icon(Icons.Default.Group, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(13.dp))
                                Text(
                                    text = visit.assignedNames,
                                    fontSize = 11.sp,
                                    color = CrestForest,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        if (!visit.notes.isNullOrBlank()) {
                            Text(
                                text = visit.notes,
                                fontSize = 11.sp,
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

    editingVisit?.let { (amc, visit) ->
        var status by remember(visit.id) { mutableStateOf(visit.status) }
        var notes by remember(visit.id) { mutableStateOf(visit.notes ?: "") }

        CrestModalDialog(
            title = "Update PPM Visit",
            subtitle = "${amc.name} • ${visit.scheduledDate}",
            onDismiss = { editingVisit = null },
            footer = {
                CrestDialogFooter(
                    confirmText = "Save",
                    confirmEnabled = !isBusy,
                    onCancel = { editingVisit = null },
                    onConfirm = {
                        onUpdatePpmVisit(amc.id, visit.id, status, notes)
                        editingVisit = null
                    }
                )
            }
        ) {
                    if (amc.clientName.isNotBlank()) {
                        Text(amc.clientName, fontSize = 12.sp, color = Color.Gray)
                    }
                    Text("Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("Scheduled", "Completed", "Missed").forEach { s ->
                            FilterChip(
                                selected = status.equals(s, ignoreCase = true),
                                onClick = { status = s },
                                label = { Text(s, fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Visit Notes") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
        }
    }
}
