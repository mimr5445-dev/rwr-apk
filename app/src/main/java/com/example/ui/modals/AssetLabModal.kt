package com.example.ui.modals

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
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
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.SoundId
import com.example.data.BundledAssets
import com.example.data.FilmShot
import com.example.data.StudioContent
import com.example.engine.VehicleSoundEvents
import com.example.engine.gltf.Vec3
import com.example.ui.StudioUiState
import com.example.ui.StudioViewModel
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface
import kotlin.math.roundToInt

/**
 * Asset Lab (مختبر الأصول الحقيقية): import real rigged glTF assets, test their
 * bones/physics, assign per-vehicle sounds, explore real country borders on a
 * globe, and cut a director film (shot list) exported as a studio scenario YAML.
 */
@Composable
fun AssetLabModal(
    viewModel: StudioViewModel,
    state: StudioUiState,
    onDismiss: () -> Unit
) {
    var tab by remember { mutableIntStateOf(0) }
    val tabs = listOf("المكتبة والاستيراد", "العظام والفيزياء", "الأصوات للآليات", "الكرة الأرضية والحدود", "المشهد والفيلم")

    var sourceKey by remember { mutableStateOf("bundled:models/soldier.glb") }
    var clipName by remember { mutableStateOf("") }
    var camYaw by remember { mutableFloatStateOf(-32f) }
    var camPitch by remember { mutableFloatStateOf(18f) }

    val modelLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.importModelFromUri(uri)
    }
    val soundLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.importSoundFromUri(uri)
    }
    val geoLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.importGeoJsonFromUri(uri)
    }
    val importModel: () -> Unit = { modelLauncher.launch(arrayOf("*/*")) }
    val importSound: () -> Unit = { soundLauncher.launch(arrayOf("*/*")) }
    val importGeo: () -> Unit = { geoLauncher.launch(arrayOf("*/*")) }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 880.dp)
                .fillMaxWidth(0.96f)
                .fillMaxHeight(0.94f)
                .border(1.5.dp, AmberAccent.copy(alpha = 0.65f), RoundedCornerShape(16.dp))
                .testTag("asset_lab_modal"),
            shape = RoundedCornerShape(16.dp),
            color = WarRoomSurface
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("مختبر الأصول الحقيقية · عظام + فيزياء + أصوات + حدود", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
                        Text(
                            "مستوردة: ${state.importedAssets.size} · أصوات: ${state.soundFiles.size} · لقطات الفيلم: ${state.filmShots.size} · دول: ${state.worldBorders.size}",
                            color = CyanAccent, style = MaterialTheme.typography.labelSmall
                        )
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.testTag("close_asset_lab_modal")) {
                        Icon(Icons.Default.Close, contentDescription = "إغلاق مختبر الأصول")
                    }
                }
                TabRow(selectedTabIndex = tab, containerColor = WarRoomPanel, contentColor = CyanAccent) {
                    tabs.forEachIndexed { idx, title ->
                        Tab(selected = tab == idx, onClick = { tab = idx }, text = { Text(title, fontSize = 11.sp, maxLines = 1) })
                    }
                }
                Spacer(Modifier.height(10.dp))
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    when (tab) {
                        0 -> AssetLibraryTab(
                            viewModel = viewModel,
                            state = state,
                            onImportModel = importModel,
                            onImportSound = importSound,
                            onTestAsset = { key, clip ->
                                sourceKey = key
                                clipName = clip
                                tab = 1
                            }
                        )
                        1 -> AssetBenchTab(
                            viewModel = viewModel,
                            state = state,
                            sourceKey = sourceKey,
                            onSourceChange = { sourceKey = it },
                            clipName = clipName,
                            onClipChange = { clipName = it },
                            yawDeg = camYaw,
                            pitchDeg = camPitch,
                            onCameraChange = { y, p -> camYaw = y; camPitch = p }
                        )
                        2 -> VehicleSoundsTab(
                            viewModel = viewModel,
                            state = state,
                            onImportSound = importSound
                        )
                        3 -> GlobeBordersTab(
                            viewModel = viewModel,
                            state = state,
                            onImportGeoJson = importGeo
                        )
                        else -> FilmDirectorTab(
                            viewModel = viewModel,
                            state = state,
                            sourceKey = sourceKey,
                            clipName = clipName,
                            camYaw = camYaw,
                            camPitch = camPitch
                        )
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Library tab
// ---------------------------------------------------------------------------

@Composable
private fun AssetLibraryTab(
    viewModel: StudioViewModel,
    state: StudioUiState,
    onImportModel: () -> Unit,
    onImportSound: () -> Unit,
    onTestAsset: (String, String) -> Unit
) {
    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            "أصول حقيقية مُهيكلة (glTF/GLB بعظام وحركات) من مستودعات حرة، تعمل مباشرة في مختبر العظام والفيزياء وتُوضع على الخريطة كممثلين ديناميكيين. الاستيراد يدعم .glb و .gltf المدمج (بدون مخازن خارجية وبدون ضغط Draco — صدّر من Blender كـ GLB عادي).",
            color = TextSecondary, style = MaterialTheme.typography.bodySmall
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onImportModel, colors = ButtonDefaults.buttonColors(containerColor = AmberAccent, contentColor = androidx.compose.ui.graphics.Color(0xFF1A1207))) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(" استيراد نموذج GLB/GLTF")
            }
            OutlinedButton(onClick = onImportSound) {
                Icon(Icons.Default.MusicNote, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(" استيراد صوت")
            }
        }

        Text("أصول مدمجة حقيقية (جرّبها أولاً)", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = FontWeight.Bold)
        BundledAssets.entries.forEach { entry ->
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(entry.labelAr, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = androidx.compose.ui.graphics.Color.White)
                    Text(entry.descriptionAr, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    Text("الترخيص: ${entry.license} · ${entry.credit}", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                    Text(entry.sourceUrl, style = MaterialTheme.typography.labelSmall, color = TextSecondary, fontSize = 10.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onTestAsset("bundled:${entry.assetPath}", "") }) { Text("اختبر العظام والحركة") }
                        OutlinedButton(onClick = { viewModel.placeAssetOnMap(entry.id) }) { Text("ضع في المشهد (الخريطة)") }
                    }
                }
            }
        }

        Text("أصول مستوردة من جهازك (${state.importedAssets.size})", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = FontWeight.Bold)
        if (state.importedAssets.isEmpty()) {
            Text("لا توجد أصول مستوردة بعد. استورد أي .glb مُهيكل (جندي/آلية/روبوت…) وسيظهر هنا مع عدد عظامه وحركاته، ثم اختبره في تبويب العظام والفيزياء.", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
        }
        state.importedAssets.forEach { record ->
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(record.displayName, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.weight(1f))
                        IconButton(onClick = { viewModel.deleteImportedAsset(record) }) {
                            Icon(Icons.Default.Delete, contentDescription = "حذف", tint = RedAlert)
                        }
                    }
                    Text(
                        "${record.fileName} · نوع: ${kindLabelAr(record.kindHint)} · عقد ${record.nodes} · عظام ${record.skeletonJoints} · مثلثات ${record.triangles} · حركات: ${if (record.clips.isEmpty()) "بلا" else record.clips.joinToString("، ")}",
                        style = MaterialTheme.typography.labelSmall, color = CyanAccent
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { onTestAsset("imported:${record.fileName}", record.clips.firstOrNull() ?: "") }) { Text("اختبر العظام والحركة") }
                        OutlinedButton(onClick = { viewModel.placeAssetOnMap(record.id) }) { Text("ضع في المشهد (الخريطة)") }
                    }
                }
            }
        }

        if (state.soundFiles.isNotEmpty()) {
            Text("أصوات مستوردة (${state.soundFiles.size})", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = FontWeight.Bold)
            state.soundFiles.forEach { fileName ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(fileName, style = MaterialTheme.typography.bodySmall, color = TextSecondary, modifier = Modifier.weight(1f))
                    IconButton(onClick = { viewModel.playSoundFileByName(fileName) }) {
                        Icon(Icons.Default.PlayArrow, contentDescription = "تجربة", tint = CyanAccent)
                    }
                    IconButton(onClick = { viewModel.deleteSoundFile(fileName) }) {
                        Icon(Icons.Default.Delete, contentDescription = "حذف الصوت", tint = RedAlert)
                    }
                }
            }
        }

        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("مصادر أصول حرة إضافية للاستيراد اليدوي", style = MaterialTheme.typography.labelMedium, color = AmberAccent, fontWeight = FontWeight.Bold)
                Text(
                    "• Khronos glTF Sample Assets (CC0/CC-BY): github.com/KhronosGroup/glTF-Sample-Assets\n" +
                        "• Three.js examples (MIT): github.com/mrdoob/three.js — Soldier/Xbot/Michelle\n" +
                        "• Quaternius (CC0 وقت إصدار الحزم القديمة؛ تحقق من ترخيص كل حزمة): quaternius.com — Universal Animation Library (حركات قتال/جري/زحف)، Animated Tanks Pack\n" +
                        "• KayKit (CC0): kaylousberg.itch.io — Adventurers + Character Animations (161 حركة)\n" +
                        "• Poly Pizza بفلتر CC0: poly.pizza — نماذج GLB جاهزة للتنزيل\n" +
                        "• Mixamo (مجاني بحساب Adobe؛ ممنوع إعادة توزيع الملفات الخام): mixamo.com — هيكلة أي شخصية + حركات\n" +
                        "• دبابات Vinish (CC-BY): vinish.dev/free-3d-models/tanks (هيكل ثابت — فكك البرج/المدفع في Blender)\n" +
                        "• حدود العالم: Natural Earth (ملكية عامة) عبر github.com/spatibase/countries-geojson أو martynafford/natural-earth-geojson\n" +
                        "• أصوات عسكرية حرة: freesound.org (مرشّح CC0) — محرك دبابة بحلقة، إطلاق، ارتطام\n" +
                        "التفاصيل والتراخيص كاملة في ASSETS.md في المستودع.",
                    style = MaterialTheme.typography.bodySmall, color = TextSecondary
                )
            }
        }
    }
}

