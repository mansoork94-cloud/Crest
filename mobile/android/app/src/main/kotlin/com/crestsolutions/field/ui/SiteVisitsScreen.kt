package com.crestsolutions.field.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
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
import com.crestsolutions.field.data.SiteVisitItem
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.filled.Add
import com.crestsolutions.field.ui.theme.CrestCardBorder
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

@Composable
fun SiteVisitsScreen(
    visits: List<SiteVisitItem>,
    isBusy: Boolean,
    focusedVisitId: String? = null,
    onFocusConsumed: () -> Unit = {},
    canRemind: Boolean = false,
    onRemind: (visitId: String?) -> Unit = {},
    canCreate: Boolean = false,
    onCreateNew: () -> Unit = {},
    onUpdateStatus: (visitId: String, status: String) -> Unit
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("planned") }

    LaunchedEffect(focusedVisitId, visits) {
        if (!focusedVisitId.isNullOrBlank()) {
            val match = visits.firstOrNull { it.id == focusedVisitId }
            if (match != null) {
                filter = "all"
                search = match.title
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(visits, search, filter) {
        visits.filter { v ->
            val matchesFilter = filter == "all" || v.status.equals(filter, ignoreCase = true)
            val matchesSearch = search.isBlank() ||
                v.title.contains(search, ignoreCase = true) ||
                (v.clientName ?: "").contains(search, ignoreCase = true) ||
                (v.projectName ?: "").contains(search, ignoreCase = true)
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
            val plannedCount = visits.count { it.status.equals("planned", true) }
            val completedCount = visits.count { it.status.equals("completed", true) }
            val pendingCount = visits.count {
                it.status.lowercase() !in setOf("completed", "cancelled", "closed")
            }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KpiMiniCard("Total", visits.size.toString(), Modifier.weight(1f), accent = CrestForest)
                    KpiMiniCard("Planned", plannedCount.toString(), Modifier.weight(1f), accent = Color(0xFFD97706))
                    KpiMiniCard("Completed", completedCount.toString(), Modifier.weight(1f), accent = CrestGreen)
                }
                if (canCreate || (canRemind && pendingCount > 0)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (canCreate) {
                            Button(
                                onClick = onCreateNew,
                                enabled = !isBusy,
                                modifier = Modifier.weight(1f).height(40.dp),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = CrestForest, contentColor = Color.White)
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.size(4.dp))
                                Text("New Site Visit", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (canRemind && pendingCount > 0) {
                            OutlinedButton(
                                onClick = { onRemind(null) },
                                enabled = !isBusy,
                                modifier = Modifier.weight(1f).height(40.dp),
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, Color(0xFFF59E0B))
                            ) {
                                Icon(Icons.Default.NotificationsActive, contentDescription = null, tint = Color(0xFFB45309), modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.size(4.dp))
                                Text(
                                    text = "Remind ($pendingCount)",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFB45309)
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            val plannedCount = visits.count { it.status.equals("planned", true) }
            val completedCount = visits.count { it.status.equals("completed", true) }
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(
                    "planned" to "Planned ($plannedCount)",
                    "completed" to "Completed ($completedCount)",
                    "all" to "All (${visits.size})"
                ).forEach { (key, label) ->
                    CrestFilterPill(
                        label = label,
                        selected = filter == key,
                        onClick = { filter = key }
                    )
                }
            }
        }

        item {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search site visit, client, project...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = CrestForest) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp)
            )
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No site visits found",
                    subtitle = "Scheduled field site visits will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { visit ->
                val isCompleted = visit.status.equals("completed", ignoreCase = true)
                val accentColor = if (isCompleted) CrestGreen else Color(0xFFD97706)
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, CrestCardBorder),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Row(modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                        Box(
                            modifier = Modifier
                                .width(4.dp)
                                .fillMaxHeight()
                                .background(accentColor)
                        )
                        Column(
                            modifier = Modifier.weight(1f).padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = visit.title,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                color = Color(0xFF111827),
                                modifier = Modifier.weight(1f)
                            )
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(20.dp))
                                    .background(if (isCompleted) CrestMintBg else Color(0xFFFEF3C7))
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = visit.status.replaceFirstChar { it.uppercase() },
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isCompleted) CrestForest else Color(0xFF92400E)
                                )
                            }
                        }

                        if (canRemind && !isCompleted && !visit.status.equals("cancelled", true)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                OutlinedButton(
                                    onClick = { onRemind(visit.id) },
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

                        if (!visit.clientName.isNullOrBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Default.Business, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(14.dp))
                                Text(
                                    text = visit.clientName + (visit.projectName?.let { " • $it" } ?: ""),
                                    fontSize = 12.sp,
                                    color = Color.DarkGray
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.Schedule, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(14.dp))
                            Text(
                                text = "${formatYmdForDisplay(visit.date).ifBlank { visit.date }}  •  ${formatHmForDisplay(visit.time).ifBlank { visit.time }}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF475569)
                            )
                        }

                        if (!visit.notes.isNullOrBlank()) {
                            Text(
                                text = visit.notes,
                                fontSize = 12.sp,
                                color = Color.Gray
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val hasMap = (visit.latitude != null && visit.longitude != null) || !visit.mapLocation.isNullOrBlank()
                            if (hasMap) {
                                OutlinedButton(
                                    onClick = {
                                        val uri = if (visit.latitude != null && visit.longitude != null) {
                                            "https://www.google.com/maps/search/?api=1&query=${visit.latitude},${visit.longitude}"
                                        } else {
                                            visit.mapLocation ?: ""
                                        }
                                        if (uri.isNotBlank()) {
                                            runCatching {
                                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(uri)))
                                            }
                                        }
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Default.LocationOn, contentDescription = null, modifier = Modifier.size(15.dp))
                                    Spacer(modifier = Modifier.size(4.dp))
                                    Text("Open Map", fontSize = 12.sp)
                                }
                            }

                            Button(
                                enabled = !isBusy,
                                onClick = {
                                    onUpdateStatus(visit.id, if (isCompleted) "planned" else "completed")
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (isCompleted) Color(0xFF6B7280) else CrestGreen
                                ),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.size(4.dp))
                                Text(if (isCompleted) "Reopen" else "Complete", fontSize = 12.sp)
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
