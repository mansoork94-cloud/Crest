package com.crestsolutions.field.ui

import android.app.TimePickerDialog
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
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.GeneralTaskItem
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import java.time.LocalTime
import java.util.Locale

@Composable
fun GeneralTasksScreen(
    tasks: List<GeneralTaskItem>,
    isBusy: Boolean,
    focusedTaskId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onUpdateGeneralTask: (
        id: String,
        status: String,
        timeIn: String,
        timeOut: String?,
        description: String
    ) -> Unit
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("Active") }
    var editingTask by remember { mutableStateOf<GeneralTaskItem?>(null) }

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
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                KpiMiniCard("Total", tasks.size.toString(), Modifier.weight(1f))
                KpiMiniCard(
                    "Active",
                    tasks.count { !it.status.equals("Done", true) && !it.status.equals("Cancelled", true) }.toString(),
                    Modifier.weight(1f)
                )
                KpiMiniCard(
                    "Done",
                    tasks.count { it.status.equals("Done", true) }.toString(),
                    Modifier.weight(1f)
                )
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
                                            append(task.timeIn)
                                            if (!task.timeOut.isNullOrBlank()) {
                                                append(" - ")
                                                append(task.timeOut)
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

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        GeneralTaskTimeField(
                            label = "Time In",
                            value = timeIn,
                            onValueChange = { timeIn = it },
                            modifier = Modifier.weight(1f)
                        )
                        GeneralTaskTimeField(
                            label = "Time Out",
                            value = timeOut,
                            onValueChange = { timeOut = it },
                            modifier = Modifier.weight(1f)
                        )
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
                        onUpdateGeneralTask(task.id, status, timeIn, timeOut.ifBlank { null }, description)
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
    }
}

@Composable
private fun GeneralTaskTimeField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .border(BorderStroke(1.dp, Color(0xFFD1D5DB)), RoundedCornerShape(10.dp))
                .background(Color.White)
                .clickable {
                    val now = LocalTime.now()
                    val parts = value.split(":")
                    val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: now.hour
                    val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: now.minute
                    TimePickerDialog(
                        context,
                        { _, pickedH, pickedM ->
                            onValueChange(String.format(Locale.US, "%02d:%02d", pickedH, pickedM))
                        },
                        h,
                        m,
                        false
                    ).show()
                }
                .padding(horizontal = 10.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.AccessTime, contentDescription = null, tint = CrestGreen, modifier = Modifier.size(14.dp))
                Text(
                    text = value.ifBlank { "--:--" },
                    fontSize = 12.sp,
                    color = if (value.isBlank()) Color(0xFF9CA3AF) else Color(0xFF111827)
                )
            }
            if (value.isNotBlank()) {
                IconButton(
                    onClick = { onValueChange("") },
                    modifier = Modifier.size(20.dp)
                ) {
                    Icon(Icons.Default.Clear, contentDescription = "Clear", tint = Color.Gray, modifier = Modifier.size(14.dp))
                }
            }
        }
    }
}
