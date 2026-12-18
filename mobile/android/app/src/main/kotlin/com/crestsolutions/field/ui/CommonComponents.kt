package com.crestsolutions.field.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Base64
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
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
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.data.AnnouncementItem
import com.crestsolutions.field.data.AssignedAssetVerificationItem
import com.crestsolutions.field.data.MonthlyAssetVerificationSummary
import com.crestsolutions.field.data.SpecialDayInfo
import com.crestsolutions.field.ui.theme.CrestCardBorder
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.ui.theme.CrestMintBg
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

private object AvatarBitmapCache {
    private val cache = ConcurrentHashMap<String, ImageBitmap>()

    fun get(key: String): ImageBitmap? = cache[key]
    fun put(key: String, bmp: ImageBitmap) {
        if (cache.size > 60) cache.clear()
        cache[key] = bmp
    }
}

private fun decodeSampledBitmap(bytes: ByteArray, maxDim: Int = 256): ImageBitmap? {
    if (bytes.isEmpty()) return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    var sampleSize = 1
    while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
        sampleSize *= 2
    }
    val opts = BitmapFactory.Options().apply {
        inSampleSize = sampleSize
        inPreferredConfig = android.graphics.Bitmap.Config.RGB_565
    }
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)?.asImageBitmap()
}

private suspend fun decodeUserPhotoBitmap(
    rawUrl: String,
    serverBaseUrl: String
): ImageBitmap? = withContext(Dispatchers.IO) {
    val trimmed = rawUrl.trim()
    if (trimmed.isEmpty()) return@withContext null

    AvatarBitmapCache.get(trimmed)?.let { return@withContext it }

    val decoded = runCatching {
        if (trimmed.startsWith("data:", ignoreCase = true)) {
            val base64Part = trimmed.substringAfter("base64,", "")
            if (base64Part.isBlank()) return@runCatching null
            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
            decodeSampledBitmap(bytes)
        } else {
            val fullUrl = when {
                trimmed.startsWith("http://", true) || trimmed.startsWith("https://", true) -> trimmed
                trimmed.startsWith("/") -> "${serverBaseUrl.trimEnd('/')}$trimmed"
                else -> "${serverBaseUrl.trimEnd('/')}/$trimmed"
            }
            val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8_000
                readTimeout = 10_000
                setRequestProperty("Connection", "close")
            }
            try {
                if (conn.responseCode in 200..299) {
                    val bytes = conn.inputStream.use { it.readBytes() }
                    decodeSampledBitmap(bytes)
                } else {
                    null
                }
            } finally {
                conn.disconnect()
            }
        }
    }.getOrNull()

    if (decoded != null) {
        AvatarBitmapCache.put(trimmed, decoded)
    }
    decoded
}

@Composable
fun CompanyLogo(
    logoUrl: String?,
    serverBaseUrl: String,
    size: Dp = 36.dp,
    cornerRadius: Dp = 10.dp
) {
    var imageBitmap by remember(logoUrl) {
        mutableStateOf(logoUrl?.trim()?.let { AvatarBitmapCache.get(it) })
    }

    LaunchedEffect(logoUrl, serverBaseUrl) {
        if (!logoUrl.isNullOrBlank() && imageBitmap == null) {
            imageBitmap = decodeUserPhotoBitmap(logoUrl, serverBaseUrl)
        }
    }

    val bmp = imageBitmap
    if (bmp != null) {
        Box(
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape(cornerRadius))
                .background(Color.White)
                .border(1.dp, Color(0xFFE5E7EB), RoundedCornerShape(cornerRadius))
                .padding(3.dp),
            contentAlignment = Alignment.Center
        ) {
            Image(
                bitmap = bmp,
                contentDescription = "Company Logo",
                contentScale = ContentScale.Fit,
                modifier = Modifier.fillMaxSize()
            )
        }
    } else {
        Box(
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape(cornerRadius))
                .background(Brush.linearGradient(listOf(CrestGreen, CrestForest))),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Default.Layers,
                contentDescription = "Company Logo",
                tint = Color.White,
                modifier = Modifier.size(size * 0.55f)
            )
        }
    }
}

