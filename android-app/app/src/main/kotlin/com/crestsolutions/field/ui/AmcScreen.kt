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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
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
fun AmcScreen(
    amcs: List<AmcItem>,
    isBusy: Boolean,
    focusedAmcId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onUpdatePpmVisit: (amcId: String, visitId: String, status: String, notes: String) -> Unit
) {
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Active") }
    var selectedAmcId by remember { mutableStateOf<String?>(null) }
    var editingVisit by remember { mutableStateOf<Pair<AmcItem, PpmVisitItem>?>(null) }

    LaunchedEffect(focusedAmcId, amcs) {
        if (!focusedAmcId.isNullOrBlank()) {
            val match = amcs.firstOrNull { it.id == focusedAmcId }
            if (match != null) {
                selectedAmcId = match.id
                onFocusConsumed()
            }
        }
    }

    val selectedAmc = remember(selectedAmcId, amcs) {
        selectedAmcId?.let { id -> amcs.firstOrNull { it.id == id } }
    }

    val filtered = remember(amcs, search, filter) {
        amcs.filter { amc ->
            val matchesFilter = filter == "All" || amc.status.equals(filter, ignoreCase = true)
            val matchesSearch = search.isBlank() ||
                amc.name.contains(search, ignoreCase = true) ||
                amc.clientName.contains(search, ignoreCase = true) ||
                amc.amcType.contains(search, ignoreCase = true) ||
                (amc.mccId ?: "").contains(search, ignoreCase = true)
            matchesFilter && matchesSearch
        }
    }

    val totalOpenPpms = remember(amcs) {
        amcs.sumOf { amc -> amc.ppmVisits.count { !it.status.equals("Completed", true) } }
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
                KpiMiniCard("AMCs", amcs.size.toString(), Modifier.weight(1f))
                KpiMiniCard("Active", amcs.count { it.status.equals("Active", true) }.toString(), Modifier.weight(1f))
                KpiMiniCard("Open PPMs", totalOpenPpms.toString(), Modifier.weight(1f))
            }
        }

        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("Active", "All", "Expired").forEach { tab ->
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
                placeholder = { Text("Search AMC, client, type, MCC ID...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No AMC contracts found",
                    subtitle = if (search.isNotBlank()) "Try another search keyword." else "Assigned AMC contracts will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { amc ->
                val completedPpms = amc.ppmVisits.count { it.status.equals("Completed", true) }
                val totalPpms = amc.ppmVisits.size.coerceAtLeast(amc.ppmFrequency)
                val progress = if (totalPpms > 0) (completedPpms.toFloat() / totalPpms.toFloat()).coerceIn(0f, 1f) else 0f
                val isExpired = amc.status.equals("Expired", true)

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { selectedAmcId = amc.id },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.5.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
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
                                        imageVector = Icons.Default.VerifiedUser,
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
                                    .background(if (isExpired) Color(0xFFFEE2E2) else CrestMintBg)
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = amc.status,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isExpired) Color(0xFFB91C1C) else CrestForest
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
                                    text = "${amc.startDate.ifBlank { "-" }} → ${amc.endDate.ifBlank { "-" }}",
                                    fontSize = 11.sp,
                                    color = Color.Gray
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

                        if (!amc.mccId.isNullOrBlank() || amc.totalCamera != null || amc.totalNVR != null) {
                            val specs = listOfNotNull(
                                amc.mccId?.let { "MCC: $it" },
                                amc.totalCamera?.let { "Cam: $it" },
                                amc.totalNVR?.let { "NVR: $it" }
                            ).joinToString(" • ")
                            if (specs.isNotBlank()) {
                                Text(text = specs, fontSize = 11.sp, color = Color(0xFF4B5563))
                            }
                        }

                        // PPM Progress Bar
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text("PPM Visits", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF374151))
                                Text(
                                    text = "$completedPpms / $totalPpms Completed",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = CrestForest
                                )
                            }
                            LinearProgressIndicator(
                                progress = { progress },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(6.dp)
                                    .clip(RoundedCornerShape(3.dp)),
                                color = CrestGreen,
                                trackColor = Color(0xFFE5E7EB)
                            )
                        }
                    }
                }
            }
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }

    // AMC Detail & PPM Visits List Dialog
    selectedAmc?.let { amc ->
        AlertDialog(
            onDismissRequest = { selectedAmcId = null },
            title = {
                Column {
                    Text(amc.name, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Text(
                        text = listOfNotNull(amc.clientName.takeIf { it.isNotBlank() }, amc.amcType).joinToString(" • "),
                        fontSize = 12.sp,
                        color = Color.Gray
                    )
                }
            },
            text = {
                Column(
                    modifier = Modifier
                        .heightIn(max = 380.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Period: ${amc.startDate.ifBlank { "-" }} to ${amc.endDate.ifBlank { "-" }}",
                        fontSize = 12.sp,
                        color = Color(0xFF374151)
                    )
                    if (!amc.mccId.isNullOrBlank()) {
                        Text("MCC ID: ${amc.mccId}", fontSize = 12.sp, color = Color(0xFF374151))
                    }

                    HorizontalDivider(color = Color(0xFFE5E7EB))

                    Text(
                        text = "PPM Visits (${amc.ppmVisits.size})",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = CrestForest
                    )

                    if (amc.ppmVisits.isEmpty()) {
                        Text("No PPM visits scheduled for this AMC.", fontSize = 12.sp, color = Color.Gray)
                    } else {
                        amc.ppmVisits.forEachIndexed { idx, visit ->
                            val (vBg, vFg) = when (visit.status.lowercase()) {
                                "completed" -> CrestMintBg to CrestForest
                                "missed" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                                else -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .clickable { editingVisit = amc to visit }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = "PPM #${idx + 1} • ${visit.scheduledDate.ifBlank { "No Date" }}",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF111827)
                                    )
                                    if (visit.assignedNames.isNotBlank()) {
                                        Text(
                                            text = visit.assignedNames,
                                            fontSize = 11.sp,
                                            color = Color.Gray,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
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
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(vBg)
                                            .padding(horizontal = 8.dp, vertical = 3.dp)
                                    ) {
                                        Text(
                                            text = visit.status,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = vFg
                                        )
                                    }
                                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { selectedAmcId = null }) {
                    Text("Close")
                }
            }
        )
    }

    // Update PPM Visit Dialog
    editingVisit?.let { (amc, visit) ->
        var status by remember(visit.id) { mutableStateOf(visit.status) }
        var notes by remember(visit.id) { mutableStateOf(visit.notes ?: "") }

        AlertDialog(
            onDismissRequest = { editingVisit = null },
            title = {
                Text("Update PPM Visit", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "${amc.name} • ${visit.scheduledDate}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = CrestForest
                    )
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
            },
            confirmButton = {
                Button(
                    enabled = !isBusy,
                    onClick = {
                        onUpdatePpmVisit(amc.id, visit.id, status, notes)
                        editingVisit = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                ) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingVisit = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}
