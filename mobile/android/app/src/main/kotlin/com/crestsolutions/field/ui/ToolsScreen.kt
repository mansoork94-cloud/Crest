package com.crestsolutions.field.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.ProjectItem
import com.crestsolutions.field.data.StaffUser
import com.crestsolutions.field.data.ToolItem
import com.crestsolutions.field.data.UserSession

private val ToolsForest = Color(0xFF2E5B3E)
private val ToolsGreen = Color(0xFF52AB76)
private val ToolsMintBg = Color(0xFFEDF6F0)

@Composable
fun ToolsScreen(
    tools: List<ToolItem>,
    projects: List<ProjectItem>,
    staffUsers: List<StaffUser>,
    currentUser: UserSession,
    isBusy: Boolean,
    onUpdateTool: (
        tool: ToolItem,
        projectId: String?,
        projectName: String?,
        staffUid: String?,
        staffName: String?,
        condition: String,
        note: String,
        isReturn: Boolean
    ) -> Unit
) {
    var selectedFilter by remember { mutableStateOf("All") }
    var editingTool by remember { mutableStateOf<ToolItem?>(null) }

    val filtered = remember(tools, selectedFilter, currentUser.uid) {
        tools.filter { t ->
            when (selectedFilter) {
                "My Kit" -> t.assignedToUid == currentUser.uid
                "Projects" -> t.projectId != null
                "Store" -> t.projectId == null && t.assignedToUid == null
                else -> true
            }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                KpiMiniCard("My Kit", tools.count { it.assignedToUid == currentUser.uid }.toString(), Modifier.weight(1f))
                KpiMiniCard("Projects", tools.count { it.projectId != null }.toString(), Modifier.weight(1f))
                KpiMiniCard("Total", tools.size.toString(), Modifier.weight(1f))
            }
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("All", "My Kit", "Projects", "Store").forEach { f ->
                    FilterChip(
                        selected = selectedFilter == f,
                        onClick = { selectedFilter = f },
                        label = { Text(f, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No Tools Found",
                    subtitle = "Tools assigned to you or your projects will appear here."
                )
            }
        } else {
            items(filtered, key = { it.id }) { tool ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { editingTool = tool },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(tool.assetType, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF111827))
                                val subtitle = listOfNotNull(
                                    tool.brand,
                                    tool.modelNumber,
                                    tool.serialNumber?.let { "SN: $it" }
                                ).joinToString(" • ")
                                if (subtitle.isNotBlank()) {
                                    Text(subtitle, fontSize = 12.sp, color = ToolsForest, fontWeight = FontWeight.SemiBold)
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(ToolsMintBg)
                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                            ) {
                                Text(tool.status.uppercase(), fontSize = 9.sp, fontWeight = FontWeight.ExtraBold, color = ToolsForest)
                            }
                        }

                        Text(
                            text = "${tool.projectName ?: "Main Store"}${if (tool.assignedToName != null) " • ${tool.assignedToName}" else ""}",
                            fontSize = 12.sp,
                            color = Color(0xFF4B5563)
                        )
                        Text(
                            text = "Qty: ${tool.quantity} • Condition: ${tool.condition}",
                            fontSize = 12.sp,
                            color = Color(0xFF6B7280)
                        )
                        HorizontalDivider(color = Color(0xFFF3F4F6))
                        Text(
                            text = "Tap to Transfer or Return to Store",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = ToolsGreen
                        )
                    }
                }
            }
        }
    }

    editingTool?.let { tool ->
        var selectedProjectId by remember(tool) { mutableStateOf(tool.projectId) }
        var selectedStaffUid by remember(tool) { mutableStateOf(tool.assignedToUid) }
        var condition by remember(tool) { mutableStateOf(tool.condition) }
        var note by remember(tool) { mutableStateOf("") }

        CrestModalDialog(
            title = "Transfer / Return Tool",
            subtitle = tool.assetType,
            onDismiss = { editingTool = null },
            footer = {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { editingTool = null },
                        modifier = Modifier.weight(1f).height(42.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("Close", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    if (tool.projectId != null || tool.assignedToUid != null) {
                        OutlinedButton(
                            enabled = !isBusy,
                            onClick = {
                                onUpdateTool(tool, null, null, null, null, condition, note, true)
                                editingTool = null
                            },
                            modifier = Modifier.weight(1f).height(42.dp),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Return", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ToolsForest)
                        }
                    }
                    Button(
                        enabled = !isBusy && (selectedProjectId != null || selectedStaffUid != null),
                        colors = ButtonDefaults.buttonColors(containerColor = ToolsForest),
                        modifier = Modifier.weight(1.2f).height(42.dp),
                        shape = RoundedCornerShape(12.dp),
                        onClick = {
                            val proj = projects.find { it.id == selectedProjectId }
                            val staff = staffUsers.find { it.uid == selectedStaffUid }
                            onUpdateTool(tool, proj?.id, proj?.name, staff?.uid, staff?.displayName, condition, note, false)
                            editingTool = null
                        }
                    ) {
                        Text("Transfer", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        ) {
                    Text("Target Project", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        FilterChip(
                            selected = selectedProjectId == null,
                            onClick = { selectedProjectId = null },
                            label = { Text("Personal Only", fontSize = 11.sp) }
                        )
                        projects.forEach { proj ->
                            FilterChip(
                                selected = selectedProjectId == proj.id,
                                onClick = { selectedProjectId = proj.id },
                                label = { Text(proj.name, fontSize = 11.sp, maxLines = 1) }
                            )
                        }
                    }

                    Text("Target Staff", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        FilterChip(
                            selected = selectedStaffUid == null,
                            onClick = { selectedStaffUid = null },
                            label = { Text("Site Pool", fontSize = 11.sp) }
                        )
                        staffUsers.forEach { u ->
                            FilterChip(
                                selected = selectedStaffUid == u.uid,
                                onClick = { selectedStaffUid = u.uid },
                                label = { Text(u.displayName, fontSize = 11.sp) }
                            )
                        }
                    }

                    Text("Condition", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("Good", "Fair", "Needs Repair", "Damaged").forEach { c ->
                            FilterChip(
                                selected = condition == c,
                                onClick = { condition = c },
                                label = { Text(c, fontSize = 11.sp) }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = note,
                        onValueChange = { note = it },
                        label = { Text("Note (Optional)", fontSize = 12.sp) },
                        modifier = Modifier.fillMaxWidth()
                    )
        }
    }
}
