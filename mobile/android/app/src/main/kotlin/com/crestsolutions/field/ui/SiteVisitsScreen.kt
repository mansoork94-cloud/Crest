package com.crestsolutions.field.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MyLocation
import androidx.core.content.ContextCompat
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
    onUpdateStatus: (visitId: String, status: String) -> Unit,
    onUpdateSiteVisit: (visitId: String, status: String, notes: String, mapLocation: String) -> Unit = { _, _, _, _ -> }
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("planned") }
    var editingVisit by remember { mutableStateOf<SiteVisitItem?>(null) }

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
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingVisit = visit },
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
                                    editingVisit = visit
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = CrestForest
                                ),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(15.dp))
                                Spacer(modifier = Modifier.size(4.dp))
                                Text("Notes & Map", fontSize = 12.sp)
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

    editingVisit?.let { visit ->
        SiteVisitEditDialog(
            visit = visit,
            isBusy = isBusy,
            onDismiss = { editingVisit = null },
            onSave = { status, notes, mapLocation ->
                onUpdateSiteVisit(visit.id, status, notes, mapLocation)
                editingVisit = null
            }
        )
    }
}

@SuppressLint("MissingPermission")
private fun readLastKnownLocationUrl(context: Context): String? {
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
    val providers = lm.getProviders(true)
    var bestLoc: android.location.Location? = null
    for (p in providers) {
        val loc = runCatching { lm.getLastKnownLocation(p) }.getOrNull() ?: continue
        if (bestLoc == null || loc.accuracy < bestLoc.accuracy) {
            bestLoc = loc
        }
    }
    return bestLoc?.let {
        "https://www.google.com/maps/search/?api=1&query=${"%.6f".format(it.latitude)},${"%.6f".format(it.longitude)}"
    }
}

@Composable
private fun SiteVisitEditDialog(
    visit: SiteVisitItem,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSave: (status: String, notes: String, mapLocation: String) -> Unit
) {
    val context = LocalContext.current
    var status by remember(visit.id) { mutableStateOf(visit.status.ifBlank { "planned" }) }
    var mapLocation by remember(visit.id) {
        mutableStateOf(
            visit.mapLocation?.takeIf { it.isNotBlank() }
                ?: if (visit.latitude != null && visit.longitude != null) {
                    "https://www.google.com/maps/search/?api=1&query=${visit.latitude},${visit.longitude}"
                } else {
                    ""
                }
        )
    }
    var notes by remember(visit.id) { mutableStateOf(visit.notes ?: "") }
    var gpsError by remember { mutableStateOf<String?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            val url = readLastKnownLocationUrl(context)
            if (url != null) {
                mapLocation = url
                gpsError = null
            } else {
                gpsError = "GPS location unavailable on device. Please enter URL manually."
            }
        } else {
            gpsError = "Location permission is required to capture GPS."
        }
    }

    CrestModalDialog(
        title = "Site Visit Details",
        subtitle = listOfNotNull(visit.clientName, visit.projectName).joinToString(" • ").ifBlank { "General Site Visit" },
        icon = Icons.Default.LocationOn,
        onDismiss = onDismiss,
        footer = {
            CrestDialogFooter(
                confirmText = if (isBusy) "Saving..." else "Save Visit",
                onConfirm = { onSave(status, notes.trim(), mapLocation.trim()) },
                onCancel = onDismiss,
                confirmEnabled = !isBusy,
                confirmIcon = Icons.Default.Check
            )
        }
    ) {
        Text(visit.title, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF111827))
        Text(
            text = "${formatYmdForDisplay(visit.date).ifBlank { visit.date }}  •  ${formatHmForDisplay(visit.time).ifBlank { visit.time }}",
            fontSize = 12.sp,
            color = Color(0xFF475569)
        )

        Spacer(modifier = Modifier.height(6.dp))
        Text("Status", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf("planned", "completed", "cancelled").forEach { st ->
                val selected = status.equals(st, ignoreCase = true)
                FilterChip(
                    selected = selected,
                    onClick = { status = st },
                    label = { Text(st.replaceFirstChar { it.uppercase() }, fontSize = 12.sp) }
                )
            }
        }

        Spacer(modifier = Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Map Location URL", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    onClick = {
                        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        if (hasFine || hasCoarse) {
                            val url = readLastKnownLocationUrl(context)
                            if (url != null) {
                                mapLocation = url
                                gpsError = null
                            } else {
                                gpsError = "GPS location unavailable on device. Please enter URL manually."
                            }
                        } else {
                            permissionLauncher.launch(
                                arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                                )
                            )
                        }
                    },
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.height(32.dp)
                ) {
                    Icon(Icons.Default.MyLocation, contentDescription = null, modifier = Modifier.size(13.dp))
                    Spacer(modifier = Modifier.size(4.dp))
                    Text("Use GPS", fontSize = 11.sp)
                }
                if (mapLocation.isNotBlank()) {
                    OutlinedButton(
                        onClick = {
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(mapLocation.trim())))
                            }
                        },
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.height(32.dp)
                    ) {
                        Icon(Icons.Default.LocationOn, contentDescription = null, modifier = Modifier.size(13.dp))
                        Spacer(modifier = Modifier.size(4.dp))
                        Text("Open", fontSize = 11.sp)
                    }
                }
            }
        }
        OutlinedTextField(
            value = mapLocation,
            onValueChange = { mapLocation = it },
            placeholder = { Text("https://maps.google.com/...", fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp)
        )
        if (!gpsError.isNullOrBlank()) {
            Text(gpsError!!, fontSize = 11.sp, color = Color(0xFFB91C1C))
        }

        Spacer(modifier = Modifier.height(4.dp))
        Text("Visit Notes", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
        OutlinedTextField(
            value = notes,
            onValueChange = { notes = it },
            placeholder = { Text("Enter site visit details, observations, or findings...", fontSize = 12.sp) },
            minLines = 4,
            maxLines = 6,
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp)
        )
    }
}
