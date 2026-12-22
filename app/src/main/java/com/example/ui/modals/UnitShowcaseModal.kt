package com.example.ui.modals

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.Faction
import com.example.data.StudioContent
import com.example.ui.canvas.UnitRenderStyle
import com.example.ui.canvas.drawMilitaryUnit
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface
import kotlin.math.cos
import kotlin.math.sin

private data class FinishPreset(val id: String, val label: String, val tint: Color?)
private data class LightingMood(val id: String, val label: String, val bgTop: Color, val bgBot: Color, val glow: Color)

private val FINISH_PRESETS = listOf(
    FinishPreset("standard", "أصلي", null),
    FinishPreset("desert", "صحراوي", Color(0xFFD6B98C)),
    FinishPreset("steel", "فولاذ داكن", Color(0xFF475569)),
    FinishPreset("olive", "زيتوني", Color(0xFF6B7C59)),
    FinishPreset("arctic", "قطبي", Color(0xFFCBD5E1))
)

private val LIGHTING_MOODS = listOf(
    LightingMood("warroom", "غرفة عمليات", Color(0xFF0A141A), Color(0xFF060B0F), Color(0xFF38BDF8)),
    LightingMood("golden", "غروب ذهبي", Color(0xFF2B1A0D), Color(0xFF0F0906), Color(0xFFF59E0B)),
    LightingMood("night", "رؤية ليلية", Color(0xFF041A12), Color(0xFF020B08), Color(0xFF10B981))
)