@Composable
fun UserAvatar(
    photoUrl: String?,
    displayName: String,
    serverBaseUrl: String,
    size: Dp = 44.dp,
    borderColor: Color = CrestGreen,
    borderWidth: Dp = 2.dp
) {
    var imageBitmap by remember(photoUrl) {
        mutableStateOf(photoUrl?.trim()?.let { AvatarBitmapCache.get(it) })
    }

    LaunchedEffect(photoUrl, serverBaseUrl) {
        if (!photoUrl.isNullOrBlank() && imageBitmap == null) {
            imageBitmap = decodeUserPhotoBitmap(photoUrl, serverBaseUrl)
        }
    }

    val initials = remember(displayName) {
        val parts = displayName.trim().split("\\s+".toRegex()).filter { it.isNotBlank() }
        when {
            parts.size >= 2 -> "${parts[0].first().uppercaseChar()}${parts[1].first().uppercaseChar()}"
            parts.size == 1 -> parts[0].take(2).uppercase()
            else -> "U"
        }
    }

    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .border(borderWidth, borderColor, CircleShape)
            .background(Brush.linearGradient(listOf(CrestGreen, CrestForest))),
        contentAlignment = Alignment.Center
    ) {
        val bmp = imageBitmap
        if (bmp != null) {
            Image(
                bitmap = bmp,
                contentDescription = displayName,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        } else {
            Text(
                text = initials,
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = (size.value * 0.36f).sp
            )
        }
    }
}

@Composable
fun KpiMiniCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    accent: Color = CrestForest
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, CrestCardBorder),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(3.dp)
                    .background(accent)
            )
            Column(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = label.uppercase(),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF64748B)
                )
                Text(
                    text = value,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = accent
                )
            }
        }
    }
}

@Composable
fun EmptyStateCard(
    title: String,
    subtitle: String
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(
                text = title,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = Color(0xFF111827)
            )
            Text(
                text = subtitle,
                fontSize = 12.sp,
                color = Color.Gray
            )
        }
    }
}

@Composable
fun SpecialDayBannerCard(
    specialDay: SpecialDayInfo
) {
    val isHoliday = specialDay.isPublicHoliday
    val gradientColors = if (isHoliday) {
        listOf(Color(0xFFFFFBEB), Color(0xFFFEF3C7))
    } else {
        listOf(Color(0xFFEEF2FF), Color(0xFFE0E7FF))
    }
    val borderColor = if (isHoliday) Color(0xFFFCD34D) else Color(0xFFA5B4FC)
    val badgeBg = if (isHoliday) Color(0xFFD97706) else Color(0xFF4F46E5)
    val titleColor = if (isHoliday) Color(0xFF78350F) else Color(0xFF1E1B4B)
    val msgColor = if (isHoliday) Color(0xFF92400E) else Color(0xFF3730A3)
    val emojiBg = if (isHoliday) Color(0xFFFDE68A) else Color(0xFFC7D2FE)

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, borderColor),
        colors = CardDefaults.cardColors(containerColor = Color.Transparent),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Brush.horizontalGradient(gradientColors))
                .padding(horizontal = 14.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(emojiBg),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = specialDay.emoji.ifBlank { "🎉" },
                    fontSize = 22.sp
                )
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(badgeBg)
                        .padding(horizontal = 7.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = specialDay.badge.uppercase(),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 0.6.sp,
                        color = Color.White
                    )
                }
                Text(
                    text = specialDay.title,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = titleColor
                )
                if (specialDay.message.isNotBlank()) {
                    Text(
                        text = specialDay.message,
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        fontWeight = FontWeight.Medium,
                        color = msgColor
                    )
                }
            }
        }
    }
}

private val ANNOUNCEMENT_ROLE_OPTIONS = listOf(
    "all" to "All Staff",
    "project staff" to "Project Staff",
    "sales" to "Sales",
    "office-staff" to "Office Staff",
    "supervisor" to "Supervisor",
    "storekeeper" to "Storekeeper",
    "manager" to "Manager",
    "admin" to "Admin",
    "client" to "Client"
)

private fun announcementRoleLabel(role: String): String {
    return ANNOUNCEMENT_ROLE_OPTIONS.firstOrNull { it.first.equals(role, ignoreCase = true) }?.second
        ?: role.replaceFirstChar { it.uppercaseChar() }
}

