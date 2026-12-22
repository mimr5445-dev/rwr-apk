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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.BundledAssets
import com.example.data.StudioContent
import com.example.engine.BallisticProjectile
import com.example.engine.RigidBodyState
import com.example.engine.Terrain
import com.example.engine.VehicleSoundEvents
import com.example.engine.gltf.GltfModel
import com.example.engine.gltf.GltfParser
import com.example.engine.gltf.PoseSnapshot
import com.example.engine.gltf.Quat
import com.example.engine.gltf.SkeletonAnimator
import com.example.engine.gltf.Vec3
import com.example.ui.StudioUiState
import com.example.ui.StudioViewModel
import com.example.ui.canvas.ModelView3D
import com.example.ui.canvas.drawGroundGrid
import com.example.ui.canvas.drawPosedModel
import com.example.ui.canvas.drawSkeletonOverlay
import com.example.ui.canvas.fitScaleForBounds
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class LoadedModelState(
    val model: GltfModel? = null,
    val error: String? = null,
    val loading: Boolean = true
)

/** Loads (and parses) a bundled or imported glTF model off the main thread. */
@Composable
fun rememberLoadedModel(sourceKey: String?): LoadedModelState {
    val context = LocalContext.current
    return produceState(initialValue = LoadedModelState(loading = sourceKey != null), key1 = sourceKey) {
        if (sourceKey.isNullOrBlank()) {
            value = LoadedModelState(model = null, error = null, loading = false)
            return@produceState
        }
        value = LoadedModelState(loading = true)
        value = try {
            val model = withContext(Dispatchers.IO) {
                val bytes: ByteArray
                val name: String
                if (sourceKey.startsWith("bundled:")) {
                    val path = sourceKey.removePrefix("bundled:")
                    name = path.substringAfterLast('/')
                    bytes = context.assets.open(path).readBytes()
                } else if (sourceKey.startsWith("imported:")) {
                    val fileName = sourceKey.removePrefix("imported:")
                    name = fileName
                    val f = File(context.filesDir, "imported_models/$fileName")
                    require(f.exists()) { "الملف المستورد غير موجود: $fileName" }
                    bytes = f.readBytes()
                } else {
                    val path = sourceKey
                    name = path.substringAfterLast('/')
                    bytes = context.assets.open(path).readBytes()
                }
                GltfParser.parseBytes(name, bytes)
            }
            LoadedModelState(model = model, loading = false)
        } catch (e: Exception) {
            LoadedModelState(model = null, error = e.message ?: "خطأ في تحميل النموذج", loading = false)
        }
    }.value
}

/** Resolves the studio actor id for a bench/film source key. */
fun actorIdForSource(sourceKey: String, state: StudioUiState): String {
    if (sourceKey.startsWith("bundled:")) {
        val path = sourceKey.removePrefix("bundled:")
        BundledAssets.entries.firstOrNull { it.assetPath == path }?.let { return it.id }
    }
    if (sourceKey.startsWith("imported:")) {
        val fileName = sourceKey.removePrefix("imported:")
        state.importedAssets.firstOrNull { it.fileName == fileName }?.let { return it.id }
    }
    return "asset_soldier"
}

private data class ImpactRing(val pos: Vec3, val bornClock: Float)

/**
 * Shared skinned-model canvas used by the test bench and the film player.
 * Computes the pose for [animTimeSec] and draws mesh + optional skeleton.
 */