@Composable
fun UnitShowcaseModal(
    initialActorId: String,
    onDismiss: () -> Unit
) {
    val allActors = remember { StudioContent.actors.values.toList() }
    var actorId by remember(initialActorId) { mutableStateOf(initialActorId) }
    var faction by remember { mutableStateOf(Faction.BLUE) }
    var finish by remember { mutableStateOf(FINISH_PRESETS.first()) }
    var mood by remember { mutableStateOf(LIGHTING_MOODS.first()) }
    var exploded by remember { mutableFloatStateOf(0f) }
    var yawDeg by remember { mutableFloatStateOf(-25f) }
    var tiltScaleY by remember { mutableFloatStateOf(0.86f) }
    var autoRotate by remember { mutableStateOf(true) }
    var animPlaying by remember { mutableStateOf(true) }
    var animPhase by remember { mutableFloatStateOf(0f) }

    val activeActor = StudioContent.actors[actorId] ?: allActors.first()

    LaunchedEffect(autoRotate, animPlaying) {
        var last = 0L
        while (autoRotate || animPlaying) {
            withFrameNanos { nanos ->
                if (last == 0L) last = nanos
                val dt = ((nanos - last) / 1_000_000_000f).coerceIn(0f, 0.05f)
                last = nanos
                if (autoRotate) yawDeg = (yawDeg + dt * 28f) % 360f
                if (animPlaying) animPhase += dt
            }
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 780.dp)
                .fillMaxWidth(0.95f)
                .border(1.5.dp, WarRoomBorder, RoundedCornerShape(16.dp))
                .testTag("unit_showcase_modal"),
            shape = RoundedCornerShape(16.dp),
            color = WarRoomSurface
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("معرض الوحدات التفاعلي · ${activeActor.label}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("اسحب للتدوير · عرض تفكيكي متعدد الزوايا (Canvas 2.5D)", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                    }
                    Row {
                        IconButton(onClick = { animPlaying = !animPlaying }) {
                            Icon(if (animPlaying) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = "تشغيل الحركة", tint = CyanAccent)
                        }
                        IconButton(onClick = { autoRotate = !autoRotate }) {
                            Icon(Icons.Default.RotateRight, contentDescription = "تدوير تلقائي", tint = if (autoRotate) AmberAccent else TextSecondary)
                        }
                        IconButton(onClick = onDismiss, modifier = Modifier.testTag("close_showcase_modal")) {
                            Icon(Icons.Default.Close, contentDescription = "إغلاق")
                        }
                    }
                }

                // Interactive Canvas Stage
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(220.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .border(1.dp, mood.glow.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                        .pointerInput(Unit) {
                            detectDragGestures { _, drag ->
                                autoRotate = false
                                yawDeg = (yawDeg + drag.x * 0.45f) % 360f
                                tiltScaleY = (tiltScaleY + drag.y * 0.002f).coerceIn(0.55f, 1.0f)
                            }
                        }
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        drawRect(Brush.verticalGradient(listOf(mood.bgTop, mood.bgBot)))
                        val cx = size.width / 2f
                        val cy = size.height / 2f
                        // Turntable rings
                        drawCircle(
                            brush = Brush.radialGradient(listOf(mood.glow.copy(alpha = 0.28f), Color.Transparent), Offset(cx, cy + 28f), 170f),
                            radius = 170f,
                            center = Offset(cx, cy + 28f)
                        )
                        scale(1f, tiltScaleY, pivot = Offset(cx, cy + 20f)) {
                            drawCircle(mood.glow.copy(alpha = 0.25f), radius = 128f, center = Offset(cx, cy + 20f), style = androidx.compose.ui.graphics.drawscope.Stroke(2f))
                            drawCircle(mood.glow.copy(alpha = 0.14f), radius = 92f, center = Offset(cx, cy + 20f), style = androidx.compose.ui.graphics.drawscope.Stroke(1.5f))
                        }

                        val bob = if (animPlaying) sin(animPhase * 2.4f) * 6f else 0f
                        val recoilPulse = if (animPlaying) ((sin(animPhase * 5f) + 1f) * 0.5f).let { if (it > 0.78f) (it - 0.78f) * 4f else 0f } else 0f
                        val sz = size.minDimension * 0.85f

                        translate(cx, cy + bob) {
                            scale(1f, tiltScaleY, pivot = Offset.Zero) {
                                rotate(yawDeg, pivot = Offset.Zero) {
                                    drawMilitaryUnit(
                                        actorId = activeActor.id,
                                        faction = faction,
                                        sizePx = sz,
                                        style = UnitRenderStyle(
                                            bodyTint = finish.tint,
                                            exploded = exploded,
                                            recoil = recoilPulse,
                                            animPhase = animPhase,
                                            isShowcase = true
                                        )
                                    )
                                }
                            }
                        }
                    }
                    Surface(
                        color = Color(0x990C1214),
                        shape = RoundedCornerShape(8.dp),
                        modifier = Modifier.align(Alignment.BottomStart).padding(10.dp)
                    ) {
                        Text(
                            text = "${activeActor.identity.codeName} · زاوية ${yawDeg.toInt()}° · تفكيك ${(exploded * 100).toInt()}%",
                            style = MaterialTheme.typography.labelSmall,
                            color = MintAccent,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }

                // Unit switcher chips
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    allActors.forEach { a ->
                        FilterChip(
                            selected = a.id == actorId,
                            onClick = { actorId = a.id },
                            label = { Text(a.identity.codeName, fontSize = 11.sp) }
                        )
                    }
                }

                // Controls grid
                Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("الفصيل:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            Faction.entries.forEach { f ->
                                FilterChip(
                                    selected = faction == f,
                                    onClick = { faction = f },
                                    label = { Text(f.labelAr, fontSize = 11.sp) }
                                )
                            }
                            Spacer(Modifier.size(8.dp))
                            Text("الإضاءة:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            LIGHTING_MOODS.forEach { m ->
                                FilterChip(
                                    selected = mood.id == m.id,
                                    onClick = { mood = m },
                                    label = { Text(m.label, fontSize = 11.sp) }
                                )
                            }
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("الخامة:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            FINISH_PRESETS.forEach { fp ->
                                FilterChip(
                                    selected = finish.id == fp.id,
                                    onClick = { finish = fp },
                                    label = { Text(fp.label, fontSize = 11.sp) }
                                )
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("العرض التفكيكي", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            Slider(
                                value = exploded,
                                onValueChange = { exploded = it },
                                valueRange = 0f..1f,
                                modifier = Modifier.weight(1f),
                                colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = CyanAccent)
                            )
                        }
                    }
                }
            }
        }
    }
}
