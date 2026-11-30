package com.crestsolutions.field.ui

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

private object AvatarBitmapCache {
    private val cache = ConcurrentHashMap<String, ImageBitmap>()

    fun get(key: String): ImageBitmap? = cache[key]
    fun put(key: String, bmp: ImageBitmap) {
        if (cache.size > 60) cache.clear()
        cache[key] = bmp
    }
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
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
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
                    conn.inputStream.use { stream ->
                        BitmapFactory.decodeStream(stream)?.asImageBitmap()
                    }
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
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = label.uppercase(),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = Color.Gray
            )
            Text(
                text = value,
                fontSize = 20.sp,
                fontWeight = FontWeight.ExtraBold,
                color = CrestForest
            )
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