@Composable
fun SkinnedPlayerCanvas(
    model: GltfModel,
    clipName: String?,
    animTimeSec: Float,
    yawDeg: Float,
    pitchDeg: Float,
    manualRotations: Map<Int, Quat>,
    showSkeleton: Boolean,
    showLabels: Boolean,
    wireframe: Boolean,
    selectedNode: Int?,
    modelOffset: Vec3 = Vec3.ZERO,
    bodyYawDeg: Float = 0f,
    showGround: Boolean = true,
    groundHeightAt: (Float, Float) -> Float = { _, _ -> 0f },
    projectiles: List<BallisticProjectile> = emptyList(),
    impactRings: List<Pair<Vec3, Float>> = emptyList(), // pos to ageSec
    onDragCamera: ((Float, Float) -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val bind = remember(model) { SkeletonAnimator.bindBounds(model) }
    val textMeasurer = rememberTextMeasurer()
    val clip = remember(model, clipName) {
        model.animations.firstOrNull { it.name == clipName } ?: model.animations.firstOrNull()
    }
    val pose: PoseSnapshot? = remember(model, clip?.name, animTimeSec, manualRotations) {
        try {
            SkeletonAnimator.pose(
                model = model,
                clip = clip,
                timeSec = animTimeSec,
                manualRotations = manualRotations,
                precomputedCenter = bind.first
            )
        } catch (_: Exception) {
            null
        }
    }
    Box(
        modifier = modifier
            .background(Color(0xFF0A141B))
            .border(1.dp, WarRoomBorder, RoundedCornerShape(10.dp))
            .then(
                if (onDragCamera != null) Modifier.pointerInput(Unit) {
                    detectDragGestures { change, drag ->
                        change.consume()
                        onDragCamera(drag.x * 0.35f, drag.y * 0.35f)
                    }
                } else Modifier
            )
    ) {
        Canvas(modifier = Modifier.fillMaxWidth().height(320.dp)) {
            val w = size.width; val h = size.height
            if (w <= 0f || h <= 0f) return@Canvas
            val scale = fitScaleForBounds(bind.second, w, h, marginFraction = 0.86f)
            val view = ModelView3D(
                yawDeg = yawDeg,
                pitchDeg = pitchDeg,
                center = Offset(w / 2f, h * 0.54f),
                scale = scale,
                modelOffset = modelOffset,
                bodyYawDeg = bodyYawDeg
            )
            if (showGround) {
                drawGroundGrid(view, extent = 3.4f, step = 0.85f)
                // ground height profile markers (ramp/bumps)
                var gx = -3.4f
                var prev: Offset? = null
                while (gx <= 3.4f) {
                    val p = view.project(Vec3(gx, groundHeightAt(gx, 0f), 0f)).first
                    val pr = prev
                    if (pr != null) drawLine(AmberAccent.copy(alpha = 0.55f), pr, p, strokeWidth = 2f)
                    prev = p
                    gx += 0.34f
                }
            }
            val ps = pose
            if (ps != null) {
                drawPosedModel(ps, view, wireframe = wireframe)
                if (showSkeleton) {
                    drawSkeletonOverlay(
                        textMeasurer = textMeasurer,
                        model = model,
                        pose = ps,
                        view = view,
                        selectedNode = selectedNode,
                        showLabels = showLabels
                    )
                }
            }
            // projectiles + trails (world/physics space)
            for (proj in projectiles) {
                var prevP: Offset? = null
                for (tp in proj.trail) {
                    val sp = view.project(tp).first
                    val pp = prevP
                    if (pp != null) drawLine(AmberAccent.copy(alpha = 0.75f), pp, sp, strokeWidth = 2f)
                    prevP = sp
                }
                val head = view.project(proj.pos).first
                drawCircle(Color(0xFFFED7AA), radius = 5f, center = head)
                drawCircle(AmberAccent, radius = 8f, center = head, style = androidx.compose.ui.graphics.drawscope.Stroke(1.6f))
            }
            for ((pos, age) in impactRings) {
                val c = view.project(pos).first
                val r = (8f + age * view.scale * 0.55f).coerceAtMost(view.scale * 1.6f)
                val a = (1f - age / 1.4f).coerceIn(0f, 1f)
                if (a > 0f) {
                    drawCircle(AmberAccent.copy(alpha = a * 0.9f), radius = r, center = c, style = androidx.compose.ui.graphics.drawscope.Stroke(2.4f))
                    drawCircle(Color(0xFFF97316).copy(alpha = a * 0.7f), radius = r * 0.55f, center = c, style = androidx.compose.ui.graphics.drawscope.Stroke(1.6f))
                }
            }
        }
        if (pose == null) {
            Text(
                "تعذّر توليد وضعية النموذج",
                color = AmberAccent,
                style = MaterialTheme.typography.labelMedium,
                modifier = Modifier.align(Alignment.Center)
            )
        }
    }
}

@Composable
fun AssetBenchTab(
    viewModel: StudioViewModel,
    state: StudioUiState,
    sourceKey: String,
    onSourceChange: (String) -> Unit,
    clipName: String,
    onClipChange: (String) -> Unit,
    yawDeg: Float,
    pitchDeg: Float,
    onCameraChange: (Float, Float) -> Unit
) {
    val loaded = rememberLoadedModel(sourceKey)
    val model = loaded.model
    val actorId = remember(sourceKey, state.importedAssets) { actorIdForSource(sourceKey, state) }
    val isVehicle = remember(actorId, state.dynamicActors) {
        (state.dynamicActors.firstOrNull { it.id == actorId }?.kind?.name == "VEHICLE")
    }

    var playing by remember { mutableStateOf(true) }
    var animSpeed by remember { mutableFloatStateOf(1f) }
    var animTime by remember(sourceKey) { mutableFloatStateOf(0f) }
    var clockSec by remember { mutableFloatStateOf(0f) }
    var showSkeleton by remember { mutableStateOf(true) }
    var showLabels by remember { mutableStateOf(false) }
    var wireframe by remember { mutableStateOf(false) }
    var showGround by remember { mutableStateOf(true) }

    var boneManuals by remember(sourceKey) { mutableStateOf<Map<Int, Quat>>(emptyMap()) }
    var wheelManuals by remember(sourceKey) { mutableStateOf<Map<Int, Quat>>(emptyMap()) }
    var selectedBone by remember(sourceKey) { mutableStateOf<Int?>(null) }
    var boneRx by remember { mutableFloatStateOf(0f) }
    var boneRy by remember { mutableFloatStateOf(0f) }
    var boneRz by remember { mutableFloatStateOf(0f) }
    var boneLimit by remember { mutableFloatStateOf(120f) }

    var secondaryOn by remember { mutableStateOf(true) }
    var secondaryStiffness by remember { mutableFloatStateOf(0.6f) }
    var swayPitch by remember { mutableFloatStateOf(0f) }
    var swayRoll by remember { mutableFloatStateOf(0f) }
    var swayPitchVel by remember { mutableFloatStateOf(0f) }
    var swayRollVel by remember { mutableFloatStateOf(0f) }

    var physicsOn by remember { mutableStateOf(false) }
    var throttle by remember { mutableFloatStateOf(0f) }
    var steering by remember { mutableFloatStateOf(0f) }
    var terrainIdx by remember { mutableIntStateOf(0) }
    var wheelAngleDeg by remember(sourceKey) { mutableFloatStateOf(0f) }
    var gravity by remember { mutableFloatStateOf(9.81f) }
    var massKg by remember(sourceKey) { mutableFloatStateOf(if (isVehicle) 12000f else 80f) }
    var restitution by remember { mutableFloatStateOf(0.35f) }
    var friction by remember { mutableFloatStateOf(0.7f) }
    var loopSoundOn by remember { mutableStateOf(false) }
    var loopRate by remember { mutableFloatStateOf(0.9f) }

    val bindSize = remember(model) { model?.let { SkeletonAnimator.bindBounds(it).second } }
    val body = remember(model, sourceKey) {
        val half = ((bindSize?.y ?: 1.8f) / 2f).coerceAtLeast(0.1f)
        RigidBodyState(
            massKg = if (isVehicle) 12000f else 80f,
            halfHeight = half
        ).apply { pos = Vec3(0f, half + 2.6f, 0f) }
    }
    var projectiles by remember { mutableStateOf<List<BallisticProjectile>>(emptyList()) }
    var rings by remember { mutableStateOf<List<ImpactRing>>(emptyList()) }
    val logs: SnapshotStateList<String> = remember { mutableStateListOf() }

    var terrainFn by remember { mutableStateOf<(Float, Float) -> Float>(Terrain::flat) }
    LaunchedEffect(terrainIdx) {
        terrainFn = when (terrainIdx) {
            1 -> Terrain::ramp
            2 -> Terrain::bumps
            else -> Terrain::flat
        }
    }

    DisposableEffect(Unit) {
        onDispose { viewModel.stopVehicleEngineLoop() }
    }

    LaunchedEffect(model) {
        if (model != null && selectedBone == null) selectedBone = model.jointNodes.firstOrNull()
    }

    // main bench loop: animation, physics, projectiles, secondary bones, sounds
    LaunchedEffect(model, playing, physicsOn, clipName) {
        var last = 0L
        while (true) {
            withFrameNanos { nanos ->
                if (last == 0L) last = nanos
                val dt = (((nanos - last) / 1_000_000_000f).coerceIn(0f, 0.05f))
                last = nanos
                clockSec += dt
                val clip = model?.let { m ->
                    m.animations.firstOrNull { it.name == clipName } ?: m.animations.firstOrNull()
                }
                if (playing && clip != null && clip.duration > 0f) {
                    animTime = (animTime + dt * animSpeed) % clip.duration
                    if (animTime < 0f) animTime += clip.duration
                }
                if (model != null && physicsOn) {
                    body.massKg = massKg
                    body.gravityScale = gravity / 9.81f
                    body.restitution = restitution
                    body.groundFriction = friction
                    val impacted = body.step(dt, terrainFn, throttle = throttle, steering = steering)
                    if (impacted) {
                        viewModel.playVehicleSoundEvent(VehicleSoundEvents.IMPACT, actorId)
                        logs.add(0, "ارتطام بالأرض بسرعة ${"%.1f".format(body.lastImpactSpeed)} م/ث (طاقة ${body.kineticEnergy().roundToInt()} J)")
                        if (logs.size > 24) logs.removeAt(logs.size - 1)
                        rings = rings + ImpactRing(body.pos - Vec3(0f, body.halfHeight, 0f), clockSec)
                    }
                    // driven wheels (named Wheel* nodes) rotate with distance travelled
                    val wheelNodes = model.nodes.filter { it.name.lowercase().contains("wheel") }.map { it.index }
                    if (wheelNodes.isNotEmpty()) {
                        val radius = ((bindSize?.y ?: 1f) / 4f).coerceAtLeast(0.08f)
                        val fwd = Vec3(sin(Math.toRadians(body.yawDeg.toDouble()).toFloat()), 0f, cos(Math.toRadians(body.yawDeg.toDouble()).toFloat()))
                        val fwdSpeed = body.vel.dot(fwd)
                        wheelAngleDeg += Math.toDegrees((fwdSpeed * dt / radius).toDouble()).toFloat()
                        val q = Quat.axisAngle(Vec3.UNIT_X, wheelAngleDeg)
                        wheelManuals = wheelNodes.associateWith { q }
                    }
                    if (loopSoundOn) {
                        viewModel.setVehicleEngineLoopRate((0.7f + body.speedHorizontal() * 0.10f).coerceIn(0.4f, 2.4f))
                    }
                }
                // secondary (spring) bones driven by body angular velocity
                if (secondaryOn && model != null) {
                    val targetP = (-body.pitchVel * 0.028f * secondaryStiffness).coerceIn(-35f, 35f)
                    val targetR = (-body.rollVel * 0.028f * secondaryStiffness + body.yawVel * 0.012f * secondaryStiffness).coerceIn(-35f, 35f)
                    val stiff = 42f; val damp = 7.5f
                    swayPitchVel += ((targetP - swayPitch) * stiff - swayPitchVel * damp) * dt
                    swayRollVel += ((targetR - swayRoll) * stiff - swayRollVel * damp) * dt
                    swayPitch += swayPitchVel * dt
                    swayRoll += swayRollVel * dt
                } else {
                    swayPitch += (0f - swayPitch) * minOf(1f, dt * 6f)
                    swayRoll += (0f - swayRoll) * minOf(1f, dt * 6f)
                }
                // projectiles
                if (projectiles.isNotEmpty()) {
                    val next = mutableListOf<BallisticProjectile>()
                    for (pr in projectiles) {
                        val hit = pr.step(dt, terrainFn)
                        val ip = pr.impactPos
                        if (hit && ip != null) {
                            viewModel.playVehicleSoundEvent(VehicleSoundEvents.IMPACT, actorId)
                            logs.add(0, "ارتطام ${pr.label} عند (${"%.1f".format(ip.x)}, ${"%.1f".format(ip.z)}) بسرعة ${"%.1f".format(pr.impactSpeed)} م/ث")
                            if (logs.size > 24) logs.removeAt(logs.size - 1)
                            rings = rings + ImpactRing(ip, clockSec)
                        } else if (pr.alive) {
                            next.add(pr)
                        }
                    }
                    projectiles = next
                }
                rings = rings.filter { clockSec - it.bornClock < 1.4f }
            }
        }
    }

    val secondaryManuals: Map<Int, Quat> = remember(model, swayPitch, swayRoll, secondaryOn) {
        if (!secondaryOn || model == null || (abs(swayPitch) < 0.05f && abs(swayRoll) < 0.05f)) {
            emptyMap()
        } else {
            model.jointNodes.associateWith { nodeIdx ->
                val depthFactor = 0.3f + model.depthOf(nodeIdx) * 0.22f
                (Quat.axisAngle(Vec3.UNIT_X, swayPitch * depthFactor) *
                    Quat.axisAngle(Vec3.UNIT_Z, swayRoll * depthFactor)).normalized()
            }
        }
    }
    val allManuals: Map<Int, Quat> = remember(boneManuals, wheelManuals, secondaryManuals) {
        boneManuals + wheelManuals + secondaryManuals
    }

    val clip = model?.let { m -> m.animations.firstOrNull { it.name == clipName } ?: m.animations.firstOrNull() }

    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Loading / error
        when {
            loaded.loading -> Text("جارٍ تحميل النموذج وتحليل العظام والحركات…", color = CyanAccent, style = MaterialTheme.typography.bodyMedium)
            loaded.error != null -> Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Text("خطأ: ${loaded.error}\nتأكد أن الملف GLB/glTF مدمج بدون ضغط Draco وبدون مخازن خارجية.", color = AmberAccent, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(10.dp))
            }
        }

        Text("اسحب على المشهد لتدوير الكاميرا · جرّب إسقاط الجسم وإطلاق صاروخ", color = TextSecondary, style = MaterialTheme.typography.labelSmall)

        val m = model
        if (m != null) {
            SkinnedPlayerCanvas(
                model = m,
                clipName = clip?.name,
                animTimeSec = animTime,
                yawDeg = yawDeg,
                pitchDeg = pitchDeg,
                manualRotations = allManuals,
                showSkeleton = showSkeleton,
                showLabels = showLabels,
                wireframe = wireframe,
                selectedNode = selectedBone,
                modelOffset = body.pos,
                bodyYawDeg = body.yawDeg,
                showGround = showGround,
                groundHeightAt = terrainFn,
                projectiles = projectiles,
                impactRings = rings.map { it.pos to (clockSec - it.bornClock) },
                onDragCamera = { dx, dy ->
                    val ny = (yawDeg + dx * 0.4f + 540f) % 360f - 180f
                    val np = (pitchDeg + dy * 0.4f).coerceIn(-80f, 85f)
                    onCameraChange(ny, np)
                },
                modifier = Modifier.fillMaxWidth()
            )
        } else if (!loaded.loading && loaded.error == null) {
            Text("اختر نموذجاً من مكتبة الأصول للبدء.", color = TextSecondary, style = MaterialTheme.typography.bodyMedium)
        }

        // Stats strip
        if (m != null) {
            Text(
                "العقد ${m.nodes.size} · عظام/مفاصل ${m.totalJoints} · مثلثات ${m.totalTriangles} · حركات ${m.animations.size} · السرعة ${"%.1f".format(body.speedHorizontal())} م/ث · الطاقة ${body.kineticEnergy().roundToInt()} J · ${if (body.grounded) "على الأرض" else "في الهواء"}",
                color = CyanAccent,
                fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                style = MaterialTheme.typography.labelSmall
            )
        }

        // Animation controls
        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("الحركة والكاميرا", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                if (m != null && m.animations.isNotEmpty()) {
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        m.animations.forEach { anim ->
                            FilterChip(
                                selected = clip?.name == anim.name,
                                onClick = {
                                    onClipChange(anim.name)
                                    if (anim.duration > 0f && animTime >= anim.duration) animTime = 0f
                                },
                                label = { Text("${anim.name} (${"%.1f".format(anim.duration)}s)") }
                            )
                        }
                    }
                } else {
                    Text("لا توجد حركات مدمجة في هذا النموذج — حرّك العظام يدوياً أو اسقطه فيزيائياً.", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconButton(onClick = { playing = !playing }) {
                        Icon(if (playing) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = "تشغيل/إيقاف الحركة", tint = CyanAccent)
                    }
                    Text("سرعة الحركة ${"%.2f".format(animSpeed)}x", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = animSpeed,
                        onValueChange = { animSpeed = it },
                        valueRange = 0.1f..3f,
                        modifier = Modifier.weight(1f),
                        colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                    )
                }
                if (clip != null && clip.duration > 0f) {
                    Text("الزمن داخل الحركة: ${"%.2f".format(animTime)} / ${"%.2f".format(clip.duration)} ث", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = animTime.coerceIn(0f, clip.duration),
                        onValueChange = { animTime = it; playing = false },
                        valueRange = 0f..clip.duration,
                        colors = SliderDefaults.colors(thumbColor = MintAccent, activeTrackColor = MintAccent)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("الكاميرا", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = yawDeg,
                        onValueChange = { onCameraChange(it, pitchDeg) },
                        valueRange = -180f..180f,
                        modifier = Modifier.weight(1f),
                        colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                    )
                    Text("${yawDeg.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("الميل", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = pitchDeg,
                        onValueChange = { onCameraChange(yawDeg, it) },
                        valueRange = -80f..85f,
                        modifier = Modifier.weight(1f),
                        colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                    )
                    Text("${pitchDeg.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    ToggleLabel("الهيكل العظمي", showSkeleton) { showSkeleton = it }
                    ToggleLabel("أسماء العظام", showLabels) { showLabels = it }
                    ToggleLabel("شبكي", wireframe) { wireframe = it }
                    ToggleLabel("الأرض", showGround) { showGround = it }
                }
            }
        }

        // Bones (FK) controls
        if (m != null && m.jointNodes.isNotEmpty()) {
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("العظام والمفاصل (تحريك أمامي FK يدوي)", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                    Text("اختر عظمة ثم دوّرها حول محاورها — بقية العظام تحتها تتبعها تلقائياً عبر التسلسل الهرمي. (${selectedBone?.let { m.nodeName(it) } ?: "—"})", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
                    Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        m.jointNodes.forEach { nodeIdx ->
                            FilterChip(
                                selected = selectedBone == nodeIdx,
                                onClick = {
                                    selectedBone = nodeIdx
                                    boneRx = 0f; boneRy = 0f; boneRz = 0f
                                },
                                label = { Text(m.nodeName(nodeIdx), fontSize = 10.sp) }
                            )
                        }
                    }
                    val sel = selectedBone
                    if (sel != null) {
                        BoneAxisSlider("X", boneRx, boneLimit) { v ->
                            boneRx = v
                            boneManuals = boneManuals + (sel to Quat.fromEulerDegrees(boneRx, boneRy, boneRz))
                        }
                        BoneAxisSlider("Y", boneRy, boneLimit) { v ->
                            boneRy = v
                            boneManuals = boneManuals + (sel to Quat.fromEulerDegrees(boneRx, boneRy, boneRz))
                        }
                        BoneAxisSlider("Z", boneRz, boneLimit) { v ->
                            boneRz = v
                            boneManuals = boneManuals + (sel to Quat.fromEulerDegrees(boneRx, boneRy, boneRz))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = {
                                boneRx = 0f; boneRy = 0f; boneRz = 0f
                                boneManuals = boneManuals - sel
                            }) { Text("صفّر هذه العظمة") }
                            OutlinedButton(onClick = {
                                boneRx = 0f; boneRy = 0f; boneRz = 0f
                                boneManuals = emptyMap()
                            }) { Text("صفّر كل العظام") }
                        }
                    }
                    Text("حدّ زاوية المفصل: ${boneLimit.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    Slider(
                        value = boneLimit,
                        onValueChange = { boneLimit = it },
                        valueRange = 30f..180f,
                        colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Switch(checked = secondaryOn, onCheckedChange = { secondaryOn = it })
                        Text("عظام ثانوية نابضة (Smart Bones) — وزن/تأثير اهتزاز تلقائي مع حركة الجسم", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    }
                    if (secondaryOn) {
                        Text("مرونة العظام الثانوية: ${"%.2f".format(secondaryStiffness)}", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        Slider(
                            value = secondaryStiffness,
                            onValueChange = { secondaryStiffness = it },
                            valueRange = 0f..2f,
                            colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                        )
                    }
                }
            }
        }

        // Physics controls
        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Switch(checked = physicsOn, onCheckedChange = { physicsOn = it })
                    Text("محاكاة فيزياء الجسم الصلب", style = MaterialTheme.typography.labelMedium, color = MintAccent, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, modifier = Modifier.weight(1f))
                    IconButton(onClick = {
                        val half = body.halfHeight
                        body.reset(Vec3(0f, half + 2.8f, 0f))
                        animTime = 0f
                        logs.add(0, "إعادة ضبط: إسقاط من ارتفاع 2.8م")
                        if (logs.size > 24) logs.removeAt(logs.size - 1)
                    }) { Icon(Icons.Default.Refresh, contentDescription = "إعادة ضبط", tint = CyanAccent) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("أرض مستوية", "منحدر", "مطبات").forEachIndexed { idx, label ->
                        FilterChip(selected = terrainIdx == idx, onClick = { terrainIdx = idx }, label = { Text(label) })
                    }
                }
                PhysicsSlider("الكتلة", massKg, 5f..20000f, "كغ") { massKg = it; body.massKg = it }
                PhysicsSlider("الجاذبية", gravity, 0f..25f, "م/ث²") { gravity = it }
                PhysicsSlider("الارتداد", restitution, 0f..0.9f, "") { restitution = it }
                PhysicsSlider("الاحتكاك بالأرض", friction, 0f..2f, "") { friction = it }
                if (isVehicle || m?.nodes?.any { it.name.lowercase().contains("wheel") } == true) {
                    Text("قيادة الآلية (دوّسها ثم فعّل الفيزياء):", style = MaterialTheme.typography.labelSmall, color = AmberAccent)
                    PhysicsSlider("الوقود Throttle", throttle, -1f..1f, "") { throttle = it }
                    PhysicsSlider("التوجيه Steering", steering, -1f..1f, "") { steering = it }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Switch(checked = loopSoundOn, onCheckedChange = { on ->
                            loopSoundOn = on
                            if (on) {
                                val started = viewModel.startVehicleEngineLoop(actorId, loopRate)
                                if (!started) loopSoundOn = false
                            } else {
                                viewModel.stopVehicleEngineLoop()
                            }
                        })
                        Text("صوت محرك بحلقة متكررة يتبع السرعة", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    }
                    if (loopSoundOn) {
                        Text("نغمة الحلقة (تتحدث تلقائياً مع السرعة أثناء القيادة): ${"%.2f".format(loopRate)}x", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        Slider(
                            value = loopRate,
                            onValueChange = { v ->
                                loopRate = v
                                viewModel.setVehicleEngineLoopRate(v)
                            },
                            valueRange = 0.4f..2.2f,
                            colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            val yawRad = Math.toRadians(body.yawDeg.toDouble())
                            val fwd = Vec3(sin(yawRad).toFloat(), 0f, cos(yawRad).toFloat())
                            val origin = body.pos + fwd * 1.2f + Vec3(0f, 0.3f, 0f)
                            val vel = fwd * 13f + Vec3(0f, 4.2f, 0f) + body.vel * 0.4f
                            projectiles = projectiles + BallisticProjectile(pos = origin, vel = vel, label = "صاروخ")
                            viewModel.playVehicleSoundEvent(VehicleSoundEvents.LAUNCH, actorId)
                            logs.add(0, "إطلاق صاروخ من (${"%.1f".format(origin.x)}, ${"%.1f".format(origin.z)}) بصوت الإطلاق المربوط")
                            if (logs.size > 24) logs.removeAt(logs.size - 1)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = AmberAccent, contentColor = Color(0xFF1A1207))
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Spacer(modifier = Modifier.padding(horizontal = 2.dp))
                        Text("إطلاق صاروخ (فيزياء مقذوفات)")
                    }
                    OutlinedButton(onClick = {
                        body.vel += Vec3(0f, 5.5f, 0f)
                        body.pitchVel += 140f
                        body.rollVel += 70f
                        logs.add(0, "دفعة قوية للأعلى مع دوران — جرّب صوت الارتطام")
                        if (logs.size > 24) logs.removeAt(logs.size - 1)
                    }) { Text("اقذف الجسم") }
                }
                Text(
                    "الموضع (${"%.2f".format(body.pos.x)}, ${"%.2f".format(body.pos.y)}, ${"%.2f".format(body.pos.z)}) · السرعة ${"%.2f".format(body.vel.length())} م/ث · الارتطامات ${body.impactCount}",
                    color = TextSecondary,
                    fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                    style = MaterialTheme.typography.labelSmall
                )
            }
        }

        // Event log
        if (logs.isNotEmpty()) {
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("سجل أحداث الفيزياء والأصوات", style = MaterialTheme.typography.labelMedium, color = AmberAccent, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                    logs.take(8).forEach { line ->
                        Text("• $line", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                    }
                }
            }
        }

        // Quick actor placement
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { viewModel.placeAssetOnMap(actorId) }) {
                Text("ضع هذا الأصل في مشهد الخريطة")
            }
            Text(
                "الممثل في الاستوديو: ${StudioContent.actors[actorId]?.label ?: state.dynamicActors.firstOrNull { it.id == actorId }?.label ?: actorId}",
                style = MaterialTheme.typography.labelSmall,
                color = TextSecondary,
                modifier = Modifier.align(Alignment.CenterVertically)
            )
        }
        Spacer(modifier = Modifier.height(4.dp))
        // keep compiler aware of Stop icon usage path
        if (false) Icon(Icons.Default.Stop, contentDescription = null)
        if (false) Icon(Icons.Default.Close, contentDescription = null)
    }
}

