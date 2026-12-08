package com.crestsolutions.field.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Router
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.SiteDetailItem
import com.crestsolutions.field.ui.theme.CrestCardBorder
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg

private fun copyToClipboard(context: Context, label: String, value: String) {
    val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
    cb.setPrimaryClip(ClipData.newPlainText(label, value))
    Toast.makeText(context, "$label copied", Toast.LENGTH_SHORT).show()
}

@Composable
fun SiteDetailsScreen(
    siteDetails: List<SiteDetailItem>,
    isBusy: Boolean,
    focusedSiteId: String? = null,
    onFocusConsumed: () -> Unit = {},
    onUpdateSiteDetail: (siteId: String, verificationStatus: String, operationalStatus: String, notes: String) -> Unit,
    onUpdateDeviceCredentials: (siteId: String, subcollection: String, deviceId: String, username: String, password: String) -> Unit
) {
    val context = LocalContext.current
    var search by remember { mutableStateOf("") }
    var typeFilter by remember { mutableStateOf("All") }
    var selectedSiteId by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(focusedSiteId, siteDetails) {
        if (!focusedSiteId.isNullOrBlank()) {
            val match = siteDetails.firstOrNull { it.id == focusedSiteId }
            if (match != null) {
                selectedSiteId = match.id
                onFocusConsumed()
            }
        }
    }

    val filtered = remember(siteDetails, search, typeFilter) {
        val q = search.trim().lowercase()
        siteDetails.filter { site ->
            val matchesType = typeFilter == "All" || site.siteType.equals(typeFilter, ignoreCase = true)
            val matchesSearch = q.isBlank() ||
                site.name.lowercase().contains(q) ||
                site.clientName.lowercase().contains(q) ||
                (site.projectName ?: "").lowercase().contains(q) ||
                site.mccId.lowercase().contains(q) ||
                site.address.lowercase().contains(q) ||
                site.nvrs.any { it.ipAddress.lowercase().contains(q) || it.nvrNumber.lowercase().contains(q) } ||
                site.cameras.any { it.ipAddress.lowercase().contains(q) || it.name.lowercase().contains(q) }
            matchesType && matchesSearch
        }
    }

    val verifiedCount = remember(siteDetails) {
        siteDetails.count { it.verificationStatus.equals("Verified", ignoreCase = true) }
    }
    val openCount = remember(siteDetails) {
        siteDetails.count { it.operationalStatus.equals("Open", ignoreCase = true) }
    }
    val selectedSite = remember(siteDetails, selectedSiteId) {
        siteDetails.find { it.id == selectedSiteId }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Spacer(Modifier.height(2.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                SiteMiniKpi("Total Sites", siteDetails.size.toString(), CrestForest, Modifier.weight(1f))
                SiteMiniKpi("Verified", verifiedCount.toString(), CrestGreen, Modifier.weight(1f))
                SiteMiniKpi("Open", openCount.toString(), Color(0xFF0369A1), Modifier.weight(1f))
            }
        }

        item {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                placeholder = { Text("Search site, client, MCC ID, NVR/Cam IP...", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("All", "CCTV", "Networking", "Both").forEach { t ->
                    FilterChip(
                        selected = typeFilter == t,
                        onClick = { typeFilter = t },
                        label = { Text(t, fontSize = 11.sp) }
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, CrestCardBorder)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Default.Apartment, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(28.dp))
                        Text("No Sites Found", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF111827))
                        Text("Site details matching your filter will appear here.", fontSize = 12.sp, color = Color.Gray)
                    }
                }
            }
        } else {
            items(filtered, key = { it.id }) { site ->
                val isVerified = site.verificationStatus.equals("Verified", ignoreCase = true)
                val vBg = if (isVerified) CrestMintBg else Color(0xFFFEF3C7)
                val vFg = if (isVerified) CrestForest else Color(0xFF92400E)
                val primaryNvrIp = site.nvrs.firstOrNull { it.ipAddress.isNotBlank() }?.ipAddress

                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { selectedSiteId = site.id },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    border = BorderStroke(1.dp, CrestCardBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = site.name,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 15.sp,
                                    color = Color(0xFF111827)
                                )
                                Text(
                                    text = listOfNotNull(
                                        site.clientName.takeIf { it.isNotBlank() },
                                        site.projectName?.takeIf { it.isNotBlank() }
                                    ).joinToString(" • ").ifBlank { "No client/project linked" },
                                    fontSize = 12.sp,
                                    color = CrestForest,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(vBg)
                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                            ) {
                                Text(
                                    text = site.verificationStatus,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = vFg
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            if (site.siteType.isNotBlank()) {
                                SiteTagChip(site.siteType, Color(0xFFE0F2FE), Color(0xFF0369A1))
                            }
                            if (site.mccId.isNotBlank()) {
                                SiteTagChip("MCC: ${site.mccId}", Color(0xFFF3F4F6), Color(0xFF374151))
                            }
                            if (!primaryNvrIp.isNullOrBlank()) {
                                SiteTagChip("NVR IP: $primaryNvrIp", Color(0xFFEDE9FE), Color(0xFF5B21B6))
                            }
                            SiteTagChip(
                                "${site.totalCameras} Cam • ${site.totalNvrs} NVR",
                                CrestMintBg,
                                CrestForest
                            )
                            SiteTagChip(
                                site.operationalStatus,
                                if (site.operationalStatus.equals("Open", true)) Color(0xFFDCFCE7) else Color(0xFFFEE2E2),
                                if (site.operationalStatus.equals("Open", true)) CrestForest else Color(0xFFB91C1C)
                            )
                        }

                        if (site.address.isNotBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Default.LocationOn, contentDescription = null, tint = Color.Gray, modifier = Modifier.size(14.dp))
                                Text(
                                    text = site.address,
                                    fontSize = 11.sp,
                                    color = Color(0xFF4B5563),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }

    selectedSite?.let { site ->
        var detailTab by remember(site.id) { mutableIntStateOf(0) } // 0=Overview, 1=NVRs, 2=Cameras, 3=Devices, 4=Status
        var showPasswords by remember(site.id) { mutableStateOf(true) }
        var camSearch by remember(site.id) { mutableStateOf("") }
        var editingCredKey by remember(site.id) { mutableStateOf<String?>(null) }
        var editUsername by remember(site.id) { mutableStateOf("") }
        var editPassword by remember(site.id) { mutableStateOf("") }
        var verificationStatus by remember(site.id) { mutableStateOf(site.verificationStatus) }
        var operationalStatus by remember(site.id) { mutableStateOf(site.operationalStatus) }
        var notes by remember(site.id) { mutableStateOf(site.notes) }

        CrestModalDialog(
            title = site.name,
            subtitle = listOfNotNull(
                site.clientName.takeIf { it.isNotBlank() },
                site.siteType.takeIf { it.isNotBlank() }
            ).joinToString(" • ").ifBlank { "Site Technical Reference" },
            icon = Icons.Default.Apartment,
            onDismiss = { selectedSiteId = null },
            footer = {
                CrestDialogFooter(
                    confirmText = "Save Status",
                    confirmEnabled = !isBusy,
                    onCancel = { selectedSiteId = null },
                    onConfirm = {
                        onUpdateSiteDetail(site.id, verificationStatus, operationalStatus, notes)
                        selectedSiteId = null
                    }
                )
            }
        ) {
            // Section Tabs inside modal
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterChip(selected = detailTab == 0, onClick = { detailTab = 0 }, label = { Text("Overview", fontSize = 11.sp) })
                FilterChip(selected = detailTab == 1, onClick = { detailTab = 1 }, label = { Text("NVRs (${site.nvrs.size})", fontSize = 11.sp) })
                FilterChip(selected = detailTab == 2, onClick = { detailTab = 2 }, label = { Text("Cameras (${site.cameras.size})", fontSize = 11.sp) })
                FilterChip(selected = detailTab == 3, onClick = { detailTab = 3 }, label = { Text("Devices (${site.otherDevices.size})", fontSize = 11.sp) })
                FilterChip(selected = detailTab == 4, onClick = { detailTab = 4 }, label = { Text("Status & Notes", fontSize = 11.sp) })
            }

            when (detailTab) {
                0 -> {
                    // Site Reference Overview
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFF8FAFC))
                            .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        SiteInfoRow("Client", site.clientName)
                        if (!site.projectName.isNullOrBlank()) SiteInfoRow("Project", site.projectName)
                        if (site.mccId.isNotBlank()) SiteCopyRow(context, "MCC ID", site.mccId)
                        if (site.siteType.isNotBlank()) SiteInfoRow("Site Type", site.siteType)
                        if (site.amcType.isNotBlank()) SiteInfoRow("AMC Type", site.amcType)
                        if (site.entityStatus.isNotBlank()) SiteInfoRow("Entity Status", site.entityStatus)
                        SiteInfoRow("Totals", "${site.totalCameras} Cameras • ${site.totalNvrs} NVRs • ${site.otherDevices.size} Other Devices")
                        if (site.contactPerson.isNotBlank()) SiteInfoRow("Contact Person", site.contactPerson)
                        if (site.contactPhone.isNotBlank()) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("CONTACT PHONE", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
                                    Text(site.contactPhone, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = CrestForest)
                                }
                                Row {
                                    IconButton(
                                        onClick = { copyToClipboard(context, "Phone", site.contactPhone) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Default.ContentCopy, contentDescription = "Copy", tint = Color(0xFF64748B), modifier = Modifier.size(15.dp))
                                    }
                                    IconButton(
                                        onClick = {
                                            runCatching {
                                                context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${site.contactPhone}")))
                                            }
                                        },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(Icons.Default.Phone, contentDescription = "Call", tint = CrestGreen, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                        if (site.address.isNotBlank()) SiteInfoRow("Address", site.address)
                        if (site.latitude != null && site.longitude != null) {
                            SiteInfoRow("GPS Coordinates", "${site.latitude}, ${site.longitude}")
                            OutlinedButton(
                                onClick = {
                                    val uri = Uri.parse("https://www.google.com/maps/search/?api=1&query=${site.latitude},${site.longitude}")
                                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                                },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Default.LocationOn, contentDescription = null, tint = CrestForest, modifier = Modifier.size(15.dp))
                                Text(" Open Site Location in Maps", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                            }
                        }
                        if (site.notes.isNotBlank()) {
                            HorizontalDivider(color = Color(0xFFE2E8F0))
                            SiteInfoRow("Site Notes", site.notes)
                        }
                    }

                    if (site.attachments.isNotEmpty()) {
                        Text("Attachments (${site.attachments.size})", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = CrestForest)
                        site.attachments.forEach { att ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFF9FAFB))
                                    .border(1.dp, Color(0xFFE5E7EB), RoundedCornerShape(10.dp))
                                    .clickable {
                                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(att.url))) }
                                    }
                                    .padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(att.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = CrestForest, modifier = Modifier.weight(1f))
                                Text("Open", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CrestGreen)
                            }
                        }
                    }
                }

                1 -> {
                    // NVRs & Credentials
                    PasswordToggleBar(showPasswords = showPasswords, onToggle = { showPasswords = !showPasswords })
                    if (site.nvrs.isEmpty()) {
                        EmptySiteSection("No NVRs recorded for this site.")
                    } else {
                        site.nvrs.forEach { nvr ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                val nvrCredKey = "nvrs:${nvr.id}"
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        modifier = Modifier.weight(1f),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(Icons.Default.Router, contentDescription = null, tint = CrestForest, modifier = Modifier.size(16.dp))
                                        Text(
                                            text = nvr.nvrNumber.ifBlank { "NVR" },
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = Color(0xFF111827)
                                        )
                                    }
                                    EditCredChip {
                                        editingCredKey = nvrCredKey
                                        editUsername = nvr.username
                                        editPassword = nvr.password
                                    }
                                }
                                val specs = listOfNotNull(
                                    nvr.brand.takeIf { it.isNotBlank() },
                                    nvr.model.takeIf { it.isNotBlank() },
                                    nvr.totalChannels?.let { "${it} Channels" },
                                    nvr.firmwareVersion.takeIf { it.isNotBlank() }?.let { "FW: $it" }
                                ).joinToString(" • ")
                                if (specs.isNotBlank()) {
                                    Text(specs, fontSize = 11.sp, color = Color(0xFF4B5563))
                                }
                                if (nvr.hdds.isNotEmpty()) {
                                    val hddText = nvr.hdds.joinToString(", ") { "${it.size} × ${it.count}" }
                                    Text("HDDs: $hddText", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = CrestForest)
                                }
                                if (nvr.ipAddress.isNotBlank()) {
                                    SiteCopyRow(context, "IP Address", nvr.ipAddress, monospace = true)
                                }
                                if (editingCredKey == nvrCredKey) {
                                    CredentialsEditorBox(
                                        username = editUsername,
                                        password = editPassword,
                                        isBusy = isBusy,
                                        onUsernameChange = { editUsername = it },
                                        onPasswordChange = { editPassword = it },
                                        onCancel = { editingCredKey = null },
                                        onSave = {
                                            onUpdateDeviceCredentials(site.id, "nvrs", nvr.id, editUsername.trim(), editPassword)
                                            editingCredKey = null
                                        }
                                    )
                                } else if (nvr.username.isNotBlank() || nvr.password.isNotBlank()) {
                                    CredentialsBox(
                                        context = context,
                                        username = nvr.username,
                                        password = nvr.password,
                                        showPassword = showPasswords
                                    )
                                }
                            }
                        }
                    }
                }

                2 -> {
                    // Cameras
                    PasswordToggleBar(showPasswords = showPasswords, onToggle = { showPasswords = !showPasswords })
                    OutlinedTextField(
                        value = camSearch,
                        onValueChange = { camSearch = it },
                        placeholder = { Text("Filter cameras by name, IP, NVR, location...", fontSize = 12.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    val filteredCams = remember(site.cameras, camSearch) {
                        val q = camSearch.trim().lowercase()
                        if (q.isBlank()) site.cameras
                        else site.cameras.filter {
                            it.name.lowercase().contains(q) ||
                                it.ipAddress.lowercase().contains(q) ||
                                it.nvr.lowercase().contains(q) ||
                                it.location.lowercase().contains(q)
                        }
                    }
                    if (filteredCams.isEmpty()) {
                        EmptySiteSection("No cameras found.")
                    } else {
                        filteredCams.forEach { cam ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                val camCredKey = "cameras:${cam.id}"
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        modifier = Modifier.weight(1f),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(Icons.Default.Videocam, contentDescription = null, tint = CrestForest, modifier = Modifier.size(15.dp))
                                        Text(cam.name.ifBlank { "Camera" }, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = Color(0xFF111827))
                                    }
                                    EditCredChip {
                                        editingCredKey = camCredKey
                                        editUsername = cam.username
                                        editPassword = cam.password
                                    }
                                }
                                val meta = listOfNotNull(
                                    cam.brand.takeIf { it.isNotBlank() },
                                    cam.model.takeIf { it.isNotBlank() },
                                    cam.nvr.takeIf { it.isNotBlank() }?.let { "NVR: $it" },
                                    cam.level.takeIf { it.isNotBlank() }?.let { "Lvl: $it" },
                                    cam.drawingNumber.takeIf { it.isNotBlank() }?.let { "Dwg: $it" },
                                    cam.location.takeIf { it.isNotBlank() }
                                ).joinToString(" • ")
                                if (meta.isNotBlank()) {
                                    Text(meta, fontSize = 11.sp, color = Color(0xFF4B5563))
                                }
                                val stream = listOfNotNull(
                                    cam.resolution.takeIf { it.isNotBlank() },
                                    cam.encoding.takeIf { it.isNotBlank() },
                                    cam.frameRate?.let { "${it}fps" },
                                    cam.bitrate?.let { "${it}kbps" }
                                ).joinToString(" • ")
                                if (stream.isNotBlank()) {
                                    Text("Stream: $stream", fontSize = 11.sp, color = Color(0xFF6B7280))
                                }
                                if (cam.ipAddress.isNotBlank()) {
                                    SiteCopyRow(context, "IP Address", cam.ipAddress, monospace = true)
                                }
                                if (editingCredKey == camCredKey) {
                                    CredentialsEditorBox(
                                        username = editUsername,
                                        password = editPassword,
                                        isBusy = isBusy,
                                        onUsernameChange = { editUsername = it },
                                        onPasswordChange = { editPassword = it },
                                        onCancel = { editingCredKey = null },
                                        onSave = {
                                            onUpdateDeviceCredentials(site.id, "cameras", cam.id, editUsername.trim(), editPassword)
                                            editingCredKey = null
                                        }
                                    )
                                } else if (cam.username.isNotBlank() || cam.password.isNotBlank()) {
                                    CredentialsBox(
                                        context = context,
                                        username = cam.username,
                                        password = cam.password,
                                        showPassword = showPasswords
                                    )
                                }
                            }
                        }
                    }
                }

                3 -> {
                    // Other Devices
                    PasswordToggleBar(showPasswords = showPasswords, onToggle = { showPasswords = !showPasswords })
                    if (site.otherDevices.isEmpty()) {
                        EmptySiteSection("No other devices recorded for this site.")
                    } else {
                        site.otherDevices.forEach { dev ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                val devCredKey = "otherDevices:${dev.id}"
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        dev.name.ifBlank { "Device" },
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF111827),
                                        modifier = Modifier.weight(1f)
                                    )
                                    EditCredChip {
                                        editingCredKey = devCredKey
                                        editUsername = dev.username
                                        editPassword = dev.password
                                    }
                                }
                                val meta = listOfNotNull(
                                    dev.deviceType.takeIf { it.isNotBlank() },
                                    dev.brand.takeIf { it.isNotBlank() },
                                    dev.model.takeIf { it.isNotBlank() },
                                    dev.quantity?.let { "Qty: $it" },
                                    dev.firmware.takeIf { it.isNotBlank() }?.let { "FW: $it" },
                                    dev.location.takeIf { it.isNotBlank() }
                                ).joinToString(" • ")
                                if (meta.isNotBlank()) {
                                    Text(meta, fontSize = 11.sp, color = Color(0xFF4B5563))
                                }
                                if (dev.ipAddress.isNotBlank()) {
                                    SiteCopyRow(context, "IP Address", dev.ipAddress, monospace = true)
                                }
                                if (editingCredKey == devCredKey) {
                                    CredentialsEditorBox(
                                        username = editUsername,
                                        password = editPassword,
                                        isBusy = isBusy,
                                        onUsernameChange = { editUsername = it },
                                        onPasswordChange = { editPassword = it },
                                        onCancel = { editingCredKey = null },
                                        onSave = {
                                            onUpdateDeviceCredentials(site.id, "otherDevices", dev.id, editUsername.trim(), editPassword)
                                            editingCredKey = null
                                        }
                                    )
                                } else if (dev.username.isNotBlank() || dev.password.isNotBlank()) {
                                    CredentialsBox(
                                        context = context,
                                        username = dev.username,
                                        password = dev.password,
                                        showPassword = showPasswords
                                    )
                                }
                            }
                        }
                    }
                }

                else -> {
                    // Status & Notes Editor
                    Text("Verification Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("Verified", "Unverified").forEach { st ->
                            FilterChip(
                                selected = verificationStatus.equals(st, ignoreCase = true),
                                onClick = { verificationStatus = st },
                                label = { Text(st, fontSize = 11.sp) }
                            )
                        }
                    }

                    Text("Operational Status", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("Open", "Closed").forEach { op ->
                            FilterChip(
                                selected = operationalStatus.equals(op, ignoreCase = true),
                                onClick = { operationalStatus = op },
                                label = { Text(op, fontSize = 11.sp) }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Site Notes") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }
    }
}

@Composable
private fun PasswordToggleBar(showPasswords: Boolean, onToggle: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xFFECFDF5))
            .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(10.dp))
            .clickable { onToggle() }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Default.Key, contentDescription = null, tint = CrestForest, modifier = Modifier.size(15.dp))
            Text(
                text = if (showPasswords) "Passwords Visible (Tap IP/User/Pass to Copy)" else "Passwords Hidden (Tap to Reveal)",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = CrestForest
            )
        }
        Icon(
            imageVector = if (showPasswords) Icons.Default.VisibilityOff else Icons.Default.Visibility,
            contentDescription = null,
            tint = CrestForest,
            modifier = Modifier.size(16.dp)
        )
    }
}

