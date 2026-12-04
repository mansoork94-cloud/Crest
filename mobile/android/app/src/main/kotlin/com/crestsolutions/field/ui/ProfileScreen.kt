package com.crestsolutions.field.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.crestsolutions.field.data.UserPointsSummary
import com.crestsolutions.field.data.UserProfileDetails
import com.crestsolutions.field.ui.theme.CrestForest
import com.crestsolutions.field.ui.theme.CrestGreen
import com.crestsolutions.field.data.UserSession
import java.io.ByteArrayOutputStream

private fun bitmapToDataUri(bitmap: Bitmap): String {
    val maxDim = 360
    val ratio = minOf(maxDim.toFloat() / bitmap.width, maxDim.toFloat() / bitmap.height, 1f)
    val scaled = Bitmap.createScaledBitmap(
        bitmap,
        (bitmap.width * ratio).toInt().coerceAtLeast(1),
        (bitmap.height * ratio).toInt().coerceAtLeast(1),
        true
    )
    val out = ByteArrayOutputStream()
    scaled.compress(Bitmap.CompressFormat.JPEG, 75, out)
    val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    return "data:image/jpeg;base64,$b64"
}

private val ProfileForest = Color(0xFF2E5B3E)
private val ProfileGreen = Color(0xFF52AB76)
private val ProfileMintBg = Color(0xFFEDF6F0)
private val ProfileSurface = Color(0xFFF8FAF9)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileDialog(
    user: UserSession,
    profileDetails: UserProfileDetails?,
    serverBaseUrl: String,
    points: UserPointsSummary,
    isBusy: Boolean,
    onDismiss: () -> Unit,
    onSaveProfile: (
        firstName: String,
        lastName: String,
        phoneNumber: String,
        emiratesId: String,
        dateOfBirth: String,
        gender: String
    ) -> Unit,
    onChangePassword: (currentPassword: String, newPassword: String, onSuccess: () -> Unit) -> Unit,
    onUpdatePhoto: (photoDataUri: String) -> Unit,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { bmp ->
        if (bmp != null) {
            onUpdatePhoto(bitmapToDataUri(bmp))
        }
    }
    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream)
                }?.let { bmp ->
                    onUpdatePhoto(bitmapToDataUri(bmp))
                }
            }
        }
    }
    var activeTab by remember { mutableIntStateOf(0) } // 0 = Personal Info, 1 = Security
    var firstName by remember(profileDetails) { mutableStateOf(profileDetails?.firstName ?: "") }
    var lastName by remember(profileDetails) { mutableStateOf(profileDetails?.lastName ?: "") }
    var phoneNumber by remember(profileDetails) { mutableStateOf(profileDetails?.phoneNumber ?: "") }
    var emiratesId by remember(profileDetails) { mutableStateOf(profileDetails?.emiratesId ?: "") }
    var dateOfBirth by remember(profileDetails) { mutableStateOf(profileDetails?.dateOfBirth ?: "") }
    var gender by remember(profileDetails) { mutableStateOf(profileDetails?.gender ?: "") }

    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var pwError by remember { mutableStateOf<String?>(null) }

    val genders = listOf("Male", "Female", "Other", "Prefer not to say")
    val fullName = "$firstName $lastName".trim().ifBlank { profileDetails?.displayName ?: user.displayName }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier.fillMaxSize(),
            color = ProfileSurface
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // CREST Forest Emerald Hero Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(listOf(Color(0xFF173824), CrestForest, CrestGreen)))
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "My Profile",
                                fontSize = 17.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                            Text(
                                text = "Account, credentials & digital signature",
                                fontSize = 11.sp,
                                color = Color(0xFFD1FAE5)
                            )
                        }
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.14f))
                        ) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White, modifier = Modifier.size(18.dp))
                        }
                    }
                }

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Hero Card
                    Card(
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = ProfileForest)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                UserAvatar(
                                    photoUrl = profileDetails?.photoURL ?: user.photoURL,
                                    displayName = fullName,
                                    serverBaseUrl = serverBaseUrl,
                                    size = 62.dp,
                                    borderColor = Color.White,
                                    borderWidth = 2.dp
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Color.White.copy(alpha = 0.22f))
                                            .clickable(enabled = !isBusy) { cameraLauncher.launch(null) }
                                            .padding(horizontal = 6.dp, vertical = 3.dp)
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                            Icon(Icons.Default.CameraAlt, contentDescription = "Camera", tint = Color.White, modifier = Modifier.size(12.dp))
                                            Text("Cam", fontSize = 10.sp, color = Color.White, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Color.White.copy(alpha = 0.22f))
                                            .clickable(enabled = !isBusy) { galleryLauncher.launch("image/*") }
                                            .padding(horizontal = 6.dp, vertical = 3.dp)
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                            Icon(Icons.Default.Image, contentDescription = "Gallery", tint = Color.White, modifier = Modifier.size(12.dp))
                                            Text("Pic", fontSize = 10.sp, color = Color.White, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = fullName,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color.White
                                )
                                Text(
                                    text = user.email,
                                    fontSize = 12.sp,
                                    color = Color(0xFFD1FAE5)
                                )
                                Spacer(Modifier.height(6.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color.White.copy(alpha = 0.2f))
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            text = user.role.uppercase(),
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color.White
                                        )
                                    }
                                    if (!profileDetails?.dutyStatus.isNullOrBlank()) {
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(ProfileGreen.copy(alpha = 0.55f))
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = profileDetails!!.dutyStatus.uppercase(),
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color.White
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Points & Staff ID Strip
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (points.isEnabled) {
                            KpiMiniCard("Month Pts", points.monthlyPoints.toString(), Modifier.weight(1f))
                            KpiMiniCard("Overall Pts", points.overallPoints.toString(), Modifier.weight(1f))
                        }
                        KpiMiniCard(
                            "Staff ID",
                            profileDetails?.staffId?.ifBlank { "—" } ?: "—",
                            Modifier.weight(1f)
                        )
                    }

                    // Sub-tabs
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = activeTab == 0,
                            onClick = { activeTab = 0 },
                            modifier = Modifier.weight(1f),
                            leadingIcon = { Icon(Icons.Default.Person, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Personal Info", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                        )
                        FilterChip(
                            selected = activeTab == 1,
                            onClick = { activeTab = 1 },
                            modifier = Modifier.weight(1f),
                            leadingIcon = { Icon(Icons.Default.Key, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Change Password", fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                        )
                    }

                    if (activeTab == 0) {
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White)
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = firstName,
                                        onValueChange = { firstName = it },
                                        label = { Text("First Name", fontSize = 12.sp) },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedTextField(
                                        value = lastName,
                                        onValueChange = { lastName = it },
                                        label = { Text("Last Name", fontSize = 12.sp) },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                OutlinedTextField(
                                    value = phoneNumber,
                                    onValueChange = { phoneNumber = it },
                                    label = { Text("Phone Number", fontSize = 12.sp) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = emiratesId,
                                    onValueChange = { emiratesId = it },
                                    label = { Text("Emirates ID", fontSize = 12.sp) },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                DatePickerField(
                                    label = "Date of Birth",
                                    value = dateOfBirth,
                                    onValueChange = { dateOfBirth = it },
                                    placeholder = "Select date of birth",
                                    allowClear = true,
                                    modifier = Modifier.fillMaxWidth()
                                )

                                Text("Gender", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.Gray)
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    genders.forEach { g ->
                                        FilterChip(
                                            selected = gender == g,
                                            onClick = { gender = g },
                                            label = { Text(g, fontSize = 11.sp) }
                                        )
                                    }
                                }

                                if (!profileDetails?.jobTitle.isNullOrBlank() || !profileDetails?.joinDate.isNullOrBlank()) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(ProfileMintBg)
                                            .padding(10.dp)
                                    ) {
                                        Text(
                                            text = "Job Title: ${profileDetails?.jobTitle?.ifBlank { "—" }} • Joined: ${profileDetails?.joinDate?.ifBlank { "—" }}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = ProfileForest
                                        )
                                    }
                                }

                                Button(
                                    onClick = {
                                        onSaveProfile(
                                            firstName.trim(),
                                            lastName.trim(),
                                            phoneNumber.trim(),
                                            emiratesId.trim(),
                                            dateOfBirth.trim(),
                                            gender
                                        )
                                    },
                                    enabled = !isBusy,
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = ProfileForest),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text(
                                        text = if (isBusy) "Saving..." else "Save Profile Info",
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    } else {
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White)
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedTextField(
                                    value = currentPassword,
                                    onValueChange = { currentPassword = it; pwError = null },
                                    label = { Text("Current Password", fontSize = 12.sp) },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = newPassword,
                                    onValueChange = { newPassword = it; pwError = null },
                                    label = { Text("New Password (min 6 chars)", fontSize = 12.sp) },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = confirmPassword,
                                    onValueChange = { confirmPassword = it; pwError = null },
                                    label = { Text("Confirm New Password", fontSize = 12.sp) },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                if (pwError != null) {
                                    Text(pwError!!, color = Color(0xFFDC2626), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                                Button(
                                    onClick = {
                                        if (newPassword.length < 6) {
                                            pwError = "New password must be at least 6 characters."
                                        } else if (newPassword != confirmPassword) {
                                            pwError = "New password and confirmation do not match."
                                        } else {
                                            onChangePassword(currentPassword, newPassword) {
                                                currentPassword = ""
                                                newPassword = ""
                                                confirmPassword = ""
                                            }
                                        }
                                    },
                                    enabled = !isBusy && currentPassword.isNotBlank() && newPassword.isNotBlank(),
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = ProfileForest),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text(
                                        text = if (isBusy) "Updating..." else "Update Password",
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }

                    // Logout button
                    Button(
                        onClick = {
                            onDismiss()
                            onLogout()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFFFEE2E2),
                            contentColor = Color(0xFFDC2626)
                        ),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Sign Out", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
