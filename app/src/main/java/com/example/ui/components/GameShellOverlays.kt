package com.example.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Science
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.GameLifecycleState
import com.example.core.RunSummarySnapshot
import com.example.data.AssetBitmapCache
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TacticalBg
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomElevated
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun GameShellOverlays(
    lifecycleState: GameLifecycleState,
    summarySnapshot: RunSummarySnapshot?,
    activeMapTitle: String,
    activeScenarioTitle: String,
    onStartPlaying: () -> Unit,
    onResume: () -> Unit,
    onRestartScenario: () -> Unit,
    onReturnToTitle: () -> Unit,
    onOpenTechLab: () -> Unit,
    onOpenShowcase: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (lifecycleState == GameLifecycleState.PLAYING) return

    val context = LocalContext.current
    var heroBg by remember { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(Unit) {
        heroBg = AssetBitmapCache.load(context, "images/map_world_war_room.jpg")
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(TacticalBg.copy(alpha = if (lifecycleState == GameLifecycleState.TITLE_MENU) 0.90f else 0.72f))
    ) {
        if (lifecycleState == GameLifecycleState.TITLE_MENU && heroBg != null) {
            Image(
                bitmap = heroBg!!,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .alpha(0.32f)
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            listOf(TacticalBg.copy(alpha = 0.85f), TacticalBg.copy(alpha = 0.55f), TacticalBg.copy(alpha = 0.95f))
                        )
                    )
            )
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            when (lifecycleState) {
                GameLifecycleState.TITLE_MENU -> TitleMenuCard(
                    activeMapTitle = activeMapTitle,
                    activeScenarioTitle = activeScenarioTitle,
                    onStart = onStartPlaying,
                    onOpenTechLab = onOpenTechLab,
                    onOpenShowcase = onOpenShowcase
                )
                GameLifecycleState.PAUSED -> PausedCard(
                    activeScenarioTitle = activeScenarioTitle,
                    onResume = onResume,
                    onRestart = onRestartScenario,
                    onReturnToTitle = onReturnToTitle,
                    onOpenTechLab = onOpenTechLab
                )
                GameLifecycleState.ROUND_SUMMARY, GameLifecycleState.GAME_OVER -> SummaryCard(
                    isDefeat = lifecycleState == GameLifecycleState.GAME_OVER,
                    snapshot = summarySnapshot,
                    onReplay = onRestartScenario,
                    onResume = onResume,
                    onReturnToTitle = onReturnToTitle
                )
                GameLifecycleState.PLAYING -> Unit
            }
        }
    }
}