@Composable
private fun EditCredChip(onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(Color(0xFFECFDF5))
            .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(8.dp))
            .clickable { onClick() }
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Icon(Icons.Default.Edit, contentDescription = "Edit Login", tint = CrestForest, modifier = Modifier.size(12.dp))
        Text("Edit", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestForest)
    }
}

@Composable
private fun CredentialsEditorBox(
    username: String,
    password: String,
    isBusy: Boolean,
    onUsernameChange: (String) -> Unit,
    onPasswordChange: (String) -> Unit,
    onCancel: () -> Unit,
    onSave: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(Color.White)
            .border(1.dp, Color(0xFF86EFAC), RoundedCornerShape(10.dp))
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text("Edit Username & Password", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CrestForest)
        OutlinedTextField(
            value = username,
            onValueChange = onUsernameChange,
            label = { Text("Username", fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = password,
            onValueChange = onPasswordChange,
            label = { Text("Password", fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TextButton(onClick = onCancel, enabled = !isBusy) {
                Text("Cancel", fontSize = 12.sp, color = Color(0xFF64748B))
            }
            Button(
                onClick = onSave,
                enabled = !isBusy,
                colors = ButtonDefaults.buttonColors(containerColor = CrestGreen, contentColor = Color.White),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text(if (isBusy) "Saving..." else "Save", fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun CredentialsBox(
    context: Context,
    username: String,
    password: String,
    showPassword: Boolean
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(Color.White)
            .border(1.dp, Color(0xFFE5E7EB), RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        if (username.isNotBlank()) {
            SiteCopyRow(context, "Username", username, monospace = true)
        }
        if (password.isNotBlank()) {
            val displayPass = if (showPassword) password else "••••••••"
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("PASSWORD", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
                    Text(
                        text = displayPass,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = FontFamily.Monospace,
                        color = Color(0xFF111827)
                    )
                }
                IconButton(
                    onClick = { copyToClipboard(context, "Password", password) },
                    modifier = Modifier.size(30.dp)
                ) {
                    Icon(Icons.Default.ContentCopy, contentDescription = "Copy Password", tint = CrestForest, modifier = Modifier.size(14.dp))
                }
            }
        }
    }
}

@Composable
private fun SiteCopyRow(context: Context, label: String, value: String, monospace: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(label.uppercase(), fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
            Text(
                text = value,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = if (monospace) FontFamily.Monospace else FontFamily.Default,
                color = Color(0xFF111827)
            )
        }
        IconButton(
            onClick = { copyToClipboard(context, label, value) },
            modifier = Modifier.size(30.dp)
        ) {
            Icon(Icons.Default.ContentCopy, contentDescription = "Copy $label", tint = CrestForest, modifier = Modifier.size(14.dp))
        }
    }
}

@Composable
private fun SiteInfoRow(label: String, value: String) {
    if (value.isBlank()) return
    Column {
        Text(label.uppercase(), fontSize = 9.sp, fontWeight = FontWeight.Bold, color = Color(0xFF64748B))
        Text(value, fontSize = 12.sp, fontWeight = FontWeight.Medium, color = Color(0xFF111827))
    }
}

@Composable
private fun EmptySiteSection(text: String) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xFFF8FAFC))
            .padding(16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text, fontSize = 12.sp, color = Color.Gray)
    }
}

@Composable
private fun SiteMiniKpi(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White)
            .border(1.dp, CrestCardBorder, RoundedCornerShape(12.dp))
            .padding(vertical = 10.dp, horizontal = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, color = color)
        Text(label, fontSize = 11.sp, color = Color.Gray)
    }
}

@Composable
private fun SiteTagChip(text: String, bg: Color, fg: Color) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(bg)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(text = text, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = fg)
    }
}
