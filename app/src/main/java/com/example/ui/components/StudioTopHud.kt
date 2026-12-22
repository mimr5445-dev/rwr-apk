package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.CenterFocusStrong
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.BUILT_IN_CAMERA_PRESETS
import com.example.core.CAMERA_ANGLE_PRESETS
import com.example.core.MAX_TILT_DEG
import com.example.core.MapPack
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface
import kotlin.math.roundToInt

@Composable
fun StudioTopHud(
    activeMap: MapPack,
    allMaps: List<MapPack>,
    cameraZoom: Float,
    showAnchors: Boolean,
    cinematicEnabled: Boolean,
    cinematicPresetId: String,
    cameraBearingDeg: Float,
    cameraTiltDeg: Float,
    hudCollapsed: Boolean,
    toastMessage: String?,
    onToggleHudCollapsed: () -> Unit,
    onSelectMap: (String) -> Unit,
    onToggleCinematic: () -> Unit,
    onSelectCinematicPreset: (String) -> Unit,
    onBearingTiltChange: (Float, Float) -> Unit,
    onOpenShowcase: () -> Unit,
    onOpenTechLab: () -> Unit,
    onOpenAssetLab: () -> Unit,
    onPauseGame: () -> Unit,
    onZoomIn: () -> Unit,
    onZoomOut: () -> Unit,
    onFitMap: () -> Unit,
    onToggleAnchors: () -> Unit,
    modifier: Modifier = Modifier
) {
    var mapMenuExpanded by remember { mutableStateOf(false) }
    var presetMenuExpanded by remember { mutableStateOf(false) }
    var showAnglesBar by remember { mutableStateOf(false) }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (hudCollapsed) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = WarRoomSurface.copy(alpha = 0.90f),
                modifier = Modifier
                    .border(1.dp, WarRoomBorder, RoundedCornerShape(999.dp))
                    .clickable { onToggleHudCollapsed() }
                    .testTag("hud_expand_pill")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Default.ExpandMore, contentDescription = "توسيع الشريط", tint = CyanAccent, modifier = Modifier.size(18.dp))
                    Text("شريط التحكم (${activeMap.title})", style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        } else {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = WarRoomSurface.copy(alpha = 0.92f),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, WarRoomBorder, RoundedCornerShape(12.dp))
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    // Collapse HUD
                    IconButton(onClick = onToggleHudCollapsed, modifier = Modifier.testTag("hud_collapse_button")) {
                        Icon(Icons.Default.ExpandLess, contentDescription = "طي الشريط", tint = TextSecondary)
                    }

                    // Map Selector
                    Box {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = WarRoomPanel,
                            modifier = Modifier
                                .border(1.dp, WarRoomBorder, RoundedCornerShape(8.dp))
                                .clickable { mapMenuExpanded = true }
                                .testTag("map_selector_button")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Default.Map, contentDescription = null, tint = CyanAccent, modifier = Modifier.size(16.dp))
                                Text(
                                    text = activeMap.title,
                                    style = MaterialTheme.typography.labelMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.widthIn(max = 170.dp)
                                )
                            }
                        }
                        DropdownMenu(expanded = mapMenuExpanded, onDismissRequest = { mapMenuExpanded = false }) {
                            allMaps.forEach { m ->
                                DropdownMenuItem(
                                    text = { Text(m.title, color = if (m.id == activeMap.id) CyanAccent else Color.White) },
                                    onClick = {
                                        mapMenuExpanded = false
                                        onSelectMap(m.id)
                                    }
                                )
                            }
                        }
                    }

                    // Cinematic toggle
                    FilterChip(
                        selected = cinematicEnabled,
                        onClick = onToggleCinematic,
                        label = { Text("سينمائي", fontSize = 11.sp, maxLines = 1) },
                        leadingIcon = { Icon(Icons.Default.Videocam, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = AmberAccent,
                            selectedLabelColor = OnAccentDark,
                            selectedLeadingIconColor = OnAccentDark
                        ),
                        modifier = Modifier.testTag("cinematic_toggle_chip")
                    )

                    // Mood preset menu
                    Box {
                        val activePreset = BUILT_IN_CAMERA_PRESETS.firstOrNull { it.id == cinematicPresetId }
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = WarRoomPanel,
                            modifier = Modifier
                                .border(1.dp, WarRoomBorder, RoundedCornerShape(8.dp))
                                .clickable { presetMenuExpanded = true }
                                .testTag("cinematic_preset_button")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Default.CameraAlt, contentDescription = null, tint = AmberAccent, modifier = Modifier.size(16.dp))
                                Text(activePreset?.name ?: "قياسي", style = MaterialTheme.typography.labelSmall, maxLines = 1, modifier = Modifier.widthIn(max = 100.dp), overflow = TextOverflow.Ellipsis)
                            }
                        }
                        DropdownMenu(expanded = presetMenuExpanded, onDismissRequest = { presetMenuExpanded = false }) {
                            BUILT_IN_CAMERA_PRESETS.forEach { p ->
                                DropdownMenuItem(
                                    text = { Text(p.name, color = if (p.id == cinematicPresetId) AmberAccent else Color.White) },
                                    onClick = {
                                        presetMenuExpanded = false
                                        onSelectCinematicPreset(p.id)
                                    }
                                )
                            }
                        }
                    }

                    // 2.5D Angle toggle
                    IconButton(onClick = { showAnglesBar = !showAnglesBar }, modifier = Modifier.testTag("camera_angle_toggle")) {
                        Icon(Icons.Default.Tune, contentDescription = "زوايا الكاميرا 2.5D", tint = if (showAnglesBar || cameraTiltDeg > 1f) CyanAccent else TextSecondary)
                    }

                    // Showcase Modal
                    IconButton(onClick = onOpenShowcase, modifier = Modifier.testTag("open_showcase_button")) {
                        Icon(Icons.Default.ViewInAr, contentDescription = "معرض الوحدات", tint = AmberAccent)
                    }

                    // Tech Lab Modal
                    IconButton(onClick = onOpenTechLab, modifier = Modifier.testTag("open_tech_lab_button")) {
                        Icon(Icons.Default.Science, contentDescription = "مختبر التقنية", tint = MintAccent)
                    }

                    // Asset Lab (real rigged 3D assets, bones, physics, sounds, globe borders)
                    IconButton(onClick = onOpenAssetLab, modifier = Modifier.testTag("open_asset_lab_button")) {
                        Icon(Icons.Default.FolderOpen, contentDescription = "مختبر الأصول الحقيقية", tint = AmberAccent)
                    }

                    // Anchors toggle
                    IconButton(onClick = onToggleAnchors, modifier = Modifier.testTag("toggle_anchors_button")) {
                        Icon(Icons.Default.Place, contentDescription = "إظهار المراسي", tint = if (showAnchors) AmberAccent else TextSecondary)
                    }

                    // Zoom controls
                    IconButton(onClick = onZoomOut, modifier = Modifier.testTag("zoom_out_button")) {
                        Icon(Icons.Default.Remove, contentDescription = "تصغير", tint = Color.White)
                    }
                    Text(
                        text = "${(cameraZoom * 100).roundToInt()}%",
                        style = MaterialTheme.typography.labelSmall,
                        color = CyanAccent,
                        fontWeight = FontWeight.Bold
                    )
                    IconButton(onClick = onZoomIn, modifier = Modifier.testTag("zoom_in_button")) {
                        Icon(Icons.Default.Add, contentDescription = "تكبير", tint = Color.White)
                    }
                    IconButton(onClick = onFitMap, modifier = Modifier.testTag("fit_map_button")) {
                        Icon(Icons.Default.CenterFocusStrong, contentDescription = "ملاءمة الخريطة", tint = CyanAccent)
                    }

                    // Pause menu
                    IconButton(onClick = onPauseGame, modifier = Modifier.testTag("pause_menu_button")) {
                        Icon(Icons.Default.Pause, contentDescription = "إيقاف مؤقت", tint = AmberAccent)
                    }
                }
            }
        }

        // 2.5D Angle presets & sliders
        AnimatedVisibility(visible = showAnglesBar && !hudCollapsed) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = WarRoomSurface.copy(alpha = 0.94f),
                modifier = Modifier
                    .widthIn(max = 680.dp)
                    .fillMaxWidth()
                    .border(1.dp, WarRoomBorder, RoundedCornerShape(10.dp))
            ) {
                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        CAMERA_ANGLE_PRESETS.forEach { preset ->
                            FilterChip(
                                selected = kotlin.math.abs(cameraBearingDeg - preset.bearingDeg) < 2f && kotlin.math.abs(cameraTiltDeg - preset.tiltDeg) < 2f,
                                onClick = { onBearingTiltChange(preset.bearingDeg, preset.tiltDeg) },
                                label = { Text(preset.label, fontSize = 11.sp) }
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("الدوران: ${cameraBearingDeg.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            Slider(
                                value = cameraBearingDeg,
                                onValueChange = { onBearingTiltChange(it, cameraTiltDeg) },
                                valueRange = -180f..180f,
                                colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text("الميلان 2.5D: ${cameraTiltDeg.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            Slider(
                                value = cameraTiltDeg,
                                onValueChange = { onBearingTiltChange(cameraBearingDeg, it) },
                                valueRange = 0f..MAX_TILT_DEG,
                                colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                            )
                        }
                    }
                }
            }
        }

        // Toast bar
        AnimatedVisibility(visible = !toastMessage.isNullOrBlank()) {
            toastMessage?.let { msg ->
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = WarRoomPanel.copy(alpha = 0.96f),
                    modifier = Modifier
                        .border(1.dp, CyanAccent.copy(alpha = 0.65f), RoundedCornerShape(999.dp))
                        .testTag("studio_toast")
                ) {
                    Text(
                        text = msg,
                        color = Color.White,
                        style = MaterialTheme.typography.labelMedium,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 7.dp)
                    )
                }
            }
        }
    }
}