@Composable
fun AnnouncementsDashboardCard(
    announcements: List<AnnouncementItem>,
    canPublish: Boolean,
    isBusy: Boolean = false,
    staffList: List<com.crestsolutions.field.data.StaffUser> = emptyList(),
    onPublish: (title: String, message: String, priority: String, targetRoles: List<String>, targetUserIds: List<String>) -> Unit = { _, _, _, _, _ -> },
    onDelete: (id: String) -> Unit = {}
) {
    if (announcements.isEmpty() && !canPublish) return

    var showComposer by remember { mutableStateOf(false) }
    var title by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf("normal") }
    var targetMode by remember { mutableStateOf("roles") } // "roles" | "staff"
    var selectedRoles by remember { mutableStateOf(listOf("all")) }
    var selectedStaffIds by remember { mutableStateOf(listOf<String>()) }
    var staffSearch by remember { mutableStateOf("") }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFFDE68A)),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFFFFFBEB))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Campaign,
                        contentDescription = null,
                        tint = Color(0xFFB45309),
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "ANNOUNCEMENTS",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 0.7.sp,
                        color = Color(0xFF92400E)
                    )
                    if (announcements.isNotEmpty()) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xFFD97706))
                                .padding(horizontal = 7.dp, vertical = 1.dp)
                        ) {
                            Text(
                                text = "${announcements.size}",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }
                    }
                }
                if (canPublish) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(CrestForest)
                            .clickable(enabled = !isBusy) { showComposer = true }
                            .padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Add,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = "Announce",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                    }
                }
            }

            if (announcements.isEmpty()) {
                Text(
                    text = "No announcements yet. Tap Announce to broadcast a role-targeted update.",
                    fontSize = 12.sp,
                    color = Color(0xFF6B7280),
                    modifier = Modifier.padding(14.dp)
                )
            } else {
                announcements.take(3).forEachIndexed { idx, item ->
                    if (idx > 0) {
                        HorizontalDivider(color = Color(0xFFF3F4F6))
                    }
                    val isUrgent = item.priority.equals("urgent", ignoreCase = true)
                    val isImportant = item.priority.equals("important", ignoreCase = true)
                    val pBg = when {
                        isUrgent -> Color(0xFFFEE2E2)
                        isImportant -> Color(0xFFFEF3C7)
                        else -> Color(0xFFECFDF5)
                    }
                    val pFg = when {
                        isUrgent -> Color(0xFFB91C1C)
                        isImportant -> Color(0xFFB45309)
                        else -> CrestForest
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier
                                    .weight(1f)
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(pBg)
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = when {
                                            isUrgent -> "URGENT"
                                            isImportant -> "IMPORTANT"
                                            else -> "NOTICE"
                                        },
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = pFg
                                    )
                                }
                                if (item.targetUserNames.isNotEmpty()) {
                                    item.targetUserNames.forEach { uName ->
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(Color(0xFFECFDF5))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = uName,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = CrestForest
                                            )
                                        }
                                    }
                                } else {
                                    item.targetRoles.forEach { r ->
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(6.dp))
                                                .background(Color(0xFFF1F5F9))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = announcementRoleLabel(r),
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = Color(0xFF475569)
                                            )
                                        }
                                    }
                                }
                            }
                            if (canPublish) {
                                Icon(
                                    imageVector = Icons.Default.Delete,
                                    contentDescription = "Delete",
                                    tint = Color(0xFF9CA3AF),
                                    modifier = Modifier
                                        .size(16.dp)
                                        .clickable(enabled = !isBusy) { onDelete(item.id) }
                                )
                            }
                        }

                        Text(
                            text = item.title,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF111827)
                        )
                        Text(
                            text = item.message,
                            fontSize = 12.sp,
                            lineHeight = 16.sp,
                            color = Color(0xFF4B5563)
                        )
                        Text(
                            text = "By ${item.createdByName} (${announcementRoleLabel(item.createdByRole)}) • Notified ${item.notifiedCount}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Medium,
                            color = Color(0xFF6B7280)
                        )
                    }
                }
            }
        }
    }

    if (showComposer) {
        CrestModalDialog(
            title = "New Announcement",
            subtitle = "Broadcast notice and push notification",
            icon = Icons.Default.Campaign,
            onDismiss = { if (!isBusy) showComposer = false },
            footer = {
                CrestDialogFooter(
                    confirmText = "Publish & Notify",
                    confirmEnabled = !isBusy && title.trim().length >= 2 && message.trim().length >= 3 && (targetMode != "staff" || selectedStaffIds.isNotEmpty()),
                    onCancel = { showComposer = false },
                    onConfirm = {
                        onPublish(
                            title.trim(),
                            message.trim(),
                            priority,
                            if (targetMode == "staff") listOf("direct") else selectedRoles,
                            if (targetMode == "staff") selectedStaffIds else emptyList()
                        )
                        title = ""
                        message = ""
                        priority = "normal"
                        targetMode = "roles"
                        selectedRoles = listOf("all")
                        selectedStaffIds = emptyList()
                        staffSearch = ""
                        showComposer = false
                    }
                )
            }
        ) {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = message,
                        onValueChange = { message = it },
                        label = { Text("Announcement Message") },
                        minLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text(
                        text = "Priority",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF4B5563)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("normal" to "Normal", "important" to "Important", "urgent" to "Urgent").forEach { (pVal, pLbl) ->
                            FilterChip(
                                selected = priority == pVal,
                                onClick = { priority = pVal },
                                label = { Text(pLbl, fontSize = 11.sp) }
                            )
                        }
                    }
                    Text(
                        text = "Target Audience (Notification Recipients)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF4B5563)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(
                            selected = targetMode == "roles",
                            onClick = { targetMode = "roles" },
                            label = { Text("By Role", fontSize = 11.sp) }
                        )
                        if (staffList.isNotEmpty()) {
                            FilterChip(
                                selected = targetMode == "staff",
                                onClick = { targetMode = "staff" },
                                label = {
                                    Text(
                                        if (selectedStaffIds.isEmpty()) "Single / Specific Staff"
                                        else "Specific Staff (${selectedStaffIds.size})",
                                        fontSize = 11.sp
                                    )
                                }
                            )
                        }
                    }
                    if (targetMode == "roles") {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            ANNOUNCEMENT_ROLE_OPTIONS.forEach { (rVal, rLbl) ->
                                val isSelected = selectedRoles.contains(rVal)
                                FilterChip(
                                    selected = isSelected,
                                    onClick = {
                                        selectedRoles = if (rVal == "all") {
                                            listOf("all")
                                        } else {
                                            val withoutAll = selectedRoles.filter { it != "all" }
                                            val next = if (withoutAll.contains(rVal)) {
                                                withoutAll.filter { it != rVal }
                                            } else {
                                                withoutAll + rVal
                                            }
                                            next.ifEmpty { listOf("all") }
                                        }
                                    },
                                    label = { Text(rLbl, fontSize = 11.sp) }
                                )
                            }
                        }
                    } else {
                        OutlinedTextField(
                            value = staffSearch,
                            onValueChange = { staffSearch = it },
                            placeholder = { Text("Search staff by name or role...", fontSize = 12.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        val q = staffSearch.trim().lowercase()
                        val filteredStaff = staffList.filter { s ->
                            q.isBlank() ||
                                s.displayName.lowercase().contains(q) ||
                                s.role.lowercase().contains(q)
                        }
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(10.dp))
                                .background(Color(0xFFF8FBF9)),
                            verticalArrangement = Arrangement.spacedBy(1.dp)
                        ) {
                            filteredStaff.take(12).forEach { s ->
                                val isSel = selectedStaffIds.contains(s.uid)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(if (isSel) Color(0xFFECFDF5) else Color.White)
                                        .clickable {
                                            selectedStaffIds = if (isSel) {
                                                selectedStaffIds.filter { it != s.uid }
                                            } else {
                                                selectedStaffIds + s.uid
                                            }
                                        }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = s.displayName,
                                            fontSize = 12.sp,
                                            fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                                            color = if (isSel) CrestForest else Color(0xFF111827)
                                        )
                                        Text(
                                            text = announcementRoleLabel(s.role),
                                            fontSize = 10.sp,
                                            color = Color(0xFF6B7280)
                                        )
                                    }
                                    Text(
                                        text = if (isSel) "✓ Selected" else "Select",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (isSel) CrestForest else Color(0xFF9CA3AF)
                                    )
                                }
                            }
                        }
                    }
        }
    }
}