@Composable
private fun ToggleLabel(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Switch(checked = checked, onCheckedChange = onChange)
        Text(label, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(start = 2.dp))
    }
}

@Composable
private fun BoneAxisSlider(axis: String, value: Float, limit: Float, onChange: (Float) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(axis, style = MaterialTheme.typography.labelSmall, color = CyanAccent, modifier = Modifier.padding(horizontal = 4.dp))
        Slider(
            value = value.coerceIn(-limit, limit),
            onValueChange = onChange,
            valueRange = -limit..limit,
            modifier = Modifier.weight(1f),
            colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
        )
        Text("${value.roundToInt()}°", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
    }
}

@Composable
private fun PhysicsSlider(label: String, value: Float, range: ClosedFloatingPointRange<Float>, unit: String, onChange: (Float) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = TextSecondary, modifier = Modifier.padding(horizontal = 2.dp))
        Slider(
            value = value.coerceIn(range.start, range.endInclusive),
            onValueChange = onChange,
            valueRange = range,
            modifier = Modifier.weight(1f),
            colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
        )
        Text(if (unit.isEmpty()) "${"%.2f".format(value)}" else "${"%.1f".format(value)} $unit", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
    }
}

// referenced to keep sqrt import used by fit helper consumers in this file
private val _unusedSqrt: (Float) -> Float = { sqrt(it) }
