package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val TacticalDarkColorScheme = darkColorScheme(
    primary = CyanAccent,
    onPrimary = OnAccentDark,
    primaryContainer = CyanDeep,
    onPrimaryContainer = CyanTextSoft,
    secondary = MintAccent,
    onSecondary = OnAccentDark,
    secondaryContainer = WarRoomPanel,
    onSecondaryContainer = TextPrimary,
    tertiary = AmberAccent,
    onTertiary = OnAccentDark,
    background = TacticalBg,
    onBackground = TextPrimary,
    surface = WarRoomSurface,
    onSurface = TextPrimary,
    surfaceVariant = WarRoomElevated,
    onSurfaceVariant = TextSecondary,
    outline = WarRoomBorder,
    outlineVariant = WarRoomBorderSubtle,
    error = RedAlert,
    onError = TextPrimary
)

private val TacticalShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp)
)

@Composable
fun ScenarioStudioTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TacticalDarkColorScheme,
        typography = ScenarioTypography,
        shapes = TacticalShapes,
        content = content
    )
}