@Composable
fun AssetVerificationDashboardCard(
    summary: MonthlyAssetVerificationSummary,
    isBusy: Boolean = false,
    onSubmitVerification: (month: String, items: List<AssignedAssetVerificationItem>) -> Unit
) {
    if (summary.myAssets.isEmpty() || !summary.isVerificationWindow || summary.pendingCount == 0) return

    var showDialog by remember { mutableStateOf(false) }
    var draftItems by remember(summary.myAssets) { mutableStateOf(summary.myAssets) }

    val isDueNow = summary.isVerificationWindow && summary.pendingCount > 0
    val allVerified = summary.pendingCount == 0

    val cardBg = when {
        isDueNow -> Color(0xFFFFFBEB)
        allVerified -> Color(0xFFECFDF5)
        else -> Color.White
    }
    val borderColor = when {
        isDueNow -> Color(0xFFF59E0B)
        allVerified -> Color(0xFF6EE7B7)
        else -> Color(0xFFE2E8F0)
    }
    val accentColor = when {
        isDueNow -> Color(0xFFB45309)
        allVerified -> CrestForest
        else -> Color(0xFF1E293B)
    }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = cardBg),
        border = BorderStroke(1.dp, borderColor),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = if (allVerified) Icons.Default.CheckCircle else Icons.Default.VerifiedUser,
                    contentDescription = null,
                    tint = accentColor,
                    modifier = Modifier.size(22.dp)
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = if (isDueNow) {
                            "ASSET VERIFICATION DUE (${summary.month})"
                        } else {
                            "MONTHLY ASSET VERIFICATION (${summary.month})"
                        },
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 0.6.sp,
                        color = accentColor
                    )
                    Text(
                        text = if (allVerified) {
                            "All ${summary.totalAssigned} assigned asset(s) verified"
                        } else {
                            "${summary.pendingCount} of ${summary.totalAssigned} asset(s) pending verification"
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF111827)
                    )
                    Text(
                        text = "Due before month end (${summary.windowStartDate} – ${summary.deadlineDate})",
                        fontSize = 11.sp,
                        color = Color(0xFF6B7280)
                    )
                }
            }

            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (isDueNow) Color(0xFFD97706) else CrestForest)
                    .clickable(enabled = !isBusy) {
                        draftItems = summary.myAssets
                        showDialog = true
                    }
                    .padding(horizontal = 11.dp, vertical = 7.dp)
            ) {
                Text(
                    text = if (allVerified) "Review" else "Verify",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
            }
        }
    }

    if (showDialog) {
        CrestModalDialog(
            title = "Verify Assigned Assets",
            subtitle = "Monthly check (${summary.month})",
            icon = Icons.Default.VerifiedUser,
            onDismiss = { if (!isBusy) showDialog = false },
            footer = {
                CrestDialogFooter(
                    confirmText = "Confirm & Verify (${draftItems.size})",
                    confirmEnabled = !isBusy,
                    onCancel = { showDialog = false },
                    onConfirm = {
                        onSubmitVerification(summary.month, draftItems)
                        showDialog = false
                    }
                )
            }
        ) {
                    Text(
                        text = "Confirm status & condition for each assigned tool/vehicle. Damaged or Missing reports alert Management immediately.",
                        fontSize = 11.sp,
                        color = Color(0xFF6B7280)
                    )
                    draftItems.forEachIndexed { index, item ->
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFF8FAFC)),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = item.assetName,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF0F172A)
                                )
                                if (item.serialOrPlate.isNotBlank() || item.subtitle.isNotBlank()) {
                                    Text(
                                        text = listOf(item.subtitle, item.serialOrPlate.takeIf { it.isNotBlank() }?.let { "SN/Plate: $it" })
                                            .filterNotNull()
                                            .filter { it.isNotBlank() }
                                            .joinToString(" • "),
                                        fontSize = 11.sp,
                                        color = Color(0xFF64748B)
                                    )
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    listOf("Verified", "Damaged", "Missing").forEach { st ->
                                        FilterChip(
                                            selected = item.verificationStatus == st,
                                            onClick = {
                                                draftItems = draftItems.toMutableList().also { list ->
                                                    list[index] = item.copy(
                                                        verificationStatus = st,
                                                        verifiedCondition = if (st == "Damaged") "Damaged" else item.verifiedCondition
                                                    )
                                                }
                                            },
                                            label = { Text(st, fontSize = 11.sp) }
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    listOf("Good", "Fair", "Needs Repair", "Damaged").forEach { cond ->
                                        FilterChip(
                                            selected = item.verifiedCondition == cond,
                                            onClick = {
                                                draftItems = draftItems.toMutableList().also { list ->
                                                    list[index] = item.copy(verifiedCondition = cond)
                                                }
                                            },
                                            label = { Text(cond, fontSize = 10.sp) }
                                        )
                                    }
                                }
                                OutlinedTextField(
                                    value = item.note,
                                    onValueChange = { txt ->
                                        draftItems = draftItems.toMutableList().also { list ->
                                            list[index] = item.copy(note = txt)
                                        }
                                    },
                                    label = { Text("Note (optional)", fontSize = 11.sp) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
        }
    }
}

private val DATE_DISPLAY_FORMAT: DateTimeFormatter =
    DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.US)