private fun kindLabelAr(kind: String): String = when (kind) {
    "vehicle" -> "آلية/مركبة"
    "ship" -> "سفينة"
    "air" -> "جوية"
    else -> "شخصية/كائن"
}

// ---------------------------------------------------------------------------
// Sounds tab
// ---------------------------------------------------------------------------

@Composable
private fun VehicleSoundsTab(
    viewModel: StudioViewModel,
    state: StudioUiState,
    onImportSound: () -> Unit
) {
    val allActors = (StudioContent.actors.values.toList() + state.dynamicActors).distinctBy { it.id }
    var actorId by remember { mutableStateOf(allActors.firstOrNull()?.id ?: "asset_soldier") }
    LaunchedEffect(allActors) {
        if (allActors.none { it.id == actorId }) actorId = allActors.firstOrNull()?.id ?: actorId
    }
    var loopRate by remember { mutableFloatStateOf(0.9f) }
    var loopOn by remember { mutableStateOf(false) }
    LaunchedEffect(loopOn) {
        if (loopOn) viewModel.setVehicleEngineLoopRate(loopRate)
    }

    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text("اربط لكل آلية/شخصية صوتاً لكل حدث: حركة ومحرك (حلقة)، إطلاق ناري، إطلاق صاروخ، ولحظة ارتطام. الاختيار يُحفظ ويُستخدم في الاستوديو والمختبر.", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
        Text("الآلية/الشخصية:", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = FontWeight.Bold)
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            allActors.forEach { actor ->
                FilterChip(
                    selected = actorId == actor.id,
                    onClick = {
                        actorId = actor.id
                        viewModel.stopVehicleEngineLoop()
                        loopOn = false
                    },
                    label = { Text(actor.label, fontSize = 11.sp) }
                )
            }
        }

        VehicleSoundEvents.all.forEach { event ->
            val assigned = state.soundAssignments["$actorId|$event"]
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.MusicNote, contentDescription = null, tint = AmberAccent, modifier = Modifier.size(18.dp))
                        Text(VehicleSoundEvents.labelAr(event), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = androidx.compose.ui.graphics.Color.White, modifier = Modifier.weight(1f).padding(start = 6.dp))
                        IconButton(onClick = { viewModel.playVehicleSoundEvent(event, actorId) }) {
                            Icon(Icons.Default.PlayArrow, contentDescription = "تجربة الصوت", tint = CyanAccent)
                        }
                    }
                    Text("الحالي: ${describeAssignment(assigned, event)}", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                    Text("مدمج:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        FilterChip(
                            selected = assigned == null,
                            onClick = { viewModel.setSoundAssignment(actorId, event, null) },
                            label = { Text("افتراضي", fontSize = 10.sp) }
                        )
                        builtinOptionsFor(event).forEach { sid ->
                            FilterChip(
                                selected = assigned == "builtin:${sid.name}",
                                onClick = { viewModel.setSoundAssignment(actorId, event, "builtin:${sid.name}") },
                                label = { Text(sid.id, fontSize = 10.sp) }
                            )
                        }
                    }
                    if (state.soundFiles.isNotEmpty()) {
                        Text("من ملفاتك المستوردة:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            state.soundFiles.forEach { fileName ->
                                FilterChip(
                                    selected = assigned == "file:$fileName",
                                    onClick = { viewModel.setSoundAssignment(actorId, event, "file:$fileName") },
                                    label = { Text(fileName, fontSize = 10.sp) }
                                )
                            }
                        }
                    }
                }
            }
        }

        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("حلقة المحرك/الحركة", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = FontWeight.Bold)
                Text("شغّل حلقة الصوت المربوط بحدث الحركة وتغيّر سرعتها/نغمتها بمزلّق السرعة (وفي مختبر الفيزياء تتبع سرعة الآلية تلقائياً).", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("السرعة/النغمة ${"%.2f".format(loopRate)}x", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = loopRate,
                        onValueChange = { v ->
                            loopRate = v
                            if (loopOn) viewModel.setVehicleEngineLoopRate(v)
                        },
                        valueRange = 0.4f..2.2f,
                        modifier = Modifier.weight(1f),
                        colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            loopOn = viewModel.startVehicleEngineLoop(actorId, loopRate)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = AmberAccent, contentColor = androidx.compose.ui.graphics.Color(0xFF1A1207))
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Text("تشغيل الحلقة")
                    }
                    OutlinedButton(onClick = {
                        viewModel.stopVehicleEngineLoop()
                        loopOn = false
                    }) {
                        Icon(Icons.Default.Stop, contentDescription = null)
                        Text("إيقاف")
                    }
                    OutlinedButton(onClick = onImportSound) {
                        Icon(Icons.Default.MusicNote, contentDescription = null)
                        Text("استيراد صوت جديد")
                    }
                }
            }
        }
    }
}

