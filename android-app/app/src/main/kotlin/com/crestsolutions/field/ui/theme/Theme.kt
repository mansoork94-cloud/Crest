package com.crestsolutions.field.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

private val DarkColorScheme = darkColorScheme(
    primary = primaryDark,
    onPrimary = Color(0xFF0A2415),
    primaryContainer = primaryContainerDark,
    onPrimaryContainer = Color(0xFFD6F5E3),
    secondary = secondaryDark,
    tertiary = tertiaryDark,
    background = Color(0xFF0F1412),
    surface = Color(0xFF161D1A),
)

private val LightColorScheme = lightColorScheme(
    primary = primaryLight,
    onPrimary = Color.White,
    primaryContainer = primaryContainerLight,
    onPrimaryContainer = CrestForest,
    secondary = secondaryLight,
    onSecondary = Color.White,
    tertiary = tertiaryLight,
    background = CrestSurface,
    surface = Color.White,
    surfaceVariant = CrestMintBg,
    onSurfaceVariant = CrestForest,
)

@Composable
fun CRESTFieldTheme(
    darkTheme: Boolean = false,
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit
) {
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> DarkColorScheme
        else -> LightColorScheme
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
