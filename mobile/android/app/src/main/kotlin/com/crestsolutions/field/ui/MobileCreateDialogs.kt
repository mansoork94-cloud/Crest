package com.crestsolutions.field.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AdminUserRecord
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.LocalDate
import java.time.LocalTime
import java.util.Locale

@Composable
fun CreateModuleEntryDialog(
    moduleType: String, // "troubleshooting" | "generalTasks" | "siteVisits" | "inspections"
    staffUsers: List<StaffUser>,
    isBusy: Boolean,
    onCreateTroubleshooting: (
        title: String, date: String, clientName: String, projectName: String,
        concernPerson: String, contactNumber: String, supportType: String,
        status: String, issueNotes: String, assignedUids: List<String>
    ) -> Unit,
    onCreateGeneralTask: (
        title: String, dueDate: String, priority: String, status: String,
        description: String, timeIn: String, timeOut: String?,
        assignedUids: List<String>, assistanceUids: List<String>
    ) -> Unit,
    onCreateSiteVisit: (
        title: String, date: String, time: String, clientName: String,
        status: String, notes: String, assignedUids: List<String>
    ) -> Unit,
    onCreateInspection: (
        title: String, siteName: String, inspectionType: String, date: String,
        status: String, admccInspectorName: String, admccInspectorMobile: String,
        summary: String, inspectorUids: List<String>
    ) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val today = remember { LocalDate.now().toString() }

    var title by remember(moduleType) { mutableStateOf("") }
    var date by remember(moduleType) { mutableStateOf(today) }
    var time by remember(moduleType) { mutableStateOf("") }
    var clientOrSite by remember(moduleType) { mutableStateOf("") }
    var projectName by remember(moduleType) { mutableStateOf("") }
    var concernPerson by remember(moduleType) { mutableStateOf("") }
    var contactNumber by remember(moduleType) { mutableStateOf("") }
    var supportType by remember(moduleType) { mutableStateOf("Onsite") }
    var priority by remember(moduleType) { mutableStateOf("Medium") }
    var inspectionType by remember(moduleType) { mutableStateOf("ADMCC") }
    var status by remember(moduleType) {
        mutableStateOf(
            when (moduleType) {
                "troubleshooting" -> "Pending"
                "generalTasks" -> "To-do"
                "siteVisits" -> "planned"
                else -> "Scheduled"
            }
        )
    }
    var notes by remember(moduleType) { mutableStateOf("") }
    var timeIn by remember(moduleType) { mutableStateOf("") }
    var timeOut by remember(moduleType) { mutableStateOf("") }
    var assignedUids by remember(moduleType) { mutableStateOf<List<String>>(emptyList()) }
    var assistanceUids by remember(moduleType) { mutableStateOf<List<String>>(emptyList()) }
    var showStaffPicker by remember { mutableStateOf(false) }
    var showAssistPicker by remember { mutableStateOf(false) }

    val projectStaffOnly = remember(staffUsers) {
        staffUsers.filter { it.role.equals("project staff", ignoreCase = true) }
    }
    val staffNameByUid = remember(staffUsers) {
        staffUsers.associate { it.uid to it.displayName.ifBlank { it.email } }
    }

    val dialogTitle = when (moduleType) {
        "troubleshooting" -> "New Troubleshooting"
        "generalTasks" -> "New General Task"
        "siteVisits" -> "New Site Visit"
        else -> "New Inspection"
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Add, null, tint = CrestGreen, modifier = Modifier.size(20.dp))
                Text(dialogTitle, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                // Date Picker Row
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                        .clickable {
                            val parsed = runCatching { LocalDate.parse(date) }.getOrDefault(LocalDate.now())
                            DatePickerDialog(
                                context,
                                { _, y, m, d -> date = String.format(Locale.US, "%04d-%02d-%02d", y, m + 1, d) },
                                parsed.year, parsed.monthValue - 1, parsed.dayOfMonth
                            ).show()
                        }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Default.CalendarToday, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                    Text(
                        text = (if (moduleType == "generalTasks") "Due Date: " else "Date: ") + date,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                }

                when (moduleType) {
                    "troubleshooting" -> {
                        OutlinedTextField(
                            value = clientOrSite,
                            onValueChange = { clientOrSite = it },
                            label = { Text("Client Name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = projectName,
                            onValueChange = { projectName = it },
                            label = { Text("Project Name (Optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = concernPerson,
                            onValueChange = { concernPerson = it },
                            label = { Text("Concern Person") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = contactNumber,
                            onValueChange = { contactNumber = it },
                            label = { Text("Contact Number") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text("Support Type", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("Onsite", "Remote").forEach { st ->
                                FilterChip(
                                    selected = supportType.equals(st, true),
                                    onClick = { supportType = st },
                                    label = { Text(st, fontSize = 11.sp) }
                                )
                            }
                        }
                    }

                    "generalTasks" -> {
                        Text("Priority", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf("Low", "Medium", "High", "Urgent").forEach { p ->
                                FilterChip(
                                    selected = priority.equals(p, true),
                                    onClick = { priority = p },
                                    label = { Text(p, fontSize = 11.sp) }
                                )
                            }
                        }
                        DateTimePickerField(label = "Time In (Date & Time)", value = timeIn, onValueChange = { timeIn = it })
                        DateTimePickerField(label = "Time Out (Date & Time)", value = timeOut, onValueChange = { timeOut = it })
                    }

                    "siteVisits" -> {
                        OutlinedTextField(
                            value = clientOrSite,
                            onValueChange = { clientOrSite = it },
                            label = { Text("Client / Site Name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                                .clickable {
                                    val now = LocalTime.now()
                                    TimePickerDialog(
                                        context,
                                        { _, h, m -> time = String.format(Locale.US, "%02d:%02d", h, m) },
                                        now.hour, now.minute, false
                                    ).show()
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.AccessTime, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                            Text(
                                text = if (time.isBlank()) "Visit Time (Optional)" else "Time: $time",
                                fontSize = 13.sp,
                                color = if (time.isBlank()) Color.Gray else Color(0xFF111827)
                            )
                        }
                    }

                    "inspections" -> {
                        OutlinedTextField(
                            value = clientOrSite,
                            onValueChange = { clientOrSite = it },
                            label = { Text("Site Name *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text("Inspection Type", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf("ADMCC", "SIRA", "Civil Defense", "Internal", "Client").forEach { itype ->
                                FilterChip(
                                    selected = inspectionType.equals(itype, true),
                                    onClick = { inspectionType = itype },
                                    label = { Text(itype, fontSize = 11.sp) }
                                )
                            }
                        }
                        OutlinedTextField(
                            value = concernPerson,
                            onValueChange = { concernPerson = it },
                            label = { Text("ADMCC Inspector Name (Optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = contactNumber,
                            onValueChange = { contactNumber = it },
                            label = { Text("ADMCC Inspector Mobile (Optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // Assigned Staff selector
                val assignedNames = assignedUids.mapNotNull { staffNameByUid[it] }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = if (moduleType == "inspections") "Assign Inspectors" else "Assign Staff",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF374151)
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                            .clickable { showStaffPicker = true }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Default.Group, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                        Text(
                            text = if (assignedNames.isEmpty()) "Select staff..." else assignedNames.joinToString(", "),
                            fontSize = 12.sp,
                            color = if (assignedNames.isEmpty()) Color.Gray else Color(0xFF111827)
                        )
                    }
                }

                if (moduleType == "generalTasks") {
                    val assistNames = assistanceUids.mapNotNull { staffNameByUid[it] }
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Assistance Staff (Optional)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(1.dp, Color(0xFFD1D5DB), RoundedCornerShape(10.dp))
                                .clickable { showAssistPicker = true }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.Group, null, tint = CrestGreen, modifier = Modifier.size(16.dp))
                            Text(
                                text = if (assistNames.isEmpty()) "Select project staff for assistance..." else assistNames.joinToString(", "),
                                fontSize = 12.sp,
                                color = if (assistNames.isEmpty()) Color.Gray else Color(0xFF111827)
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = {
                        Text(
                            when (moduleType) {
                                "troubleshooting" -> "Issue Notes"
                                "inspections" -> "Inspection Summary"
                                else -> "Description / Notes"
                            }
                        )
                    },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                enabled = !isBusy && title.isNotBlank() && (moduleType != "inspections" || clientOrSite.isNotBlank()),
                onClick = {
                    when (moduleType) {
                        "troubleshooting" -> onCreateTroubleshooting(
                            title, date, clientOrSite, projectName, concernPerson, contactNumber,
                            supportType, status, notes, assignedUids
                        )
                        "generalTasks" -> onCreateGeneralTask(
                            title, date, priority, status, notes, timeIn, timeOut.ifBlank { null },
                            assignedUids, assistanceUids
                        )
                        "siteVisits" -> onCreateSiteVisit(
                            title, date, time, clientOrSite, status, notes, assignedUids
                        )
                        "inspections" -> onCreateInspection(
                            title, clientOrSite, inspectionType, date, status,
                            concernPerson, contactNumber, notes, assignedUids
                        )
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
            ) {
                Text(if (isBusy) "Creating..." else "Create")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )

    if (showStaffPicker) {
        StaffMultiSelectDialog(
            title = "Select Staff",
            staffList = staffUsers,
            selectedUids = assignedUids,
            onConfirm = { assignedUids = it; showStaffPicker = false },
            onDismiss = { showStaffPicker = false }
        )
    }

    if (showAssistPicker) {
        StaffMultiSelectDialog(
            title = "Select Assistance Staff",
            staffList = projectStaffOnly,
            selectedUids = assistanceUids,
            onConfirm = { assistanceUids = it; showAssistPicker = false },
            onDismiss = { showAssistPicker = false }
        )
    }
}

@Composable
private fun StaffMultiSelectDialog(
    title: String,
    staffList: List<StaffUser>,
    selectedUids: List<String>,
    onConfirm: (List<String>) -> Unit,
    onDismiss: () -> Unit
) {
    var temp by remember { mutableStateOf(selectedUids) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp) },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                staffList.forEach { staff ->
                    val checked = staff.uid in temp
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (checked) CrestMintBg else Color.Transparent)
                            .clickable { temp = if (checked) temp - staff.uid else temp + staff.uid }
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = checked,
                            onCheckedChange = { temp = if (it) temp + staff.uid else temp - staff.uid },
                            colors = CheckboxDefaults.colors(checkedColor = CrestGreen)
                        )
                        Column {
                            Text(staff.displayName.ifBlank { staff.email }, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(staff.role, fontSize = 10.sp, color = Color.Gray)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(temp.distinct()) },
                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
            ) { Text("Done") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
fun AdminUserFormDialog(
    existing: AdminUserRecord?,
    isBusy: Boolean,
    onCreate: (displayName: String, email: String, password: String, role: String, phone: String, status: String) -> Unit,
    onUpdate: (uid: String, displayName: String, role: String, phone: String, status: String, newPassword: String?) -> Unit,
    onDismiss: () -> Unit
) {
    val isEdit = existing != null
    var displayName by remember(existing?.uid) { mutableStateOf(existing?.displayName ?: "") }
    var email by remember(existing?.uid) { mutableStateOf(existing?.email ?: "") }
    var password by remember(existing?.uid) { mutableStateOf("") }
    var phone by remember(existing?.uid) { mutableStateOf(existing?.phoneNumber ?: "") }
    var role by remember(existing?.uid) { mutableStateOf(existing?.role?.ifBlank { "project staff" } ?: "project staff") }
    var status by remember(existing?.uid) { mutableStateOf(existing?.status?.ifBlank { "active" } ?: "active") }

    val roles = listOf("project staff", "supervisor", "manager", "office-staff", "sales", "storekeeper", "admin")
    val statuses = listOf("active", "inactive", "disabled")

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.PersonAdd, null, tint = CrestGreen, modifier = Modifier.size(20.dp))
                Text(if (isEdit) "Edit User Account" else "Create New User", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it },
                    label = { Text("Full Name *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email Address *") },
                    enabled = !isEdit,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text(if (isEdit) "New Password (Optional, min 6)" else "Password * (min 6 chars)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Phone Number") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Role", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    roles.forEach { r ->
                        FilterChip(
                            selected = role.equals(r, ignoreCase = true),
                            onClick = { role = r },
                            label = { Text(r, fontSize = 11.sp) }
                        )
                    }
                }

                Text("Account Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    statuses.forEach { st ->
                        FilterChip(
                            selected = status.equals(st, ignoreCase = true),
                            onClick = { status = st },
                            label = { Text(st.replaceFirstChar { it.uppercase() }, fontSize = 11.sp) }
                        )
                    }
                }
            }
        },
        confirmButton = {
            val valid = displayName.isNotBlank() &&
                (isEdit || (email.contains("@") && password.length >= 6)) &&
                (!isEdit || password.isBlank() || password.length >= 6)
            Button(
                enabled = !isBusy && valid,
                onClick = {
                    if (isEdit && existing != null) {
                        onUpdate(existing.uid, displayName, role, phone, status, password.ifBlank { null })
                    } else {
                        onCreate(displayName, email, password, role, phone, status)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen)
            ) {
                Text(if (isBusy) "Saving..." else if (isEdit) "Save User" else "Create User")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