private val TIME_DISPLAY_FORMAT: DateTimeFormatter =
    DateTimeFormatter.ofPattern("hh:mm a", Locale.US)

fun formatYmdForDisplay(raw: String?): String {
    val trimmed = raw?.trim().orEmpty()
    if (trimmed.isBlank()) return ""
    return runCatching { LocalDate.parse(trimmed.take(10)).format(DATE_DISPLAY_FORMAT) }
        .getOrDefault(trimmed)
}

fun formatHmForDisplay(raw: String?): String {
    val trimmed = raw?.trim().orEmpty()
    if (trimmed.isBlank()) return ""
    return runCatching {
        val parts = trimmed.split(":")
        val h = parts[0].toInt().coerceIn(0, 23)
        val m = parts[1].take(2).toInt().coerceIn(0, 59)
        LocalTime.of(h, m).format(TIME_DISPLAY_FORMAT)
    }.getOrDefault(trimmed)
}

@Composable
fun DatePickerField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "Select date",
    enabled: Boolean = true,
    allowClear: Boolean = false
) {
    val context = LocalContext.current
    val formatted = remember(value) { formatYmdForDisplay(value) }
    val hasValue = value.trim().isNotBlank()

    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (enabled) CrestForest else Color(0xFF9CA3AF),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .border(
                    BorderStroke(1.dp, if (hasValue) CrestGreen.copy(alpha = 0.55f) else CrestCardBorder),
                    RoundedCornerShape(12.dp)
                )
                .background(if (!enabled) Color(0xFFF3F4F6) else if (hasValue) CrestMintBg.copy(alpha = 0.45f) else Color.White)
                .then(
                    if (enabled) {
                        Modifier.clickable {
                            val parsed = runCatching { LocalDate.parse(value.trim().take(10)) }
                                .getOrDefault(LocalDate.now())
                            DatePickerDialog(
                                context,
                                { _, year, month, day ->
                                    onValueChange(String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, day))
                                },
                                parsed.year,
                                parsed.monthValue - 1,
                                parsed.dayOfMonth
                            ).show()
                        }
                    } else Modifier
                )
                .padding(horizontal = 12.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(
                    imageVector = Icons.Default.CalendarToday,
                    contentDescription = null,
                    tint = if (enabled) CrestForest else Color(0xFF9CA3AF),
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = formatted.ifBlank { placeholder },
                    fontSize = 13.sp,
                    fontWeight = if (hasValue) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (!enabled) Color(0xFF9CA3AF) else if (hasValue) Color(0xFF111827) else Color(0xFF6B7280),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (enabled && allowClear && hasValue) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Clear date",
                    tint = Color(0xFF6B7280),
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { onValueChange("") }
                )
            } else if (enabled) {
                Icon(
                    imageVector = Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = Color(0xFF6B7280),
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

@Composable
fun TimePickerField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "Select time",
    enabled: Boolean = true,
    allowClear: Boolean = false
) {
    val context = LocalContext.current
    val formatted = remember(value) { formatHmForDisplay(value) }
    val hasValue = value.trim().isNotBlank()

    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = if (enabled) CrestForest else Color(0xFF9CA3AF),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .border(
                    BorderStroke(1.dp, if (hasValue) CrestGreen.copy(alpha = 0.55f) else CrestCardBorder),
                    RoundedCornerShape(12.dp)
                )
                .background(if (!enabled) Color(0xFFF3F4F6) else if (hasValue) CrestMintBg.copy(alpha = 0.45f) else Color.White)
                .then(
                    if (enabled) {
                        Modifier.clickable {
                            val now = LocalTime.now()
                            val parts = value.trim().split(":")
                            val initH = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: now.hour
                            val initM = parts.getOrNull(1)?.take(2)?.toIntOrNull()?.coerceIn(0, 59) ?: now.minute
                            TimePickerDialog(
                                context,
                                { _, h, m ->
                                    onValueChange(String.format(Locale.US, "%02d:%02d", h, m))
                                },
                                initH,
                                initM,
                                false
                            ).show()
                        }
                    } else Modifier
                )
                .padding(horizontal = 12.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(
                    imageVector = Icons.Default.AccessTime,
                    contentDescription = null,
                    tint = if (enabled) CrestForest else Color(0xFF9CA3AF),
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = formatted.ifBlank { placeholder },
                    fontSize = 13.sp,
                    fontWeight = if (hasValue) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (!enabled) Color(0xFF9CA3AF) else if (hasValue) Color(0xFF111827) else Color(0xFF6B7280),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (enabled && allowClear && hasValue) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Clear time",
                    tint = Color(0xFF6B7280),
                    modifier = Modifier
                        .size(16.dp)
                        .clickable { onValueChange("") }
                )
            } else if (enabled) {
                Icon(
                    imageVector = Icons.Default.KeyboardArrowDown,
                    contentDescription = null,
                    tint = Color(0xFF6B7280),
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

suspend fun playStartupChime() = withContext(Dispatchers.Default) {
    runCatching {
        val sampleRate = 44100
        val durationSec = 1.45
        val numSamples = (sampleRate * durationSec).toInt()
        val pcm = ShortArray(numSamples)

        // Warm ascending major-9th arpeggio: C5, E5, G5, D6
        val notes = listOf(
            0.00 to 523.25,
            0.14 to 659.25,
            0.28 to 783.99,
            0.44 to 1174.66
        )

        for (i in 0 until numSamples) {
            val t = i.toDouble() / sampleRate
            var sample = 0.0
            for ((startTime, freq) in notes) {
                val dt = t - startTime
                if (dt >= 0.0) {
                    val attack = (dt / 0.025).coerceAtMost(1.0)
                    val decay = exp(-dt * 3.4)
                    val fundamental = sin(2.0 * PI * freq * dt)
                    val overtone = 0.22 * sin(2.0 * PI * (freq * 2.0) * dt)
                    sample += attack * decay * (fundamental + overtone)
                }
            }
            val masterFade = if (t > 1.15) ((durationSec - t) / 0.30).coerceIn(0.0, 1.0) else 1.0
            val scaled = (sample * 0.18 * masterFade * Short.MAX_VALUE).toInt()
                .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
            pcm[i] = scaled.toShort()
        }

        val minBuf = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        val bufferBytes = maxOf(minBuf, pcm.size * 2)
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(bufferBytes)
            .setTransferMode(AudioTrack.MODE_STATIC)
            .build()

        track.write(pcm, 0, pcm.size)
        track.play()
        kotlinx.coroutines.delay((durationSec * 1000).toLong() + 120L)
        runCatching { track.stop() }
        runCatching { track.release() }
    }
}

@Composable
fun CrestLaunchSplash(
    companyName: String,
    logoUrl: String?,
    serverBaseUrl: String
) {
    val logoScale = remember { Animatable(0.55f) }
    val logoAlpha = remember { Animatable(0f) }
    val textAlpha = remember { Animatable(0f) }
    val textOffsetY = remember { Animatable(22f) }
    val barProgress = remember { Animatable(0f) }

    val pulse = rememberInfiniteTransition(label = "splashPulse")
    val ringScale by pulse.animateFloat(
        initialValue = 0.92f,
        targetValue = 1.38f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "ringScale"
    )
    val ringAlpha by pulse.animateFloat(
        initialValue = 0.45f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "ringAlpha"
    )

    LaunchedEffect(Unit) {
        coroutineScope {
            launch { playStartupChime() }
            launch { logoAlpha.animateTo(1f, tween(450)) }
            launch {
                logoScale.animateTo(
                    1f,
                    spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessLow)
                )
            }
            launch {
                kotlinx.coroutines.delay(180)
                textAlpha.animateTo(1f, tween(500))
            }
            launch {
                kotlinx.coroutines.delay(180)
                textOffsetY.animateTo(0f, tween(520, easing = FastOutSlowInEasing))
            }
            launch {
                barProgress.animateTo(1f, tween(1650, easing = FastOutSlowInEasing))
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF0E261B), Color(0xFF173824), CrestForest)
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp),
            modifier = Modifier.padding(horizontal = 32.dp)
        ) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.size(140.dp)) {
                Box(
                    modifier = Modifier
                        .size(120.dp)
                        .scale(ringScale)
                        .alpha(ringAlpha)
                        .clip(CircleShape)
                        .border(2.dp, Color(0xFF6EE7B7), CircleShape)
                )
                Box(
                    modifier = Modifier
                        .size(98.dp)
                        .scale(logoScale.value)
                        .alpha(logoAlpha.value)
                        .clip(RoundedCornerShape(24.dp))
                        .background(Color.White)
                        .padding(10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CompanyLogo(
                        logoUrl = logoUrl,
                        serverBaseUrl = serverBaseUrl,
                        size = 76.dp
                    )
                }
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(5.dp),
                modifier = Modifier
                    .offset(y = textOffsetY.value.dp)
                    .alpha(textAlpha.value)
            ) {
                Text(
                    text = companyName.ifBlank { "CREST Field" },
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                    letterSpacing = 0.6.sp
                )
                Text(
                    text = "Field Operations & Live Dispatch",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFFA7F3D0)
                )
            }

            Box(
                modifier = Modifier
                    .width(150.dp)
                    .height(4.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.18f))
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(barProgress.value.coerceIn(0f, 1f))
                        .height(4.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.horizontalGradient(listOf(Color(0xFF6EE7B7), CrestGreen))
                        )
                )
            }
        }
    }
}