private fun builtinOptionsFor(event: String): List<SoundId> = when (event) {
    VehicleSoundEvents.FIRE -> listOf(SoundId.CANNON_FIRE, SoundId.GUNFIRE_BURST, SoundId.ARTILLERY_FIRE)
    VehicleSoundEvents.LAUNCH -> listOf(SoundId.MISSILE_LAUNCH, SoundId.JET_TAKEOFF, SoundId.TORPEDO_LAUNCH)
    VehicleSoundEvents.IMPACT -> listOf(SoundId.EXPLOSION)
    else -> listOf(SoundId.MOVE_ORDER, SoundId.JET_TAKEOFF, SoundId.SHIP_HORN)
}

private fun describeAssignment(assigned: String?, event: String): String = when {
    assigned == null -> "افتراضي الاستوديو (${VehicleSoundEvents.defaultBuiltin(event).id})"
    assigned.startsWith("builtin:") -> "مدمج: ${assigned.removePrefix("builtin:").lowercase()}"
    assigned.startsWith("file:") -> "ملف مستورد: ${assigned.removePrefix("file:")}"
    else -> assigned
}

// ---------------------------------------------------------------------------
// Film / director tab
// ---------------------------------------------------------------------------

@Composable
private fun FilmDirectorTab(
    viewModel: StudioViewModel,
    state: StudioUiState,
    sourceKey: String,
    clipName: String,
    camYaw: Float,
    camPitch: Float
) {
    val clipboard = LocalClipboardManager.current
    var caption by remember { mutableStateOf("لقطة جديدة من مختبر العظام") }
    var duration by remember { mutableFloatStateOf(4f) }
    var playingIndex by remember { mutableIntStateOf(-1) }
    var shotTime by remember { mutableFloatStateOf(0f) }
    var playing by remember { mutableStateOf(false) }

    val actorId = actorIdForSource(sourceKey, state)
    val assetLabel = state.dynamicActors.firstOrNull { it.id == actorId }?.label
        ?: StudioContent.actors[actorId]?.label ?: actorId
    val resolvedClip = clipName.ifBlank { state.importedAssets.firstOrNull { it.id == actorId }?.clips?.firstOrNull() ?: "Walk" }

    val currentShot: FilmShot? = state.filmShots.getOrNull(playingIndex)
    val shotLoaded = rememberLoadedModel(currentShot?.sourceKey)

    LaunchedEffect(playingIndex, playing) {
        if (playingIndex < 0 || !playing) return@LaunchedEffect
        var last = 0L
        while (playingIndex >= 0 && playing) {
            withFrameNanos { nanos ->
                if (last == 0L) last = nanos
                val dt = ((nanos - last) / 1_000_000_000f).coerceIn(0f, 0.05f)
                last = nanos
                shotTime += dt
                val cur = state.filmShots.getOrNull(playingIndex)
                if (cur != null && shotTime >= cur.durationSec) {
                    if (playingIndex + 1 < state.filmShots.size) {
                        playingIndex += 1
                        shotTime = 0f
                    } else {
                        playingIndex = -1
                        playing = false
                    }
                }
            }
        }
    }

    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(
            "لقطة حالية جاهزة: $assetLabel · حركة: $resolvedClip · كاميرا (${camYaw.roundToInt()}°, ${camPitch.roundToInt()}°). عدّلها في تبويب العظام والفيزياء ثم أضفها هنا.",
            color = TextSecondary, style = MaterialTheme.typography.bodySmall
        )
        OutlinedTextField(
            value = caption,
            onValueChange = { caption = it },
            label = { Text("تعليق اللقطة (يظهر في YAML والتشغيل)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("مدة اللقطة: ${"%.1f".format(duration)} ث", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Slider(
                value = duration,
                onValueChange = { duration = it },
                valueRange = 1f..15f,
                modifier = Modifier.weight(1f),
                colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
            )
            Button(
                onClick = {
                    viewModel.addFilmShot(
                        FilmShot(
                            shotId = "shot_${System.currentTimeMillis()}",
                            assetId = actorId,
                            assetLabel = assetLabel,
                            sourceKey = sourceKey,
                            clipName = resolvedClip,
                            caption = caption.ifBlank { "لقطة" },
                            durationSec = duration,
                            cameraYawDeg = camYaw,
                            cameraPitchDeg = camPitch,
                            cameraZoom = 1f
                        )
                    )
                },
                colors = ButtonDefaults.buttonColors(containerColor = AmberAccent, contentColor = androidx.compose.ui.graphics.Color(0xFF1A1207))
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(" أضف لقطة")
            }
        }

        if (state.filmShots.isEmpty()) {
            Text("لا لقطات بعد — أضف لقطة من المشهد الحالي ثم شغّل الفيلم.", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
        }
        state.filmShots.forEachIndexed { index, shot ->
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Row(modifier = Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${index + 1}.", color = AmberAccent, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 4.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${shot.assetLabel} · ${shot.clipName} · ${"%.1f".format(shot.durationSec)}s", style = MaterialTheme.typography.bodySmall, color = androidx.compose.ui.graphics.Color.White)
                        Text(shot.caption, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    }
                    IconButton(onClick = { viewModel.moveFilmShot(shot.shotId, -1) }) {
                        Icon(Icons.Default.ArrowUpward, contentDescription = "تقديم اللقطة", tint = CyanAccent)
                    }
                    IconButton(onClick = { viewModel.moveFilmShot(shot.shotId, 1) }) {
                        Icon(Icons.Default.ArrowDownward, contentDescription = "تأخير اللقطة", tint = CyanAccent)
                    }
                    IconButton(onClick = { viewModel.removeFilmShot(shot.shotId) }) {
                        Icon(Icons.Default.Delete, contentDescription = "حذف اللقطة", tint = RedAlert)
                    }
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    if (state.filmShots.isNotEmpty()) {
                        playingIndex = 0
                        shotTime = 0f
                        playing = true
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = MintAccent, contentColor = androidx.compose.ui.graphics.Color(0xFF06231A))
            ) {
                Icon(Icons.Default.Movie, contentDescription = null)
                Text(" تشغيل الفيلم")
            }
            OutlinedButton(onClick = { playing = false; playingIndex = -1 }) {
                Icon(Icons.Default.Stop, contentDescription = null)
                Text(" إيقاف")
            }
        }

        // Film player stage
        Box {
            val shot = currentShot
            val m = shotLoaded.model
            if (shot != null && m != null) {
                SkinnedPlayerCanvas(
                    model = m,
                    clipName = shot.clipName,
                    animTimeSec = shotTime,
                    yawDeg = shot.cameraYawDeg,
                    pitchDeg = shot.cameraPitchDeg,
                    manualRotations = emptyMap(),
                    showSkeleton = false,
                    showLabels = false,
                    wireframe = false,
                    selectedNode = null,
                    modelOffset = Vec3.ZERO,
                    modifier = Modifier.fillMaxWidth()
                )
                Column(
                    modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(10.dp)
                ) {
                    Text(
                        shot.caption,
                        color = androidx.compose.ui.graphics.Color.White,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        "لقطة ${playingIndex + 1}/${state.filmShots.size} · ${shot.clipName} · ${"%.1f".format(shotTime)} / ${"%.1f".format(shot.durationSec)}s",
                        color = CyanAccent, style = MaterialTheme.typography.labelSmall
                    )
                    Spacer(Modifier.height(4.dp))
                    val progress = if (shot.durationSec > 0f) (shotTime / shot.durationSec).coerceIn(0f, 1f) else 0f
                    Box(
                        modifier = Modifier.fillMaxWidth().height(5.dp)
                            .background(CyanAccent.copy(alpha = 0.25f), RoundedCornerShape(3.dp))
                    ) {
                        Box(
                            modifier = Modifier.fillMaxWidth(progress).height(5.dp)
                                .background(AmberAccent, RoundedCornerShape(3.dp))
                        )
                    }
                }
            } else {
                Text(
                    if (shot != null) "جارٍ تحميل لقطة الفيلم…" else "مشغّل الفيلم — اضغط «تشغيل الفيلم» لمعاينة اللقطات بتسلسلها وكاميراتها وتعليقاتها.",
                    color = TextSecondary, style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(14.dp)
                )
            }
            if (playingIndex >= 0 && state.filmShots.getOrNull(playingIndex) != null) {
                Icon(Icons.Default.Pause, contentDescription = null, tint = AmberAccent, modifier = Modifier.align(Alignment.TopEnd).padding(8.dp))
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = {
                clipboard.setText(AnnotatedString(viewModel.buildFilmYaml()))
            }) { Text("نسخ YAML المشهد") }
            Button(
                onClick = { viewModel.saveFilmScenario() },
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = androidx.compose.ui.graphics.Color(0xFF06222E))
            ) { Text("حفظ كسيناريو في الاستوديو") }
        }
        Text(
            "تصدير YAML يشمل كل لقطة (أصل + حركة + كاميرا + مدة + spawn على الخريطة + صوت) ويُحمّل من قائمة الأدوات كسيناريو عادي، مع مفتاح film_shot الإضافي للمخرج.",
            color = TextSecondary, style = MaterialTheme.typography.labelSmall
        )
    }
}
