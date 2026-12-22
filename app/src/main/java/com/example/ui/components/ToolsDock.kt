package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.FiberManualRecord
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.VolumeOff
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.SavedScenarioRecord
import com.example.core.ValidationIssue
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun ToolsDock(
    isOpen: Boolean,
    isPlaying: Boolean,
    simSpeed: Float,
    muted: Boolean,
    unitScale: Float,
    isRecording: Boolean,
    recordedStepCount: Int,
    savedScenarios: List<SavedScenarioRecord>,
    yamlText: String,
    syntaxError: String?,
    validationIssues: List<ValidationIssue>,
    onToggleOpen: () -> Unit,
    onTogglePlay: () -> Unit,
    onRestartScenario: () -> Unit,
    onClearBoard: () -> Unit,
    onToggleMute: () -> Unit,
    onSpeedChange: (Float) -> Unit,
    onUnitScaleChange: (Float) -> Unit,
    onStartRecording: () -> Unit,
    onStopRecording: () -> Unit,
    onRecordCamera: () -> Unit,
    onRecordPulse: () -> Unit,
    onRecordCaption: (String) -> Unit,
    onLoadScenario: (SavedScenarioRecord) -> Unit,
    onDeleteScenario: (String) -> Unit,
    onYamlChange: (String) -> Unit,
    onRunYaml: () -> Unit,
    onSaveYaml: () -> Unit,
    onOpenSpecModal: () -> Unit,
    modifier: Modifier = Modifier
) {
    var showYamlEditor by remember { mutableStateOf(false) }
    var captionDraft by remember { mutableStateOf("") }
    var pendingDeleteId by remember { mutableStateOf<String?>(null) }

    if (!isOpen) {
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = WarRoomSurface.copy(alpha = 0.92f),
            modifier = modifier
                .border(1.dp, WarRoomBorder, RoundedCornerShape(12.dp))
                .clickable { onToggleOpen() }
                .testTag("open_tools_dock_button")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Default.Build, contentDescription = "فتح الأدوات", tint = AmberAccent, modifier = Modifier.size(18.dp))
                Text("الأدوات", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    pendingDeleteId?.let { delId ->
        AlertDialog(
            onDismissRequest = { pendingDeleteId = null },
            title = { Text("حذف السيناريو؟") },
            text = { Text("سيتم حذف هذا السيناريو المحفوظ نهائياً.") },
            confirmButton = {
                TextButton(onClick = {
                    onDeleteScenario(delId)
                    pendingDeleteId = null
                }) { Text("حذف", color = RedAlert) }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteId = null }) { Text("إلغاء") }
            }
        )
    }

    Surface(
        modifier = modifier
            .width(300.dp)
            .fillMaxHeight()
            .border(1.dp, WarRoomBorder, RoundedCornerShape(14.dp))
            .testTag("tools_dock_panel"),
        shape = RoundedCornerShape(14.dp),
        color = WarRoomSurface.copy(alpha = 0.95f)
    ) {
        Column(
            modifier = Modifier
                .padding(10.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Default.Build, contentDescription = null, tint = AmberAccent, modifier = Modifier.size(18.dp))
                    Text("أدوات التحكم والمحرر", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                }
                IconButton(onClick = onToggleOpen, modifier = Modifier.testTag("close_tools_dock_button")) {
                    Icon(Icons.Default.Close, contentDescription = "إغلاق الأدوات", tint = TextSecondary)
                }
            }

            // Playback controls
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("التشغيل والصوت", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                        IconButton(onClick = onTogglePlay, modifier = Modifier.testTag("tools_play_button")) {
                            Icon(if (isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = "تشغيل/إيقاف", tint = CyanAccent)
                        }
                        IconButton(onClick = onRestartScenario, modifier = Modifier.testTag("tools_restart_button")) {
                            Icon(Icons.Default.Replay, contentDescription = "إعادة", tint = AmberAccent)
                        }
                        IconButton(onClick = onToggleMute, modifier = Modifier.testTag("tools_mute_button")) {
                            Icon(if (muted) Icons.Default.VolumeOff else Icons.Default.VolumeUp, contentDescription = "كتم الصوت", tint = if (muted) RedAlert else MintAccent)
                        }
                        IconButton(onClick = onClearBoard, modifier = Modifier.testTag("tools_clear_button")) {
                            Icon(Icons.Default.DeleteSweep, contentDescription = "مسح الخريطة", tint = RedAlert)
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(0.5f, 1f, 2f).forEach { sp ->
                            FilterChip(
                                selected = simSpeed == sp,
                                onClick = { onSpeedChange(sp) },
                                label = { Text("${sp}x", fontSize = 11.sp) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    Text("الحجم العام للوحدات: ${String.format(java.util.Locale.US, "%.1fx", unitScale)}", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = unitScale,
                        onValueChange = onUnitScaleChange,
                        valueRange = 0.5f..2.0f,
                        colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                    )
                }
            }

            // Live Action Recorder
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("مسجّل الأوامر الحي", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        if (isRecording) {
                            Text("● يسجّل ($recordedStepCount)", style = MaterialTheme.typography.labelSmall, color = RedAlert, fontWeight = FontWeight.Bold)
                        }
                    }
                    Button(
                        onClick = if (isRecording) onStopRecording else onStartRecording,
                        modifier = Modifier.fillMaxWidth().height(48.dp).testTag("record_toggle_button"),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isRecording) RedAlert else AmberAccent,
                            contentColor = if (isRecording) Color.White else OnAccentDark
                        )
                    ) {
                        Icon(if (isRecording) Icons.Default.Stop else Icons.Default.FiberManualRecord, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text(if (isRecording) "إيقاف وتوليد YAML" else "بدء تسجيل سيناريو", fontWeight = FontWeight.Bold)
                    }
                    if (isRecording) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedButton(onClick = onRecordCamera, modifier = Modifier.weight(1f).height(48.dp)) {
                                Text("لقطة", fontSize = 11.sp)
                            }
                            OutlinedButton(onClick = onRecordPulse, modifier = Modifier.weight(1f).height(48.dp)) {
                                Text("نبضة", fontSize = 11.sp)
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = captionDraft,
                                onValueChange = { captionDraft = it },
                                placeholder = { Text("نص الشرح...", fontSize = 11.sp) },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedButton(
                                onClick = {
                                    if (captionDraft.isNotBlank()) {
                                        onRecordCaption(captionDraft)
                                        captionDraft = ""
                                    }
                                },
                                modifier = Modifier.height(48.dp)
                            ) {
                                Text("إضافة", fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            // Saved Scenarios
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("السيناريوهات (${savedScenarios.size})", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    savedScenarios.forEach { rec ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, WarRoomBorder.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                                .clickable { onLoadScenario(rec) }
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                                .testTag("scenario_item_${rec.id}"),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(rec.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("${rec.mapId} · ${rec.source}", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                            }
                            if (rec.source != "preset") {
                                IconButton(onClick = { pendingDeleteId = rec.id }) {
                                    Icon(Icons.Default.Delete, contentDescription = "حذف ${rec.title}", tint = RedAlert, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }

            // Collapsible YAML Editor
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.clickable { showYamlEditor = !showYamlEditor }.padding(vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Default.Code, contentDescription = null, tint = CyanAccent, modifier = Modifier.size(18.dp))
                            Text("محرر YAML DSL v0.2", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        }
                        IconButton(onClick = onOpenSpecModal, modifier = Modifier.testTag("open_spec_button")) {
                            Icon(Icons.Default.HelpOutline, contentDescription = "دليل المواصفات", tint = AmberAccent, modifier = Modifier.size(20.dp))
                        }
                    }
                    AnimatedVisibility(visible = showYamlEditor) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = yamlText,
                                onValueChange = onYamlChange,
                                textStyle = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Color(0xFFC7F0F7)),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(180.dp)
                                    .testTag("yaml_editor_input")
                            )
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Button(
                                    onClick = onRunYaml,
                                    modifier = Modifier.weight(1f).height(48.dp).testTag("run_yaml_button"),
                                    colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = OnAccentDark)
                                ) {
                                    Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.size(4.dp))
                                    Text("تشغيل", fontWeight = FontWeight.Bold)
                                }
                                OutlinedButton(
                                    onClick = onSaveYaml,
                                    modifier = Modifier.weight(1f).height(48.dp).testTag("save_yaml_button")
                                ) {
                                    Icon(Icons.Default.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.size(4.dp))
                                    Text("حفظ")
                                }
                            }
                            if (!syntaxError.isNullOrBlank()) {
                                Text(syntaxError, color = RedAlert, style = MaterialTheme.typography.labelSmall)
                            }
                            if (validationIssues.isNotEmpty()) {
                                validationIssues.take(4).forEach { issue ->
                                    Text("• [${issue.field}] ${issue.message}", color = AmberAccent, style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