@Composable
fun CrestModalDialog(
    title: String,
    subtitle: String? = null,
    icon: ImageVector? = null,
    onDismiss: () -> Unit,
    headerGradient: List<Color> = listOf(Color(0xFF173824), CrestForest, CrestGreen),
    maxBodyHeight: Dp = 540.dp,
    scrollable: Boolean = true,
    footer: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 18.dp),
            shape = RoundedCornerShape(22.dp),
            color = Color.White,
            shadowElevation = 10.dp
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(headerGradient))
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            if (icon != null) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(RoundedCornerShape(11.dp))
                                        .background(Color.White.copy(alpha = 0.16f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(19.dp)
                                    )
                                }
                            }
                            Column {
                                Text(
                                    text = title,
                                    color = Color.White,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 16.sp
                                )
                                if (!subtitle.isNullOrBlank()) {
                                    Text(
                                        text = subtitle,
                                        color = Color(0xFFD1FAE5),
                                        fontSize = 11.sp
                                    )
                                }
                            }
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.14f))
                        ) {
                            Icon(
                                imageVector = Icons.Default.Close,
                                contentDescription = "Close",
                                tint = Color.White,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                val bodyModifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = maxBodyHeight)
                    .let { if (scrollable) it.verticalScroll(rememberScrollState()) else it }
                    .padding(16.dp)

                Column(
                    modifier = bodyModifier,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content
                )

                if (footer != null) {
                    HorizontalDivider(color = Color(0xFFE5E7EB))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFFFAFAFA))
                            .padding(horizontal = 16.dp, vertical = 12.dp)
                    ) {
                        footer()
                    }
                }
            }
        }
    }
}

