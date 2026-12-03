package com.crestsolutions.field.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.filled.AddCircleOutline
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Login
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.crestsolutions.field.data.AttendanceRecord
import com.crestsolutions.field.data.AttendanceRequestItem
import com.crestsolutions.field.data.UserSession
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val REQUEST_TYPES = listOf(
    "Leave",
    "Missed Check-In",
    "Missed Check-Out",
    "Time Correction",
    "Off-Day Swap",
    "Overtime",
    "Half Day"
)

private val LEAVE_TYPE_OPTIONS = listOf(
    "Leave" to "Regular Leave / Off-Day",
    "Day in Lieu" to "Day in Lieu (Comp-Off)",
    "Advance Leave" to "Advance Leave",
    "Annual Leave" to "Annual Leave",
    "Sick Leave" to "Sick Leave",
    "Emergency Leave" to "Emergency Leave"
)

@Composable
fun AttendanceScreen(
    attendances: List<AttendanceRecord>,
    requests: List<AttendanceRequestItem>,
    canApproveRequests: Boolean,
    currentUser: UserSession,
    isBusy: Boolean,
    onCheckIn: (Double?, Double?) -> Unit,
    onCheckOut: (String, Double?, Double?) -> Unit,
    onLoadRequests: () -> Unit,
    onSubmitRequest: (
        requestType: String,
        startDate: String,
        endDate: String,
        requestedTimeIn: String?,
        requestedTimeOut: String?,
        swapWithDate: String?,
        reason: String
    ) -> Unit,
    onReviewRequest: (requestId: String, status: String) -> Unit
) {
    val context = LocalContext.current
    val today = remember { LocalDate.now().toString() }
    val todayRecord = remember(attendances, today) {
        attendances.firstOrNull { it.date == today }
    }
    val isCheckedIn = todayRecord != null && todayRecord.checkOutTime.isNullOrBlank()
    var pendingAction by remember { mutableStateOf<String?>(null) }
    var subTab by remember { mutableIntStateOf(0) } // 0 = Check-In, 1 = Requests

    // New Request Dialog state
    var showNewRequestDialog by remember { mutableStateOf(false) }
    var reqType by remember { mutableStateOf("Leave") }
    var leaveSubType by remember { mutableStateOf("") }
    var startDate by remember { mutableStateOf(today) }
    var endDate by remember { mutableStateOf(today) }
    var timeIn by remember { mutableStateOf("09:00") }
    var timeOut by remember { mutableStateOf("18:00") }
    var swapDate by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        onLoadRequests()
    }

    val pendingCount = remember(requests) { requests.count { it.status == "Pending" } }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        val loc = getBestLastKnownLocation(context)
        when (pendingAction) {
            "in" -> onCheckIn(loc?.latitude, loc?.longitude)
            "out" -> todayRecord?.let { onCheckOut(it.id, loc?.latitude, loc?.longitude) }
        }
        pendingAction = null
    }

    fun triggerLocationAction(action: String) {
        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (hasFine || hasCoarse) {
            val loc = getBestLastKnownLocation(context)
            if (action == "in") onCheckIn(loc?.latitude, loc?.longitude)
            else todayRecord?.let { onCheckOut(it.id, loc?.latitude, loc?.longitude) }
        } else {
            pendingAction = action
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Sub-tab switcher
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilterChip(
                selected = subTab == 0,
                onClick = { subTab = 0 },
                label = { Text("Check-In", fontSize = 12.sp, fontWeight = FontWeight.Bold) },
                modifier = Modifier.weight(1f)
            )
            FilterChip(
                selected = subTab == 1,
                onClick = {
                    subTab = 1
                    onLoadRequests()
                },
                label = {
                    Text(
                        text = if (pendingCount > 0) "Requests ($pendingCount)" else "Requests",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                },
                modifier = Modifier.weight(1f)
            )
        }

        if (subTab == 0) {
            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                    ) {
                        Column(modifier = Modifier.fillMaxWidth()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(Brush.horizontalGradient(listOf(CrestGreen, CrestForest)))
                                    .padding(18.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "TODAY • $today",
                                            color = Color.White.copy(alpha = 0.85f),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Spacer(modifier = Modifier.height(4.dp))
                                        Text(
                                            text = if (isCheckedIn) "On Duty (Checked In)" else "Off Duty",
                                            color = Color.White,
                                            fontSize = 20.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        if (todayRecord != null) {
                                            Text(
                                                text = "In: ${formatIsoTime(todayRecord.checkInTime)}" +
                                                    if (!todayRecord.checkOutTime.isNullOrBlank()) "  •  Out: ${formatIsoTime(todayRecord.checkOutTime)}" else "",
                                                color = Color.White.copy(alpha = 0.9f),
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                    Icon(
                                        imageVector = if (isCheckedIn) Icons.Default.CheckCircle else Icons.Default.AccessTime,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(36.dp)
                                    )
                                }
                            }

                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.LocationOn,
                                        contentDescription = null,
                                        tint = CrestGreen,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = "GPS location is automatically captured on check-in and check-out.",
                                        fontSize = 12.sp,
                                        color = Color.Gray
                                    )
                                }

                                Button(
                                    onClick = { triggerLocationAction(if (isCheckedIn) "out" else "in") },
                                    enabled = !isBusy,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (isCheckedIn) Color(0xFFDC2626) else CrestGreen
                                    )
                                ) {
                                    if (isBusy) {
                                        CircularProgressIndicator(
                                            color = Color.White,
                                            strokeWidth = 2.dp,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    } else {
                                        Icon(
                                            imageVector = if (isCheckedIn) Icons.Default.Logout else Icons.Default.Login,
                                            contentDescription = null,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(modifier = Modifier.size(8.dp))
                                        Text(
                                            text = if (isCheckedIn) "Check Out Now" else "Check In Now",
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }

                                OutlinedButton(
                                    onClick = {
                                        reqType = "Leave"
                                        startDate = today
                                        endDate = today
                                        showNewRequestDialog = true
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Send,
                                        contentDescription = null,
                                        tint = CrestForest,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.size(8.dp))
                                    Text(
                                        text = "Submit Leave / Punch Request to Admin",
                                        color = CrestForest,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }
                    }
                }

                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        KpiMiniCard(
                            label = "Total Logs",
                            value = attendances.size.toString(),
                            modifier = Modifier.weight(1f)
                        )
                        KpiMiniCard(
                            label = "Completed",
                            value = attendances.count { !it.checkOutTime.isNullOrBlank() }.toString(),
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                item {
                    Text(
                        text = "RECENT ATTENDANCE HISTORY",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = CrestForest,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                if (attendances.isEmpty()) {
                    item {
                        EmptyStateCard(
                            title = "No attendance records yet",
                            subtitle = "Tap Check In Now above to log your first shift."
                        )
                    }
                } else {
                    items(attendances.take(25), key = { it.id }) { record ->
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = record.date,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp,
                                        color = Color(0xFF111827)
                                    )
                                    Text(
                                        text = "In: ${formatIsoTime(record.checkInTime)}  •  Out: ${
                                            if (!record.checkOutTime.isNullOrBlank()) formatIsoTime(record.checkOutTime) else "Active"
                                        }",
                                        fontSize = 12.sp,
                                        color = Color.Gray
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(20.dp))
                                        .background(
                                            if (record.checkOutTime.isNullOrBlank()) CrestMintBg else Color(0xFFF3F4F6)
                                        )
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = if (record.checkOutTime.isNullOrBlank()) "Active" else "Done",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (record.checkOutTime.isNullOrBlank()) CrestForest else Color.DarkGray
                                    )
                                }
                            }
                        }
                    }
                }
                item { Spacer(modifier = Modifier.height(16.dp)) }
            }
        } else {
            // REQUESTS SUB-TAB
            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                item {
                    Button(
                        onClick = {
                            reqType = "Leave"
                            startDate = today
                            endDate = today
                            showNewRequestDialog = true
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = CrestForest)
                    ) {
                        Icon(
                            imageVector = Icons.Default.AddCircleOutline,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.size(8.dp))
                        Text("New Request to Admin", fontWeight = FontWeight.Bold)
                    }
                }

                if (requests.isEmpty()) {
                    item {
                        EmptyStateCard(
                            title = "No requests yet",
                            subtitle = "Submit leave, missed punch, time correction, or overtime requests here."
                        )
                    }
                } else {
                    items(requests, key = { it.id }) { req ->
                        val (badgeBg, badgeFg) = when (req.status) {
                            "Approved" -> CrestMintBg to CrestForest
                            "Rejected" -> Color(0xFFFEE2E2) to Color(0xFFB91C1C)
                            else -> Color(0xFFFEF3C7) to Color(0xFF92400E)
                        }
                        val showApproveRow =
                            canApproveRequests && req.status == "Pending" && req.userId != currentUser.uid

                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (canApproveRequests) "${req.userName} • ${req.requestType}" else req.requestType,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp,
                                        color = Color(0xFF111827),
                                        modifier = Modifier.weight(1f)
                                    )
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(14.dp))
                                            .background(badgeBg)
                                            .padding(horizontal = 8.dp, vertical = 3.dp)
                                    ) {
                                        Text(
                                            text = req.status.uppercase(),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = badgeFg
                                        )
                                    }
                                }

                                Text(
                                    text = "Date: " + (if (req.startDate == req.endDate) req.startDate else "${req.startDate} → ${req.endDate}") +
                                        if (!req.requestedTimeIn.isNullOrBlank() || !req.requestedTimeOut.isNullOrBlank()) {
                                            " (${req.requestedTimeIn ?: "--"} - ${req.requestedTimeOut ?: "--"})"
                                        } else "",
                                    fontSize = 12.sp,
                                    color = Color.Gray
                                )
                                Text(
                                    text = req.reason,
                                    fontSize = 12.sp,
                                    color = Color(0xFF374151)
                                )
                                if (!req.adminNote.isNullOrBlank()) {
                                    Text(
                                        text = "Admin Note: ${req.adminNote}",
                                        fontSize = 11.sp,
                                        color = CrestForest,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(CrestMintBg)
                                            .padding(6.dp)
                                    )
                                }

                                if (showApproveRow) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = 4.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Button(
                                            onClick = { onReviewRequest(req.id, "Approved") },
                                            enabled = !isBusy,
                                            modifier = Modifier.weight(1f),
                                            shape = RoundedCornerShape(8.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
                                        ) {
                                            Text("Approve", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        }
                                        Button(
                                            onClick = { onReviewRequest(req.id, "Rejected") },
                                            enabled = !isBusy,
                                            modifier = Modifier.weight(1f),
                                            shape = RoundedCornerShape(8.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                                        ) {
                                            Text("Reject", fontSize = 12.sp, fontWeight = FontWeight.Bold)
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
    }

    if (showNewRequestDialog) {
        AlertDialog(
            onDismissRequest = { showNewRequestDialog = false },
            title = { Text("Submit Request to Admin", fontWeight = FontWeight.Bold, fontSize = 16.sp) },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Request Type", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        REQUEST_TYPES.forEach { t ->
                            FilterChip(
                                selected = reqType == t,
                                onClick = { reqType = t },
                                label = { Text(t, fontSize = 11.sp) }
                            )
                        }
                    }

                    if (reqType == "Leave") {
                        Text(
                            text = "Leave Type *",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (leaveSubType.isBlank()) Color(0xFFB45309) else Color.Gray
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            LEAVE_TYPE_OPTIONS.forEach { (ltValue, ltLabel) ->
                                val selected = leaveSubType == ltValue
                                FilterChip(
                                    selected = selected,
                                    onClick = { leaveSubType = ltValue },
                                    label = {
                                        Text(
                                            text = if (selected) "✓ $ltLabel" else ltLabel,
                                            fontSize = 12.sp,
                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
                                        )
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }

                    OutlinedTextField(
                        value = startDate,
                        onValueChange = { startDate = it },
                        label = { Text(if (reqType == "Leave") "Start Date (YYYY-MM-DD)" else "Date (YYYY-MM-DD)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (reqType == "Leave") {
                        OutlinedTextField(
                            value = endDate,
                            onValueChange = { endDate = it },
                            label = { Text("End Date (YYYY-MM-DD)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (reqType == "Off-Day Swap") {
                        OutlinedTextField(
                            value = swapDate,
                            onValueChange = { swapDate = it },
                            label = { Text("Swap With Date (YYYY-MM-DD)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (reqType in listOf("Missed Check-In", "Time Correction", "Overtime")) {
                        OutlinedTextField(
                            value = timeIn,
                            onValueChange = { timeIn = it },
                            label = { Text("Check-In / Start Time (HH:MM)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (reqType in listOf("Missed Check-Out", "Time Correction", "Overtime")) {
                        OutlinedTextField(
                            value = timeOut,
                            onValueChange = { timeOut = it },
                            label = { Text("Check-Out / End Time (HH:MM)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = reason,
                        onValueChange = { reason = it },
                        label = { Text("Reason / Details") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                val leaveTypeValid = reqType != "Leave" || leaveSubType.isNotBlank()
                Button(
                    onClick = {
                        if (startDate.isNotBlank() && reason.trim().length >= 3 && leaveTypeValid) {
                            val needsIn = reqType in listOf("Missed Check-In", "Time Correction", "Overtime")
                            val needsOut = reqType in listOf("Missed Check-Out", "Time Correction", "Overtime")
                            val effectiveType = if (reqType == "Leave") leaveSubType else reqType
                            onSubmitRequest(
                                effectiveType,
                                startDate.trim(),
                                if (reqType == "Leave") endDate.trim().ifBlank { startDate.trim() } else startDate.trim(),
                                if (needsIn) timeIn.trim() else null,
                                if (needsOut) timeOut.trim() else null,
                                if (reqType == "Off-Day Swap") swapDate.trim().ifBlank { null } else null,
                                reason.trim()
                            )
                            reason = ""
                            leaveSubType = ""
                            showNewRequestDialog = false
                        }
                    },
                    enabled = !isBusy && startDate.isNotBlank() && reason.trim().length >= 3 && leaveTypeValid,
                    colors = ButtonDefaults.buttonColors(containerColor = CrestForest)
                ) {
                    Text("Send Request")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNewRequestDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@SuppressLint("MissingPermission")
private fun getBestLastKnownLocation(context: Context): Location? {
    return runCatching {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = lm.getProviders(true)
        var best: Location? = null
        for (provider in providers) {
            val loc = lm.getLastKnownLocation(provider) ?: continue
            if (best == null || loc.accuracy < best.accuracy) {
                best = loc
            }
        }
        best
    }.getOrNull()
}

private fun formatIsoTime(iso: String): String {
    return runCatching {
        val instant = Instant.parse(iso)
        val formatter = DateTimeFormatter.ofPattern("hh:mm a").withZone(ZoneId.systemDefault())
        formatter.format(instant)
    }.getOrElse { iso.takeLast(8) }
}
