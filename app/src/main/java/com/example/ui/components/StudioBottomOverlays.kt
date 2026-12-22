package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.ArmedAbilityState
import com.example.core.StrikeLockPhase
import com.example.core.StudioHudState
import com.example.engine.StudioEngine
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun StudioBottomOverlays(
    hud: StudioHudState,
    isPlaying: Boolean,
    cinematicEnabled: Boolean,
    cinematicPresetName: String,
    placingActorLabel: String?,
    armedAbility: ArmedAbilityState?,
    lockPhase: StrikeLockPhase,
    lockProgress: Float,
    timelineVisible: Boolean,
    onCancelPlacementOrArm: () -> Unit,
    onTogglePlay: () -> Unit,
    onSeekTick: (Int) -> Unit,
    onToggleTimeline: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        // Active placement or armed ability banner
        val bannerText = when {
            armedAbility != null -> if (lockPhase == StrikeLockPhase.LOCKED) {
                "تم القفل على الهدف (+25% مدى) · حرر للإطلاق"
            } else if (lockPhase == StrikeLockPhase.LOCKING) {
                "جاري تثبيت القفل ${(lockProgress * 100).toInt()}%..."
            } else {
                "مسلّح: ${armedAbility.label} · انقر للإطلاق أو اضغط مطولاً للقفل"
            }
            placingActorLabel != null -> "وضع النشر: $placingActorLabel · انقر على الخريطة للإسقاط"
            else -> null
        }

        AnimatedVisibility(visible = bannerText != null) {
            bannerText?.let { text ->
                val accent = if (armedAbility != null) RedAlert else CyanAccent
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = WarRoomSurface.copy(alpha = 0.94f),
                    modifier = Modifier.border(1.2.dp, accent, RoundedCornerShape(999.dp))
                ) {
                    Row(
                        modifier = Modifier.padding(start = 14.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text, color = accent, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        IconButton(onClick = onCancelPlacementOrArm, modifier = Modifier.testTag("cancel_action_button")) {
                            Icon(Icons.Default.Close, contentDescription = "إلغاء", tint = accent, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }

        // Caption bar
        AnimatedVisibility(visible = hud.caption.isNotBlank()) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = Color(0xD6080E14),
                modifier = Modifier
                    .widthIn(max = 680.dp)
                    .border(1.dp, WarRoomBorder.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
            ) {
                Text(
                    text = hud.caption,
                    color = Color.White,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                )
            }
        }

        // Bottom status strip & timeline scrubber
        if (timelineVisible && !cinematicEnabled) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = WarRoomSurface.copy(alpha = 0.92f),
                modifier = Modifier
                    .widthIn(max = 640.dp)
                    .fillMaxWidth()
                    .border(1.dp, WarRoomBorder, RoundedCornerShape(12.dp))
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    IconButton(onClick = onTogglePlay, modifier = Modifier.testTag("timeline_play_button")) {
                        Icon(
                            if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                            contentDescription = if (isPlaying) "إيقاف" else "تشغيل",
                            tint = CyanAccent
                        )
                    }
                    Text(
                        text = String.format(java.util.Locale.US, "%.1fs", hud.simTimeSec),
                        style = MaterialTheme.typography.labelSmall,
                        color = CyanAccent,
                        fontWeight = FontWeight.Bold
                    )
                    Slider(
                        value = hud.tick.toFloat().coerceIn(0f, hud.maxTicks.toFloat().coerceAtLeast(1f)),
                        onValueChange = { onSeekTick(it.toInt()) },
                        valueRange = 0f..hud.maxTicks.toFloat().coerceAtLeast(1f),
                        modifier = Modifier.weight(1f).testTag("timeline_scrubber"),
                        colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = CyanAccent)
                    )
                    Text(
                        text = "${hud.entityCount} وحدة",
                        style = MaterialTheme.typography.labelSmall,
                        color = MintAccent,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = String.format(java.util.Locale.US, "%.0fs", hud.maxTicks.toFloat() / StudioEngine.TPS),
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary
                    )
                }
            }
        } else if (cinematicEnabled) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = WarRoomPanel.copy(alpha = 0.88f),
                modifier = Modifier.border(1.dp, AmberAccent.copy(alpha = 0.55f), RoundedCornerShape(999.dp))
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Default.Videocam, contentDescription = null, tint = AmberAccent, modifier = Modifier.size(16.dp))
                    Text(
                        text = "العرض السينمائي · $cinematicPresetName",
                        color = AmberAccent,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(
                        text = String.format(java.util.Locale.US, "%.1fs", hud.simTimeSec),
                        color = Color.White,
                        fontSize = 11.sp
                    )
                }
            }
        }
    }
}