@Composable
fun CrestDialogFooter(
    confirmText: String,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
    cancelText: String = "Cancel",
    confirmEnabled: Boolean = true,
    confirmColor: Color = CrestForest,
    confirmIcon: ImageVector? = null
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        OutlinedButton(
            onClick = onCancel,
            modifier = Modifier
                .weight(1f)
                .height(44.dp),
            shape = RoundedCornerShape(12.dp),
            border = BorderStroke(1.dp, Color(0xFFD1D5DB))
        ) {
            Text(
                text = cancelText,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                color = Color(0xFF374151)
            )
        }
        Button(
            onClick = onConfirm,
            enabled = confirmEnabled,
            modifier = Modifier
                .weight(1.35f)
                .height(44.dp),
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(containerColor = confirmColor)
        ) {
            if (confirmIcon != null) {
                Icon(
                    imageVector = confirmIcon,
                    contentDescription = null,
                    modifier = Modifier
                        .size(16.dp)
                        .padding(end = 4.dp)
                )
            }
            Text(
                text = confirmText,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp
            )
        }
    }
}

@Composable
fun CrestFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(20.dp))
            .background(if (selected) CrestForest else Color.White)
            .border(
                width = 1.dp,
                color = if (selected) CrestForest else Color(0xFFE2E8F0),
                shape = RoundedCornerShape(20.dp)
            )
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
            color = if (selected) Color.White else Color(0xFF475569),
            maxLines = 1
        )
    }
}
