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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DevicesOther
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
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.runtime.mutableStateListOf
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.SiteCameraItem
import com.crestsolutions.field.data.SiteDetailItem
import com.crestsolutions.field.data.SiteNvrItem
import com.crestsolutions.field.data.SiteOtherDeviceItem
import com.crestsolutions.field.ui.theme.CrestCardBorder
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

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
    onUpdateDeviceCredentials: (siteId: String, subcollection: String, deviceId: String, username: String, password: String) -> Unit,
    onSaveSiteDevice: (siteId: String, subcollection: String, deviceId: String?, payload: JSONObject, successLabel: String) -> Unit = { _, _, _, _, _ -> }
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
        val isSiteVerified = site.verificationStatus.equals("Verified", ignoreCase = true)
        var showNvrDialog by remember(site.id) { mutableStateOf(false) }
        var editingNvr by remember(site.id) { mutableStateOf<SiteNvrItem?>(null) }
        var showCameraDialog by remember(site.id) { mutableStateOf(false) }
        var editingCamera by remember(site.id) { mutableStateOf<SiteCameraItem?>(null) }
        var showOtherDeviceDialog by remember(site.id) { mutableStateOf(false) }
        var editingOtherDevice by remember(site.id) { mutableStateOf<SiteOtherDeviceItem?>(null) }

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
                    if (!isSiteVerified) {
                        Button(
                            onClick = {
                                editingNvr = null
                                showNvrDialog = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CrestForest),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(" Add NVR", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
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
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        if (!isSiteVerified) {
                                            SiteDeviceEditChip(label = "Edit") {
                                                editingNvr = nvr
                                                showNvrDialog = true
                                            }
                                        }
                                        EditCredChip {
                                            editingCredKey = nvrCredKey
                                            editUsername = nvr.username
                                            editPassword = nvr.password
                                        }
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
                    if (!isSiteVerified) {
                        Button(
                            onClick = {
                                editingCamera = null
                                showCameraDialog = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CrestForest),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(" Add Camera", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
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
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        if (!isSiteVerified) {
                                            SiteDeviceEditChip(label = "Edit") {
                                                editingCamera = cam
                                                showCameraDialog = true
                                            }
                                        }
                                        EditCredChip {
                                            editingCredKey = camCredKey
                                            editUsername = cam.username
                                            editPassword = cam.password
                                        }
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
                    if (!isSiteVerified) {
                        Button(
                            onClick = {
                                editingOtherDevice = null
                                showOtherDeviceDialog = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = CrestForest),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text(" Add Device", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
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
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        if (!isSiteVerified) {
                                            SiteDeviceEditChip(label = "Edit") {
                                                editingOtherDevice = dev
                                                showOtherDeviceDialog = true
                                            }
                                        }
                                        EditCredChip {
                                            editingCredKey = devCredKey
                                            editUsername = dev.username
                                            editPassword = dev.password
                                        }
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

        if (showNvrDialog) {
            SiteNvrModalDialog(
                site = site,
                editingNvr = editingNvr,
                isBusy = isBusy,
                onDismiss = {
                    showNvrDialog = false
                    editingNvr = null
                },
                onSubmit = { payload, label ->
                    onSaveSiteDevice(site.id, "nvrs", editingNvr?.id, payload, label)
                    showNvrDialog = false
                    editingNvr = null
                }
            )
        }

        if (showCameraDialog) {
            SiteCameraModalDialog(
                site = site,
                editingCamera = editingCamera,
                isBusy = isBusy,
                onDismiss = {
                    showCameraDialog = false
                    editingCamera = null
                },
                onSubmit = { payload, label ->
                    onSaveSiteDevice(site.id, "cameras", editingCamera?.id, payload, label)
                    showCameraDialog = false
                    editingCamera = null
                }
            )
        }

        if (showOtherDeviceDialog) {
            SiteOtherDeviceModalDialog(
                site = site,
                editingDevice = editingOtherDevice,
                isBusy = isBusy,
                onDismiss = {
                    showOtherDeviceDialog = false
                    editingOtherDevice = null
                },
                onSubmit = { payload, label ->
                    onSaveSiteDevice(site.id, "otherDevices", editingOtherDevice?.id, payload, label)
                    showOtherDeviceDialog = false
                    editingOtherDevice = null
                }
            )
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

@Composable
private fun SiteDeviceEditChip(label: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(Color(0xFFECFDF5))
            .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Icon(Icons.Default.Edit, contentDescription = null, tint = CrestForest, modifier = Modifier.size(12.dp))
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = CrestForest)
    }
}

@Composable
private fun NumberedSectionHeader(number: Int, title: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.padding(top = 4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(20.dp)
                .clip(CircleShape)
                .background(Color(0xFFDCFCE7)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = number.toString(),
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                color = CrestForest
            )
        }
        Text(
            text = title.uppercase(),
            fontSize = 11.sp,
            fontWeight = FontWeight.ExtraBold,
            color = CrestForest,
            letterSpacing = 0.5.sp
        )
    }
}

@Composable
private fun SiteDropdownPickerField(
    label: String,
    value: String,
    placeholder: String,
    options: List<String>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }
    Box(modifier = modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF374151))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFFF8FBF9))
                    .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(10.dp))
                    .clickable { expanded = true }
                    .padding(horizontal = 10.dp, vertical = 11.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = value.ifBlank { placeholder },
                    fontSize = 12.sp,
                    color = if (value.isBlank()) Color(0xFF9CA3AF) else Color(0xFF111827),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Icon(Icons.Default.ArrowDropDown, contentDescription = null, tint = CrestForest, modifier = Modifier.size(18.dp))
            }
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { opt ->
                DropdownMenuItem(
                    text = { Text(opt, fontSize = 12.sp) },
                    onClick = {
                        onSelect(opt)
                        expanded = false
                    }
                )
            }
        }
    }
}