@Composable
private fun TitleMenuCard(
    activeMapTitle: String,
    activeScenarioTitle: String,
    onStart: () -> Unit,
    onOpenTechLab: () -> Unit,
    onOpenShowcase: () -> Unit
) {
    Surface(
        modifier = Modifier
            .widthIn(max = 560.dp)
            .fillMaxWidth()
            .border(1.5.dp, WarRoomBorder, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        color = WarRoomSurface.copy(alpha = 0.94f)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 28.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = CyanAccent.copy(alpha = 0.14f),
                modifier = Modifier.border(1.dp, CyanAccent.copy(alpha = 0.4f), RoundedCornerShape(999.dp))
            ) {
                Text(
                    text = "WAR-ROOM SCENARIO STUDIO · 60 TPS",
                    color = CyanAccent,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
                )
            }

            Text(
                text = "استوديو السيناريوهات التكتيكية",
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center
            )

            Text(
                text = "محاكاة حتمية 60 TPS · ملاحة A* ثنائية الاتجاه · محرر YAML DSL v0.2 · 10 وحدات تكتيكية أصيلة",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
                textAlign = TextAlign.Center
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(WarRoomElevated, RoundedCornerShape(10.dp))
                    .border(1.dp, WarRoomBorder.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("الخريطة النشطة", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text(activeMapTitle, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = CyanAccent, maxLines = 1)
                }
                Spacer(modifier = Modifier.size(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("السيناريو", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Text(activeScenarioTitle, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, color = AmberAccent, maxLines = 1)
                }
            }

            Button(
                onClick = onStart,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
                    .testTag("start_studio_button"),
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = OnAccentDark),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(Icons.Default.PlayArrow, contentDescription = null)
                Spacer(Modifier.size(8.dp))
                Text("دخول غرفة العمليات", fontSize = 15.sp, fontWeight = FontWeight.Bold)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onOpenShowcase,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("title_showcase_button"),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(Icons.Default.ViewInAr, contentDescription = null, modifier = Modifier.size(18.dp), tint = AmberAccent)
                    Spacer(Modifier.size(6.dp))
                    Text("معرض الوحدات", maxLines = 1)
                }
                OutlinedButton(
                    onClick = onOpenTechLab,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("title_tech_lab_button"),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(Icons.Default.Science, contentDescription = null, modifier = Modifier.size(18.dp), tint = MintAccent)
                    Spacer(Modifier.size(6.dp))
                    Text("مختبر التقنية", maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun PausedCard(
    activeScenarioTitle: String,
    onResume: () -> Unit,
    onRestart: () -> Unit,
    onReturnToTitle: () -> Unit,
    onOpenTechLab: () -> Unit
) {
    Surface(
        modifier = Modifier
            .widthIn(max = 420.dp)
            .fillMaxWidth()
            .border(1.5.dp, AmberAccent.copy(alpha = 0.55f), RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        color = WarRoomSurface.copy(alpha = 0.96f)
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Default.Pause, contentDescription = null, tint = AmberAccent, modifier = Modifier.size(36.dp))
            Text("إيقاف مؤقت", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(activeScenarioTitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary, textAlign = TextAlign.Center)

            Button(
                onClick = onResume,
                modifier = Modifier.fillMaxWidth().height(48.dp).testTag("resume_button"),
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = OnAccentDark)
            ) {
                Icon(Icons.Default.PlayArrow, contentDescription = null)
                Spacer(Modifier.size(8.dp))
                Text("متابعة التشغيل", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = onRestart,
                modifier = Modifier.fillMaxWidth().height(48.dp).testTag("pause_restart_button")
            ) {
                Icon(Icons.Default.Replay, contentDescription = null)
                Spacer(Modifier.size(8.dp))
                Text("إعادة السيناريو من البداية")
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = onOpenTechLab,
                    modifier = Modifier.weight(1f).height(48.dp)
                ) {
                    Text("مختبر التقنية", maxLines = 1)
                }
                OutlinedButton(
                    onClick = onReturnToTitle,
                    modifier = Modifier.weight(1f).height(48.dp).testTag("return_title_button")
                ) {
                    Icon(Icons.Default.Home, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.size(4.dp))
                    Text("الرئيسية", maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun SummaryCard(
    isDefeat: Boolean,
    snapshot: RunSummarySnapshot?,
    onReplay: () -> Unit,
    onResume: () -> Unit,
    onReturnToTitle: () -> Unit
) {
    val accent = if (isDefeat) RedAlert else MintAccent
    Surface(
        modifier = Modifier
            .widthIn(max = 460.dp)
            .fillMaxWidth()
            .border(1.5.dp, accent.copy(alpha = 0.6f), RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        color = WarRoomSurface.copy(alpha = 0.96f)
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Default.Flag, contentDescription = null, tint = accent, modifier = Modifier.size(34.dp))
            Text(
                text = if (isDefeat) "انتهت العملية" else "ملخص الجولة التكتيكية",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = accent
            )
            snapshot?.let { snap ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    SummaryStatCell("الزمن", String.format(java.util.Locale.US, "%.1fs", snap.simTimeSec), Modifier.weight(1f))
                    SummaryStatCell("النبضة", "${snap.tick}", Modifier.weight(1f))
                    SummaryStatCell("الوحدات", "${snap.entityCount}", Modifier.weight(1f))
                }
                SummaryStatCell("البصمة FNV-1a", snap.checksumHex, Modifier.fillMaxWidth())
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onReplay,
                    modifier = Modifier.weight(1f).height(48.dp).testTag("summary_replay_button"),
                    colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = OnAccentDark)
                ) {
                    Icon(Icons.Default.Replay, contentDescription = null)
                    Spacer(Modifier.size(6.dp))
                    Text("إعادة", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = onReturnToTitle,
                    modifier = Modifier.weight(1f).height(48.dp)
                ) {
                    Text("القائمة")
                }
            }
        }
    }
}

@Composable
private fun SummaryStatCell(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.border(1.dp, WarRoomBorder.copy(alpha = 0.5f), RoundedCornerShape(8.dp)),
        shape = RoundedCornerShape(8.dp),
        color = WarRoomPanel
    ) {
        Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Text(value, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = Color.White)
        }
    }
}