private data class EditableHddRow(val size: String = "", val count: String = "1")

@Composable
private fun SiteNvrModalDialog(
    site: SiteDetailItem,
    editingNvr: SiteNvrItem?,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (JSONObject, String) -> Unit
) {
    val context = LocalContext.current
    val isEditing = editingNvr != null
    val availableNvrOptions = remember(site.nvrs, site.totalNvrs, editingNvr) {
        val used = site.nvrs.filter { editingNvr == null || it.id != editingNvr.id }.map { it.nvrNumber }
        val totalSlots = if (site.totalNvrs > 0) site.totalNvrs else maxOf(10, used.size + 1)
        val slots = (1..totalSlots).map { "NVR" + it.toString().padStart(2, '0') }.filter { it !in used }
        if (editingNvr != null && editingNvr.nvrNumber.isNotBlank() && editingNvr.nvrNumber !in slots) {
            listOf(editingNvr.nvrNumber) + slots
        } else {
            slots
        }
    }

    var nvrNumber by remember(editingNvr) { mutableStateOf(editingNvr?.nvrNumber ?: availableNvrOptions.firstOrNull().orEmpty()) }
    var totalChannels by remember(editingNvr) { mutableStateOf((editingNvr?.totalChannels ?: 0).toString()) }
    var ipAddress by remember(editingNvr) { mutableStateOf(editingNvr?.ipAddress ?: "") }
    var firmwareVersion by remember(editingNvr) { mutableStateOf(editingNvr?.firmwareVersion ?: "") }
    var brand by remember(editingNvr) { mutableStateOf(editingNvr?.brand ?: "") }
    var model by remember(editingNvr) { mutableStateOf(editingNvr?.model ?: "") }
    var username by remember(editingNvr) { mutableStateOf(editingNvr?.username ?: "") }
    var password by remember(editingNvr) { mutableStateOf(editingNvr?.password ?: "") }
    val hdds = remember(editingNvr) {
        mutableStateListOf<EditableHddRow>().apply {
            val existing = editingNvr?.hdds.orEmpty()
            if (existing.isNotEmpty()) {
                existing.forEach { add(EditableHddRow(it.size, it.count.toString())) }
            } else {
                add(EditableHddRow("", "1"))
            }
        }
    }

    val totalTb = hdds.sumOf { row ->
        val sz = row.size.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 0.0
        val cnt = row.count.toIntOrNull()?.coerceAtLeast(1) ?: 1
        sz * cnt
    }
    val usableTb = totalTb * 0.9

    CrestModalDialog(
        title = if (isEditing) "Edit NVR — ${site.name}" else "Add New NVR — ${site.name}",
        subtitle = "Configure NVR number, network, brand/model, storage, and credentials.",
        icon = Icons.Default.Router,
        onDismiss = onDismiss,
        footer = {
            CrestDialogFooter(
                confirmText = if (isEditing) "Save Changes" else "Add NVR",
                confirmEnabled = !isBusy && nvrNumber.isNotBlank() && ipAddress.isNotBlank(),
                onCancel = onDismiss,
                onConfirm = {
                    if (nvrNumber.isBlank() || ipAddress.isBlank()) {
                        Toast.makeText(context, "NVR Number and IP Address are required", Toast.LENGTH_SHORT).show()
                        return@CrestDialogFooter
                    }
                    val hddArr = JSONArray()
                    hdds.forEach { row ->
                        val sz = row.size.trim()
                        if (sz.isNotEmpty()) {
                            hddArr.put(JSONObject().apply {
                                put("size", sz)
                                put("count", row.count.toIntOrNull()?.coerceAtLeast(1) ?: 1)
                            })
                        }
                    }
                    val payload = JSONObject().apply {
                        put("nvrNumber", nvrNumber.trim())
                        put("totalChannels", totalChannels.toIntOrNull() ?: 0)
                        put("ipAddress", ipAddress.trim())
                        put("firmwareVersion", firmwareVersion.trim())
                        put("brand", brand.trim())
                        put("model", model.trim())
                        put("username", username.trim())
                        put("password", password)
                        put("hdds", hddArr)
                    }
                    onSubmit(payload, if (isEditing) "NVR updated" else "NVR added")
                }
            )
        }
    ) {
        NumberedSectionHeader(1, "General & Network")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            SiteDropdownPickerField(
                label = "NVR Number *",
                value = nvrNumber,
                placeholder = "Select NVR",
                options = availableNvrOptions.ifEmpty { listOf("NVR01") },
                onSelect = { nvrNumber = it },
                modifier = Modifier.weight(1.2f)
            )
            OutlinedTextField(
                value = totalChannels,
                onValueChange = { totalChannels = it.filter { ch -> ch.isDigit() } },
                label = { Text("Cameras", fontSize = 11.sp) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(0.8f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = ipAddress,
                onValueChange = { ipAddress = it },
                label = { Text("IP Address *", fontSize = 11.sp) },
                placeholder = { Text("192.168.1.100", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1.2f)
            )
            OutlinedTextField(
                value = firmwareVersion,
                onValueChange = { firmwareVersion = it },
                label = { Text("Firmware", fontSize = 11.sp) },
                placeholder = { Text("v4.2.1", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(0.8f)
            )
        }

        NumberedSectionHeader(2, "Brand, Model & Credentials")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = brand,
                onValueChange = { brand = it },
                label = { Text("Brand", fontSize = 11.sp) },
                placeholder = { Text("Hikvision", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = model,
                onValueChange = { model = it },
                label = { Text("Model", fontSize = 11.sp) },
                placeholder = { Text("DS-7608NI-K2", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Username", fontSize = 11.sp) },
                placeholder = { Text("admin", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password", fontSize = 11.sp) },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            NumberedSectionHeader(3, "Storage (HDDs)")
            OutlinedButton(
                onClick = { hdds.add(EditableHddRow("", "1")) },
                shape = RoundedCornerShape(8.dp),
                border = BorderStroke(1.dp, Color(0xFFA7F3D0))
            ) {
                Icon(Icons.Default.Add, contentDescription = null, tint = CrestForest, modifier = Modifier.size(14.dp))
                Text(" Add HDD", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = CrestForest)
            }
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(Color(0xFFF0FDF4))
                .border(1.dp, Color(0xFFBBF7D0), RoundedCornerShape(8.dp))
                .padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Total: ${String.format(Locale.US, "%.1f", totalTb)} TB",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF111827)
            )
            Text(
                text = "Usable (90%): ${String.format(Locale.US, "%.2f", usableTb)} TB",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = CrestGreen
            )
        }
        hdds.forEachIndexed { idx, row ->
            val rowSz = row.size.replace(Regex("[^0-9.]"), "").toDoubleOrNull() ?: 0.0
            val rowCnt = row.count.toIntOrNull()?.coerceAtLeast(1) ?: 1
            val rowTotal = rowSz * rowCnt
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = row.size,
                    onValueChange = { hdds[idx] = row.copy(size = it) },
                    label = { Text("Size (TB)", fontSize = 10.sp) },
                    placeholder = { Text("e.g. 4", fontSize = 10.sp) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = row.count,
                    onValueChange = { hdds[idx] = row.copy(count = it.filter { ch -> ch.isDigit() }) },
                    label = { Text("Count", fontSize = 10.sp) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.weight(0.65f)
                )
                Column(horizontalAlignment = Alignment.End, modifier = Modifier.weight(0.75f)) {
                    Text("${String.format(Locale.US, "%.1f", rowTotal)} TB", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF111827))
                    Text("${String.format(Locale.US, "%.2f", rowTotal * 0.9)} TB", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = CrestGreen)
                }
                IconButton(
                    onClick = { if (hdds.size > 1) hdds.removeAt(idx) else hdds[0] = EditableHddRow("", "1") },
                    modifier = Modifier.size(32.dp)
                ) {
                    Icon(Icons.Default.Delete, contentDescription = "Remove HDD", tint = Color(0xFFDC2626), modifier = Modifier.size(16.dp))
                }
            }
        }
    }
}

@Composable
private fun SiteCameraModalDialog(
    site: SiteDetailItem,
    editingCamera: SiteCameraItem?,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (JSONObject, String) -> Unit
) {
    val context = LocalContext.current
    val isEditing = editingCamera != null
    val nvrOptions = remember(site.totalNvrs, site.nvrs) {
        val count = if (site.totalNvrs > 0) site.totalNvrs else maxOf(10, site.nvrs.size)
        (1..count).map { "NVR" + it.toString().padStart(2, '0') }
    }
    val levelOptions = listOf("Identification", "Recognition", "Detection", "Vehicle view", "Client purpose")
    val encodingOptions = listOf("H.264", "H.265")
    val resolutionOptions = listOf("1280x720", "1920x1080", "2560x1440", "3840x2160")

    var name by remember(editingCamera) { mutableStateOf(editingCamera?.name ?: "") }
    var ipAddress by remember(editingCamera) { mutableStateOf(editingCamera?.ipAddress ?: "") }
    var nvr by remember(editingCamera) { mutableStateOf(editingCamera?.nvr ?: "") }
    var drawingNumber by remember(editingCamera) { mutableStateOf(editingCamera?.drawingNumber ?: "") }
    var level by remember(editingCamera) { mutableStateOf(editingCamera?.level ?: "") }
    var location by remember(editingCamera) { mutableStateOf(editingCamera?.location ?: "") }
    var brand by remember(editingCamera) { mutableStateOf(editingCamera?.brand ?: "") }
    var model by remember(editingCamera) { mutableStateOf(editingCamera?.model ?: "") }
    var resolution by remember(editingCamera) { mutableStateOf(editingCamera?.resolution ?: "") }
    var encoding by remember(editingCamera) { mutableStateOf(editingCamera?.encoding ?: "") }
    var frameRate by remember(editingCamera) { mutableStateOf(editingCamera?.frameRate?.toString() ?: "") }
    var bitrate by remember(editingCamera) { mutableStateOf(editingCamera?.bitrate?.toString() ?: "") }
    var username by remember(editingCamera) { mutableStateOf(editingCamera?.username ?: "") }
    var password by remember(editingCamera) { mutableStateOf(editingCamera?.password ?: "") }

    CrestModalDialog(
        title = if (isEditing) "Edit Camera — ${site.name}" else "Add New Camera — ${site.name}",
        subtitle = "Configure camera identity, hardware, stream specs, and credentials.",
        icon = Icons.Default.Videocam,
        onDismiss = onDismiss,
        footer = {
            CrestDialogFooter(
                confirmText = if (isEditing) "Save Changes" else "Add Camera",
                confirmEnabled = !isBusy && name.isNotBlank() && ipAddress.isNotBlank(),
                onCancel = onDismiss,
                onConfirm = {
                    val cleanName = name.trim()
                    val cleanIp = ipAddress.trim()
                    if (site.cameras.any { (editingCamera == null || it.id != editingCamera.id) && it.name.equals(cleanName, ignoreCase = true) }) {
                        Toast.makeText(context, "A camera with this name already exists.", Toast.LENGTH_SHORT).show()
                        return@CrestDialogFooter
                    }
                    if (site.cameras.any { (editingCamera == null || it.id != editingCamera.id) && it.ipAddress == cleanIp }) {
                        Toast.makeText(context, "A camera with this IP address already exists.", Toast.LENGTH_SHORT).show()
                        return@CrestDialogFooter
                    }
                    val payload = JSONObject().apply {
                        put("name", cleanName)
                        put("ipAddress", cleanIp)
                        put("nvr", nvr.trim())
                        put("drawingNumber", drawingNumber.trim())
                        put("level", level.trim())
                        put("location", location.trim())
                        put("brand", brand.trim())
                        put("model", model.trim())
                        put("resolution", resolution.trim())
                        put("encoding", encoding.trim())
                        frameRate.toIntOrNull()?.let { put("frameRate", it) } ?: put("frameRate", JSONObject.NULL)
                        bitrate.toIntOrNull()?.let { put("bitrate", it) } ?: put("bitrate", JSONObject.NULL)
                        put("username", username.trim())
                        put("password", password)
                    }
                    onSubmit(payload, if (isEditing) "Camera updated" else "Camera added")
                }
            )
        }
    ) {
        NumberedSectionHeader(1, "Identity & Network")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Camera Name *", fontSize = 11.sp) },
                placeholder = { Text("CAM-01", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = ipAddress,
                onValueChange = { ipAddress = it },
                label = { Text("IP Address *", fontSize = 11.sp) },
                placeholder = { Text("192.168.1.101", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            SiteDropdownPickerField(
                label = "NVR",
                value = nvr,
                placeholder = "Select NVR",
                options = nvrOptions,
                onSelect = { nvr = it },
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = drawingNumber,
                onValueChange = { drawingNumber = it },
                label = { Text("Drawing No.", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            SiteDropdownPickerField(
                label = "Level",
                value = level,
                placeholder = "Select Level",
                options = levelOptions,
                onSelect = { level = it },
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = location,
                onValueChange = { location = it },
                label = { Text("Location", fontSize = 11.sp) },
                placeholder = { Text("Main Entrance", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }

        NumberedSectionHeader(2, "Hardware & Stream Specs")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = brand,
                onValueChange = { brand = it },
                label = { Text("Brand", fontSize = 11.sp) },
                placeholder = { Text("Hikvision", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = model,
                onValueChange = { model = it },
                label = { Text("Model", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            SiteDropdownPickerField(
                label = "Resolution",
                value = resolution,
                placeholder = "Select",
                options = resolutionOptions,
                onSelect = { resolution = it },
                modifier = Modifier.weight(1f)
            )
            SiteDropdownPickerField(
                label = "Encoding",
                value = encoding,
                placeholder = "Select",
                options = encodingOptions,
                onSelect = { encoding = it },
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = frameRate,
                onValueChange = { frameRate = it.filter { ch -> ch.isDigit() } },
                label = { Text("Frame Rate (FPS)", fontSize = 11.sp) },
                placeholder = { Text("25", fontSize = 11.sp) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = bitrate,
                onValueChange = { bitrate = it.filter { ch -> ch.isDigit() } },
                label = { Text("Bitrate (kbps)", fontSize = 11.sp) },
                placeholder = { Text("4096", fontSize = 11.sp) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }

        NumberedSectionHeader(3, "Credentials")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Username", fontSize = 11.sp) },
                placeholder = { Text("admin", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password", fontSize = 11.sp) },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun SiteOtherDeviceModalDialog(
    site: SiteDetailItem,
    editingDevice: SiteOtherDeviceItem?,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (JSONObject, String) -> Unit
) {
    val isEditing = editingDevice != null
    val deviceTypeOptions = listOf(
        "Core Switch",
        "Distribution Switch",
        "Edge Switch",
        "UPS",
        "Rack",
        "Screen",
        "VMS"
    )

    var device by remember(editingDevice) {
        mutableStateOf(
            editingDevice?.deviceType?.ifBlank { editingDevice.name } ?: ""
        )
    }
    var quantity by remember(editingDevice) { mutableStateOf((editingDevice?.quantity ?: 1).toString()) }
    var firmware by remember(editingDevice) { mutableStateOf(editingDevice?.firmware ?: "") }
    var brand by remember(editingDevice) { mutableStateOf(editingDevice?.brand ?: "") }
    var model by remember(editingDevice) { mutableStateOf(editingDevice?.model ?: "") }
    var username by remember(editingDevice) { mutableStateOf(editingDevice?.username ?: "") }
    var password by remember(editingDevice) { mutableStateOf(editingDevice?.password ?: "") }

    CrestModalDialog(
        title = if (isEditing) "Edit Device — ${site.name}" else "Add New Device — ${site.name}",
        subtitle = "Configure device type, brand/model, quantity, firmware, and credentials.",
        icon = Icons.Default.DevicesOther,
        onDismiss = onDismiss,
        footer = {
            CrestDialogFooter(
                confirmText = if (isEditing) "Save Changes" else "Add Device",
                confirmEnabled = !isBusy && device.isNotBlank(),
                onCancel = onDismiss,
                onConfirm = {
                    val cleanDevice = device.trim()
                    val payload = JSONObject().apply {
                        put("device", cleanDevice)
                        put("brand", brand.trim().ifBlank { JSONObject.NULL })
                        put("model", model.trim().ifBlank { JSONObject.NULL })
                        put("firmware", firmware.trim().ifBlank { JSONObject.NULL })
                        put("username", username.trim().ifBlank { JSONObject.NULL })
                        put("password", password.ifBlank { JSONObject.NULL })
                        if (!cleanDevice.equals("VMS", ignoreCase = true)) {
                            put("quantity", quantity.toIntOrNull()?.coerceAtLeast(1) ?: 1)
                        } else if (isEditing) {
                            put("quantity", JSONObject.NULL)
                        }
                    }
                    onSubmit(payload, if (isEditing) "Device updated" else "Device added")
                }
            )
        }
    ) {
        NumberedSectionHeader(1, "Device & Quantity")
        SiteDropdownPickerField(
            label = "Device Type / Name *",
            value = device,
            placeholder = "Select or type below...",
            options = deviceTypeOptions,
            onSelect = { device = it },
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = device,
            onValueChange = { device = it },
            label = { Text("Custom Device Name", fontSize = 11.sp) },
            placeholder = { Text("e.g. Core Switch, UPS, VMS", fontSize = 11.sp) },
            singleLine = true,
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            if (!device.trim().equals("VMS", ignoreCase = true)) {
                OutlinedTextField(
                    value = quantity,
                    onValueChange = { quantity = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Quantity", fontSize = 11.sp) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(0.7f)
                )
            }
            OutlinedTextField(
                value = firmware,
                onValueChange = { firmware = it },
                label = { Text("Firmware", fontSize = 11.sp) },
                placeholder = { Text("v1.0.0", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1.3f)
            )
        }

        NumberedSectionHeader(2, "Brand, Model & Credentials")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = brand,
                onValueChange = { brand = it },
                label = { Text("Brand", fontSize = 11.sp) },
                placeholder = { Text("Cisco / APC", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = model,
                onValueChange = { model = it },
                label = { Text("Model", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Username", fontSize = 11.sp) },
                placeholder = { Text("admin", fontSize = 11.sp) },
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password", fontSize = 11.sp) },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.weight(1f)
            )
        }
    }
}
