package com.example.ui.canvas

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import com.example.core.ArmedAbilityState
import com.example.core.CameraTransform
import com.example.core.Domain
import com.example.core.EntityState
import com.example.core.ExplosionState
import com.example.core.MapPack
import com.example.core.Point
import com.example.core.ProjectileState
import com.example.core.StrikeLockPhase
import com.example.core.computeLockedStrikeRadius
import com.example.core.computeTargetingLockProgress
import com.example.core.getCameraPresetById
import com.example.core.getCinematicMoodProfile
import com.example.core.parseHexColor
import com.example.data.AssetBitmapCache
import com.example.data.StudioContent
import com.example.engine.StudioEngine
import com.example.engine.lerpAngleRad
import com.example.engine.mixFloat
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TacticalBg
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

class CameraController {
    var x by mutableFloatStateOf(600f)
    var y by mutableFloatStateOf(400f)
    var zoom by mutableFloatStateOf(1f)
    var targetX = 600f
    var targetY = 400f
    var targetZoom = 1f
    var lastHandledSeq = 0
    var shakeAmp = 0f
    var manualPauseTimer = 0f

    fun fitToMap(map: MapPack, sw: Float, sh: Float, cinematic: Boolean) {
        x = map.width / 2f
        y = map.height / 2f
        targetX = x
        targetY = y
        val z = CameraTransform.computeSafeFitZoom(map.width, map.height, sw, sh, cinematic)
        zoom = z
        targetZoom = z
        manualPauseTimer = 0f
    }

    fun focusOn(pt: Point, zoomVal: Float, map: MapPack, sw: Float, sh: Float, cinematic: Boolean, bearing: Float, tilt: Float) {
        val clamped = CameraTransform.clampCameraState(pt.x, pt.y, zoomVal, map.width, map.height, sw, sh, cinematic, bearing, tilt)
        targetX = clamped.x
        targetY = clamped.y
        targetZoom = clamped.zoom
    }
}

@Composable
fun TacticalMapCanvas(
    engine: StudioEngine,
    map: MapPack,
    camera: CameraController,
    isPlaying: Boolean,
    simSpeed: Float,
    unitScale: Float,
    showAnchors: Boolean,
    cinematicEnabled: Boolean,
    cinematicPresetId: String,
    cameraBearingDeg: Float,
    cameraTiltDeg: Float,
    selectedEntityId: String?,
    placingActorId: String?,
    armedAbility: ArmedAbilityState?,
    onMapTap: (Point) -> Unit,
    onMapLockedStrike: (Point, Float) -> Unit,
    onCameraZoomChanged: (Float) -> Unit,
    onBearingTiltChanged: (Float, Float) -> Unit,
    onLockStateChanged: (StrikeLockPhase, Float) -> Unit,
    onHudPulse: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var mapBitmap by remember(map.id) { mutableStateOf<ImageBitmap?>(null) }
    var viewW by remember { mutableFloatStateOf(1f) }
    var viewH by remember { mutableFloatStateOf(1f) }
    var frameCounter by remember { mutableIntStateOf(0) }
    var renderAlpha by remember { mutableFloatStateOf(1f) }
    var visualTime by remember { mutableFloatStateOf(0f) }

    var lockWorldPt by remember { mutableStateOf<Point?>(null) }
    var lockPhase by remember { mutableStateOf(StrikeLockPhase.IDLE) }
    var lockProgress by remember { mutableFloatStateOf(0f) }

    val curPlaying by rememberUpdatedState(isPlaying)
    val curSpeed by rememberUpdatedState(simSpeed)
    val curCinematic by rememberUpdatedState(cinematicEnabled)
    val curPresetId by rememberUpdatedState(cinematicPresetId)
    val curBearing by rememberUpdatedState(cameraBearingDeg)
    val curTilt by rememberUpdatedState(cameraTiltDeg)
    val curArmed by rememberUpdatedState(armedAbility)
    val curMap by rememberUpdatedState(map)
    val curOnMapTap by rememberUpdatedState(onMapTap)
    val curOnLocked by rememberUpdatedState(onMapLockedStrike)
    val curOnZoom by rememberUpdatedState(onCameraZoomChanged)
    val curOnBT by rememberUpdatedState(onBearingTiltChanged)
    val curOnLock by rememberUpdatedState(onLockStateChanged)
    val curOnHud by rememberUpdatedState(onHudPulse)

    LaunchedEffect(map.bgAssetPath) {
        mapBitmap = map.bgAssetPath?.let { AssetBitmapCache.load(context, it) }
    }

    LaunchedEffect(map.id, viewW, viewH) {
        if (viewW > 10f && viewH > 10f) {
            camera.fitToMap(map, viewW, viewH, cinematicEnabled)
            camera.lastHandledSeq = engine.cameraTarget?.seq ?: 0
            curOnZoom(camera.zoom)
        }
    }

    // 60/120Hz visual frame loop driving fixed 60 TPS accumulator
    LaunchedEffect(engine) {
        var lastNanos = 0L
        var accumulator = 0f
        var hudTimer = 0f
        while (true) {
            withFrameNanos { nanos ->
                if (lastNanos == 0L) lastNanos = nanos
                val rawDt = ((nanos - lastNanos) / 1_000_000_000f).coerceIn(0f, 0.05f)
                lastNanos = nanos
                visualTime += rawDt

                if (curPlaying) {
                    accumulator += rawDt * curSpeed
                    var steps = 0
                    while (accumulator >= StudioEngine.DT && steps < 4) {
                        engine.stepSimulation()
                        accumulator -= StudioEngine.DT
                        steps++
                    }
                    renderAlpha = (accumulator / StudioEngine.DT).coerceIn(0f, 1f)
                } else {
                    renderAlpha = 1f
                }

                // Consume explosion shake impulse
                val preset = getCameraPresetById(curPresetId)
                val impulse = engine.consumeCameraShakeImpulse()
                if (impulse > 0f) {
                    camera.shakeAmp = max(camera.shakeAmp, impulse * 9f * preset.settings.shakeIntensity)
                }
                camera.shakeAmp = max(0f, camera.shakeAmp - rawDt * 22f)
                if (camera.manualPauseTimer > 0f) {
                    camera.manualPauseTimer = max(0f, camera.manualPauseTimer - rawDt)
                }

                // Apply scenario camera targets
                val camTarget = engine.cameraTarget
                if (camTarget != null && camTarget.seq != camera.lastHandledSeq && viewW > 10f) {
                    camera.lastHandledSeq = camTarget.seq
                    val fitZoom = CameraTransform.computeSafeFitZoom(curMap.width, curMap.height, viewW, viewH, curCinematic)
                    val z = if (curMap.isWorldLevel) max(fitZoom, camTarget.zoom * fitZoom * 0.85f) else max(fitZoom, camTarget.zoom)
                    camera.focusOn(Point(camTarget.x, camTarget.y), z, curMap, viewW, viewH, curCinematic, curBearing, curTilt)
                } else if (curCinematic && curPlaying && camera.manualPauseTimer <= 0f && viewW > 10f) {
                    val activeProj = engine.projectiles.firstOrNull { it.delaySec <= 0f }
                    val focus = activeProj?.let { Point(it.x, it.y) } ?: engine.lastActionPoint
                    if (focus != null) {
                        val fitZoom = CameraTransform.computeSafeFitZoom(curMap.width, curMap.height, viewW, viewH, true)
                        val desiredZoom = (fitZoom * preset.settings.defaultZoom).coerceIn(
                            fitZoom * preset.settings.minZoomMul,
                            fitZoom * preset.settings.maxZoomMul
                        )
                        camera.focusOn(focus, desiredZoom, curMap, viewW, viewH, true, curBearing, curTilt)
                    }
                }

                // Smoothly lerp camera
                val posLerp = (1f - kotlin.math.exp(-preset.settings.posSmoothing * rawDt)).coerceIn(0.04f, 0.45f)
                val zoomLerp = (1f - kotlin.math.exp(-preset.settings.zoomSmoothing * rawDt)).coerceIn(0.04f, 0.45f)
                camera.x = mixFloat(camera.x, camera.targetX, posLerp)
                camera.y = mixFloat(camera.y, camera.targetY, posLerp)
                camera.zoom = mixFloat(camera.zoom, camera.targetZoom, zoomLerp)

                // Throttled HUD state push (~10Hz)
                hudTimer += rawDt
                if (hudTimer >= 0.10f) {
                    hudTimer = 0f
                    curOnHud()
                    curOnZoom(camera.zoom)
                }
                frameCounter++
            }
        }
    }

    val textPaint = remember {
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 24f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
    }

    val mood = getCinematicMoodProfile(cinematicPresetId)

    Canvas(
        modifier = modifier
            .fillMaxSize()
            .onSizeChanged {
                viewW = it.width.toFloat().coerceAtLeast(1f)
                viewH = it.height.toFloat().coerceAtLeast(1f)
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val downTime = System.currentTimeMillis()
                    var totalDrag = 0f
                    var multiTouch = false
                    var lastWorldHold = CameraTransform.unprojectScreenToWorld(
                        down.position.x, down.position.y,
                        camera.x, camera.y, camera.zoom,
                        viewW, viewH, curCinematic, curBearing, curTilt
                    )
                    var firedLock = false

                    do {
                        val event = awaitPointerEvent()
                        val pressed = event.changes.count { it.pressed }
                        if (pressed >= 2) {
                            multiTouch = true
                            lockPhase = StrikeLockPhase.IDLE
                            lockProgress = 0f
                            lockWorldPt = null
                            curOnLock(StrikeLockPhase.IDLE, 0f)
                            val zoomChange = event.calculateZoom()
                            val panChange = event.calculatePan()
                            if (abs(zoomChange - 1f) > 0.004f) {
                                val nextZoom = camera.targetZoom * zoomChange
                                val cl = CameraTransform.clampCameraState(
                                    camera.targetX, camera.targetY, nextZoom,
                                    curMap.width, curMap.height, viewW, viewH,
                                    curCinematic, curBearing, curTilt
                                )
                                camera.targetZoom = cl.zoom
                                camera.zoom = cl.zoom
                                camera.manualPauseTimer = 4f
                            }
                            if (abs(panChange.y) > 2f && abs(zoomChange - 1f) < 0.03f) {
                                val nextTilt = CameraTransform.clampTiltDeg(curTilt - panChange.y * 0.14f)
                                curOnBT(curBearing, nextTilt)
                            }
                            event.changes.forEach { if (it.positionChanged()) it.consume() }
                        } else if (pressed == 1) {
                            val ch = event.changes.first()
                            val delta = ch.position - ch.previousPosition
                            totalDrag += hypot(delta.x, delta.y)

                            if (curArmed != null && totalDrag < 18f && !multiTouch) {
                                val holdMs = System.currentTimeMillis() - downTime
                                val (ph, pr) = computeTargetingLockProgress(holdMs)
                                lockPhase = ph
                                lockProgress = pr
                                lastWorldHold = CameraTransform.unprojectScreenToWorld(
                                    ch.position.x, ch.position.y,
                                    camera.x, camera.y, camera.zoom,
                                    viewW, viewH, curCinematic, curBearing, curTilt
                                )
                                lockWorldPt = if (ph != StrikeLockPhase.IDLE) lastWorldHold else null
                                curOnLock(ph, pr)
                            } else if (totalDrag >= 12f) {
                                val worldDelta = CameraTransform.unprojectScreenDeltaToWorld(
                                    -delta.x, -delta.y, camera.zoom, curBearing, curTilt
                                )
                                val cl = CameraTransform.clampCameraState(
                                    camera.targetX + worldDelta.x, camera.targetY + worldDelta.y,
                                    camera.targetZoom, curMap.width, curMap.height,
                                    viewW, viewH, curCinematic, curBearing, curTilt
                                )
                                camera.targetX = cl.x
                                camera.targetY = cl.y
                                camera.x = cl.x
                                camera.y = cl.y
                                camera.manualPauseTimer = 4f
                                ch.consume()
                            }
                        }
                    } while (event.changes.any { it.pressed })

                    if (!multiTouch && totalDrag < 18f) {
                        val upWorld = CameraTransform.unprojectScreenToWorld(
                            down.position.x, down.position.y,
                            camera.x, camera.y, camera.zoom,
                            viewW, viewH, curCinematic, curBearing, curTilt
                        )
                        val armed = curArmed
                        if (armed != null && lockPhase == StrikeLockPhase.LOCKED && !firedLock) {
                            firedLock = true
                            curOnLocked(lastWorldHold, computeLockedStrikeRadius(armed.radius, StrikeLockPhase.LOCKED))
                        } else {
                            curOnMapTap(upWorld)
                        }
                    }
                    lockPhase = StrikeLockPhase.IDLE
                    lockProgress = 0f
                    lockWorldPt = null
                    curOnLock(StrikeLockPhase.IDLE, 0f)
                }
            }
    ) {
        // Touch frameCounter so Canvas invalidates at 60/120Hz
        val _tick = frameCounter
        val alpha = renderAlpha
        val sw = size.width
        val sh = size.height

        drawRect(TacticalBg)

        val frame = CameraTransform.getSafeViewportFrame(sw, sh, cinematicEnabled)
        val swayX = if (cinematicEnabled) sin(visualTime * mood.handheldSwayFreq) * mood.handheldSwayAmp else 0f
        val swayY = if (cinematicEnabled) cos(visualTime * mood.handheldSwayFreq * 0.78f) * mood.handheldSwayAmp else 0f
        val shakeX = if (camera.shakeAmp > 0.1f) (Random.nextFloat() * 2f - 1f) * camera.shakeAmp else 0f
        val shakeY = if (camera.shakeAmp > 0.1f) (Random.nextFloat() * 2f - 1f) * camera.shakeAmp else 0f
        val scaleY = CameraTransform.tiltToScaleYRatio(cameraTiltDeg)
        val breathMul = if (cinematicEnabled) 1f + sin(visualTime * 0.9f) * mood.zoomBreathAmp else 1f
        val z = camera.zoom * breathMul

        translate(frame.centerX + swayX + shakeX, frame.centerY + swayY + shakeY) {
            scale(scaleX = 1f, scaleY = scaleY, pivot = Offset.Zero) {
                rotate(degrees = cameraBearingDeg, pivot = Offset.Zero) {
                    scale(scaleX = z, scaleY = z, pivot = Offset.Zero) {
                        translate(-camera.x, -camera.y) {
                            // 1. Map background
                            drawMapBackground(map, mapBitmap, visualTime)

                            // 2. Highlighted zones
                            drawMapZones(engine, map, alpha)

                            // 3. Map grid subtle overlay
                            drawTacticalGrid(map)

                            // 4. Craters
                            for (c in engine.craters) {
                                val life = mixFloat(c.prevLife, c.life, alpha)
                                val a = (life / c.maxLife).coerceIn(0f, 1f) * 0.65f
                                drawCircle(Color(0xFF0A0F14).copy(alpha = a), radius = c.radius, center = Offset(c.x, c.y))
                                drawCircle(Color(0xFF334155).copy(alpha = a * 0.55f), radius = c.radius * 0.62f, center = Offset(c.x, c.y))
                            }

                            // 5. Drawn arrows
                            for (ar in engine.arrows.values) {
                                val p = mixFloat(ar.prevProgress, ar.progress, alpha).coerceIn(0f, 1f)
                                val ex = mixFloat(ar.from.x, ar.to.x, p)
                                val ey = mixFloat(ar.from.y, ar.to.y, p)
                                val col = parseHexColor(ar.colorHex, AmberAccent)
                                val pathEff = if (ar.dashed) PathEffect.dashPathEffect(floatArrayOf(18f, 12f), -visualTime * 35f) else null
                                drawLine(col.copy(alpha = 0.9f), Offset(ar.from.x, ar.from.y), Offset(ex, ey), strokeWidth = 5f / z.coerceAtLeast(0.5f), cap = StrokeCap.Round, pathEffect = pathEff)
                                if (p > 0.1f) {
                                    val ang = atan2(ar.to.y - ar.from.y, ar.to.x - ar.from.x)
                                    val headLen = 18f
                                    drawLine(col, Offset(ex, ey), Offset(ex - cos(ang - 0.5f) * headLen, ey - sin(ang - 0.5f) * headLen), strokeWidth = 4.5f / z.coerceAtLeast(0.5f), cap = StrokeCap.Round)
                                    drawLine(col, Offset(ex, ey), Offset(ex - cos(ang + 0.5f) * headLen, ey - sin(ang + 0.5f) * headLen), strokeWidth = 4.5f / z.coerceAtLeast(0.5f), cap = StrokeCap.Round)
                                }
                            }

                            // 6. Pulses
                            for (pl in engine.pulses) {
                                val p = mixFloat(pl.prevProgress, pl.progress, alpha).coerceIn(0f, 1f)
                                val r = pl.maxRadius * p
                                val col = parseHexColor(pl.colorHex, CyanAccent)
                                drawCircle(col.copy(alpha = (1f - p) * 0.8f), radius = r, center = Offset(pl.x, pl.y), style = Stroke(width = 3.5f / z.coerceAtLeast(0.5f)))
                            }

                            // 7. Movement path line for selected entity
                            selectedEntityId?.let { selId ->
                                engine.entities[selId]?.let { sel ->
                                    if (sel.path.isNotEmpty()) {
                                        var prev = Offset(mixFloat(sel.prevX, sel.x, alpha), mixFloat(sel.prevY, sel.y, alpha))
                                        for (wp in sel.path) {
                                            val nxt = Offset(wp.x, wp.y)
                                            drawLine(CyanAccent.copy(alpha = 0.72f), prev, nxt, strokeWidth = 3f / z.coerceAtLeast(0.5f), pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 9f)))
                                            prev = nxt
                                        }
                                        val last = sel.path.last()
                                        drawCircle(CyanAccent, radius = 6f, center = Offset(last.x, last.y))
                                    }
                                }
                            }

                            // 8. Anchors
                            if (showAnchors) {
                                for (anc in map.anchors.values) {
                                    drawCircle(AmberAccent.copy(alpha = 0.85f), radius = 6f / z.coerceAtLeast(0.5f), center = Offset(anc.x, anc.y))
                                    drawCircle(Color(0xFF0C1214), radius = 2.6f / z.coerceAtLeast(0.5f), center = Offset(anc.x, anc.y))
                                    drawIntoCanvas { canvas ->
                                        textPaint.textSize = (18f / z.coerceAtLeast(0.6f)).coerceIn(11f, 24f)
                                        textPaint.color = AmberAccent.toArgb()
                                        canvas.nativeCanvas.drawText(anc.label, anc.x, anc.y - 10f / z.coerceAtLeast(0.6f), textPaint)
                                    }
                                }
                            }

                            // 9. Entities (ground/sea first, air last)
                            val groundEntities = engine.entities.values.filter { it.domain != Domain.AIR }
                            val airEntities = engine.entities.values.filter { it.domain == Domain.AIR }
                            for (e in groundEntities) {
                                drawEntity(e, alpha, map.unitScaleMultiplier * unitScale, e.id == selectedEntityId, visualTime, z)
                            }
                            for (e in airEntities) {
                                drawEntity(e, alpha, map.unitScaleMultiplier * unitScale, e.id == selectedEntityId, visualTime, z)
                            }

                            // 10. Muzzle flashes
                            for (m in engine.muzzleFlashes) {
                                val p = mixFloat(m.prevProgress, m.progress, alpha).coerceIn(0f, 1f)
                                val col = parseHexColor(m.colorHex, AmberAccent)
                                val r = (1f - p) * (if (m.kind == "catapult") 36f else 18f)
                                drawCircle(col.copy(alpha = (1f - p) * 0.9f), radius = r, center = Offset(m.x + cos(m.angle) * 14f, m.y + sin(m.angle) * 14f))
                            }

                            // 11. Projectiles
                            for (proj in engine.projectiles) {
                                if (proj.delaySec > 0f) continue
                                drawProjectile(proj, alpha, z)
                            }

                            // 12. Explosions
                            for (ex in engine.explosions) {
                                drawExplosion(ex, alpha, z)
                            }

                            // 13. Targeting lock reticle
                            val lockPt = lockWorldPt
                            val armed = armedAbility
                            if (lockPt != null && armed != null && lockPhase != StrikeLockPhase.IDLE) {
                                val baseR = armed.radius
                                val lockR = computeLockedStrikeRadius(baseR, lockPhase)
                                val ringCol = if (lockPhase == StrikeLockPhase.LOCKED) RedAlert else AmberAccent
                                drawCircle(ringCol.copy(alpha = 0.2f), radius = lockR, center = Offset(lockPt.x, lockPt.y))
                                drawCircle(ringCol, radius = lockR * (1.25f - 0.25f * lockProgress), center = Offset(lockPt.x, lockPt.y), style = Stroke(3.5f / z.coerceAtLeast(0.5f)))
                                drawLine(ringCol, Offset(lockPt.x - lockR * 0.6f, lockPt.y), Offset(lockPt.x + lockR * 0.6f, lockPt.y), strokeWidth = 2f / z.coerceAtLeast(0.5f))
                                drawLine(ringCol, Offset(lockPt.x, lockPt.y - lockR * 0.6f), Offset(lockPt.x, lockPt.y + lockR * 0.6f), strokeWidth = 2f / z.coerceAtLeast(0.5f))
                            }

                            // 14. Callouts
                            for (co in engine.callouts.values) {
                                val pos = engine.resolveRef(co.target, null) ?: continue
                                val col = parseHexColor(co.colorHex, CyanAccent)
                                val ly = pos.y - 44f
                                drawLine(col.copy(alpha = 0.8f), Offset(pos.x, pos.y - 12f), Offset(pos.x, ly + 8f), strokeWidth = 2f / z.coerceAtLeast(0.6f))
                                drawIntoCanvas { canvas ->
                                    textPaint.textSize = (18f / z.coerceAtLeast(0.65f)).coerceIn(12f, 24f)
                                    val tw = textPaint.measureText(co.text) + 24f
                                    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color(0xD90C1214).toArgb() }
                                    val bdPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                                        color = col.toArgb()
                                        style = Paint.Style.STROKE
                                        strokeWidth = 2.5f
                                    }
                                    canvas.nativeCanvas.drawRoundRect(pos.x - tw / 2f, ly - 24f, pos.x + tw / 2f, ly + 8f, 8f, 8f, bgPaint)
                                    canvas.nativeCanvas.drawRoundRect(pos.x - tw / 2f, ly - 24f, pos.x + tw / 2f, ly + 8f, 8f, 8f, bdPaint)
                                    textPaint.color = Color.White.toArgb()
                                    canvas.nativeCanvas.drawText(co.text, pos.x, ly - 2f, textPaint)
                                }
                            }
                        }
                    }
                }
            }
        }

        // Cinematic color tint & vignette overlay
        if (cinematicEnabled) {
            if (mood.tintAlpha > 0f) {
                drawRect(mood.tintColor.copy(alpha = mood.tintAlpha))
            }
            drawRect(
                brush = Brush.radialGradient(
                    colors = listOf(Color.Transparent, mood.vignetteColor.copy(alpha = mood.vignetteAlpha)),
                    center = Offset(sw / 2f, sh / 2f),
                    radius = max(sw, sh) * 0.72f
                )
            )
            val barH = frame.topInset.coerceAtMost(sh * 0.08f)
            if (barH > 1f) {
                drawRect(Color.Black.copy(alpha = 0.85f), Offset.Zero, Size(sw, barH))
                drawRect(Color.Black.copy(alpha = 0.85f), Offset(0f, sh - barH), Size(sw, barH))
                drawLine(mood.borderHairlineColor.copy(alpha = mood.borderHairlineAlpha), Offset(0f, barH), Offset(sw, barH), strokeWidth = 1.5f)
                drawLine(mood.borderHairlineColor.copy(alpha = mood.borderHairlineAlpha), Offset(0f, sh - barH), Offset(sw, sh - barH), strokeWidth = 1.5f)
            }
        }

        // Subtle placing crosshair hint border
        if (placingActorId != null) {
            drawRect(CyanAccent.copy(alpha = 0.35f), style = Stroke(width = 6f))
        } else if (armedAbility != null) {
            drawRect(RedAlert.copy(alpha = 0.42f), style = Stroke(width = 6f))
        }
    }
}

private fun DrawScope.drawMapBackground(map: MapPack, bmp: ImageBitmap?, visualTime: Float) {
    if (bmp != null) {
        drawImage(
            image = bmp,
            dstOffset = IntOffset.Zero,
            dstSize = IntSize(map.width.roundToInt(), map.height.roundToInt())
        )
        return
    }
    when (map.vectorMapStyle) {
        "strait" -> {
            drawRect(Color(0xFF0C2233), Offset.Zero, Size(map.width, map.height))
            // Landmass silhouettes matching strait navGrid
            val northLand = Path().apply {
                moveTo(0f, 0f); lineTo(map.width, 0f); lineTo(map.width, 255f)
                lineTo(780f, 255f); lineTo(780f, 465f); lineTo(385f, 465f)
                lineTo(385f, 325f); lineTo(0f, 325f); close()
            }
            val southLand = Path().apply {
                moveTo(0f, 700f); lineTo(385f, 645f); lineTo(820f, 645f)
                lineTo(860f, 800f); lineTo(0f, 800f); close()
            }
            drawPath(northLand, Color(0xFF28353B))
            drawPath(northLand, Color(0xFF47616D), style = Stroke(3f))
            drawPath(southLand, Color(0xFF263338))
            drawPath(southLand, Color(0xFF47616D), style = Stroke(3f))
            // Subtle water wave lines
            val waveShift = (visualTime * 12f) % 80f
            for (y in 490..620 step 40) {
                drawLine(CyanAccent.copy(alpha = 0.08f), Offset(380f + waveShift, y.toFloat()), Offset(740f + waveShift, y.toFloat()), strokeWidth = 2f)
            }
        }
        "valley" -> {
            drawRect(Color(0xFF263128), Offset.Zero, Size(map.width, map.height))
            // River
            drawRect(Color(0xFF0F3548), Offset(540f, 0f), Size(100f, map.height))
            // Bridge
            drawRect(Color(0xFF5A5346), Offset(530f, 350f), Size(120f, 80f))
            drawRect(AmberAccent.copy(alpha = 0.6f), Offset(530f, 350f), Size(120f, 80f), style = Stroke(3f))
            // Mountain obstacle block
            drawRect(Color(0xFF3E3B35), Offset(760f, 100f), Size(100f, 180f))
            drawRect(Color(0xFF6B655B), Offset(760f, 100f), Size(100f, 180f), style = Stroke(3f))
            // Tactical roads
            drawLine(Color(0xFF4B5546), Offset(180f, 400f), Offset(980f, 490f), strokeWidth = 10f)
            drawLine(Color(0xFF4B5546), Offset(180f, 400f), Offset(450f, 230f), strokeWidth = 6f)
        }
        else -> {
            drawRect(Color(0xFF0D1B2A), Offset.Zero, Size(map.width, map.height))
        }
    }
}

private fun DrawScope.drawTacticalGrid(map: MapPack) {
    val step = 120f
    val col = Color(0xFF63C7D6).copy(alpha = 0.06f)
    var x = 0f
    while (x <= map.width) {
        drawLine(col, Offset(x, 0f), Offset(x, map.height), strokeWidth = 1f)
        x += step
    }
    var y = 0f
    while (y <= map.height) {
        drawLine(col, Offset(0f, y), Offset(map.width, y), strokeWidth = 1f)
        y += step
    }
}

private fun DrawScope.drawMapZones(engine: StudioEngine, map: MapPack, alpha: Float) {
    for (z in engine.zones.values) {
        val op = mixFloat(z.prevOpacity, z.opacity, alpha)
        if (op <= 0.01f) continue
        val def = map.zones[z.id] ?: continue
        if (def.polygon.size < 3) continue
        val p = Path().apply {
            moveTo(def.polygon[0].x, def.polygon[0].y)
            for (i in 1 until def.polygon.size) lineTo(def.polygon[i].x, def.polygon[i].y)
            close()
        }
        val col = parseHexColor(z.colorHex, CyanAccent)
        drawPath(p, col.copy(alpha = op))
        drawPath(p, col.copy(alpha = min(1f, op * 2.2f)), style = Stroke(3f))
    }
}

private fun DrawScope.drawEntity(
    e: EntityState,
    alpha: Float,
    globalScale: Float,
    selected: Boolean,
    visualTime: Float,
    camZoom: Float
) {
    val x = mixFloat(e.prevX, e.x, alpha)
    val y = mixFloat(e.prevY, e.y, alpha)
    val ang = lerpAngleRad(e.prevAngle, e.angle, alpha)
    val alt = mixFloat(e.prevAltitude, e.altitude, alpha)
    val build = mixFloat(e.prevBuildProgress, e.buildProgress, alpha)
    val sz = e.scale * e.scaleMul * globalScale

    // Ground/altitude shadow
    drawCircle(
        color = Color.Black.copy(alpha = if (e.domain == Domain.AIR) 0.24f else 0.34f),
        radius = sz * 0.44f,
        center = Offset(x + alt * 0.42f, y + alt * 0.55f + 4f)
    )

    val drawY = y - alt * 0.85f

    // Faction ring
    val ringR = sz * 0.56f
    drawCircle(
        color = e.faction.color.copy(alpha = if (selected) 0.95f else 0.45f),
        radius = ringR,
        center = Offset(x, drawY),
        style = Stroke(width = (if (selected) 4f else 2f) / camZoom.coerceAtLeast(0.55f))
    )
    if (selected) {
        val pulseR = ringR * (1.12f + sin(visualTime * 6f) * 0.08f)
        drawCircle(CyanAccent.copy(alpha = 0.65f), radius = pulseR, center = Offset(x, drawY), style = Stroke(2f / camZoom.coerceAtLeast(0.55f)))
    }

    translate(x, drawY) {
        rotate(degrees = (ang * 180f / PI.toFloat()), pivot = Offset.Zero) {
            translate(-sz / 2f + sz / 2f, 0f) {
                drawMilitaryUnit(
                    actorId = e.actorId,
                    faction = e.faction,
                    sizePx = sz,
                    style = UnitRenderStyle(
                        recoil = (e.fireAnimTimer * 2f).coerceIn(0f, 1f),
                        animPhase = visualTime
                    )
                )
            }
        }
    }

    // Build progress ring
    if (build < 0.99f) {
        drawArc(
            color = AmberAccent,
            startAngle = -90f,
            sweepAngle = 360f * build,
            useCenter = false,
            topLeft = Offset(x - ringR, drawY - ringR),
            size = Size(ringR * 2f, ringR * 2f),
            style = Stroke(width = 4f / camZoom.coerceAtLeast(0.55f))
        )
    }

    // HP bar if damaged
    if (e.hp < e.maxHp * 0.99f) {
        val bw = sz * 0.85f
        val bh = 5f / camZoom.coerceAtLeast(0.55f)
        val frac = (e.hp / e.maxHp).coerceIn(0f, 1f)
        drawRect(Color(0xCC000000), Offset(x - bw / 2f, drawY - ringR - 10f), Size(bw, bh))
        drawRect(if (frac > 0.45f) Color(0xFF10B981) else RedAlert, Offset(x - bw / 2f, drawY - ringR - 10f), Size(bw * frac, bh))
    }
}

private fun DrawScope.drawProjectile(p: ProjectileState, alpha: Float, camZoom: Float) {
    val x = mixFloat(p.prevX, p.x, alpha)
    val y = mixFloat(p.prevY, p.y, alpha)
    val alt = mixFloat(p.prevAltitude, p.altitude, alpha)
    val col = parseHexColor(p.colorHex, AmberAccent)
    val ang = atan2(p.targetY - p.startY, p.targetX - p.startX)

    // Shadow on ground
    if (alt > 4f) {
        drawCircle(Color.Black.copy(alpha = 0.25f), radius = 5f, center = Offset(x, y))
    }

    val py = y - alt
    val tailLen = when (p.mode) {
        "bullet" -> 22f
        "missile", "interceptor" -> 42f
        "artillery" -> 28f
        else -> 24f
    }
    drawLine(
        color = col.copy(alpha = 0.85f),
        start = Offset(x - cos(ang) * tailLen, py - sin(ang) * tailLen * 0.6f),
        end = Offset(x, py),
        strokeWidth = (if (p.mode == "bullet") 3.5f else 5.5f) / camZoom.coerceAtLeast(0.55f),
        cap = StrokeCap.Round
    )
    if (p.mode == "bomb" && p.sourceKind != null) {
        // Draw launched F/A-18 jet silhouette
        translate(x, py) {
            rotate(ang * 180f / PI.toFloat(), pivot = Offset.Zero) {
                val j = Path().apply {
                    moveTo(16f, 0f)
                    lineTo(-6f, -14f); lineTo(-14f, -6f); lineTo(-10f, 0f)
                    lineTo(-14f, 6f); lineTo(-6f, 14f); close()
                }
                drawPath(j, Color(0xFFE2E8F0))
                drawPath(j, p.faction.color, style = Stroke(2f))
            }
        }
    } else {
        drawCircle(Color.White, radius = (if (p.mode == "bullet") 3f else 5f) / camZoom.coerceAtLeast(0.55f), center = Offset(x, py))
    }
}

private fun DrawScope.drawExplosion(ex: ExplosionState, alpha: Float, camZoom: Float) {
    val p = mixFloat(ex.prevProgress, ex.progress, alpha).coerceIn(0f, 1f)
    val profile = ex.explosionProfileId?.let { StudioContent.explosionProfiles[it] }
    val coreCol = parseHexColor(profile?.coreColorHex, Color(0xFFFEF08A))
    val ringCol = parseHexColor(profile?.ringColorHex ?: ex.colorHex, AmberAccent)
    val sparkCol = parseHexColor(profile?.sparkColorHex, Color(0xFFFDE047))
    val fade = (1f - p).coerceIn(0f, 1f)
    val r = ex.maxRadius * (0.25f + 0.85f * (1f - (1f - p) * (1f - p)))

    // Core glow
    drawCircle(
        brush = Brush.radialGradient(
            colors = listOf(coreCol.copy(alpha = fade * 0.9f), ringCol.copy(alpha = fade * 0.45f), Color.Transparent),
            center = Offset(ex.x, ex.y),
            radius = max(4f, r)
        ),
        radius = max(4f, r),
        center = Offset(ex.x, ex.y)
    )

    // Shockwave rings
    val rings = max(1, profile?.shockwaveRings ?: 2)
    for (i in 0 until rings) {
        val rp = (p - i * 0.12f).coerceIn(0f, 1f)
        if (rp <= 0f) continue
        val rc = if (ex.surface == "water") Color(0xFFBAE6FD) else ringCol
        drawCircle(
            color = rc.copy(alpha = (1f - rp) * 0.72f),
            radius = ex.maxRadius * rp * (1.0f + i * 0.12f),
            center = Offset(ex.x, ex.y),
            style = Stroke(width = (3.5f - i * 0.6f).coerceAtLeast(1.2f) / camZoom.coerceAtLeast(0.55f))
        )
    }

    // Shrapnel rays
    val rays = profile?.shrapnelRayCount ?: 10
    for (i in 0 until rays) {
        val a = (i.toFloat() / rays) * 2f * PI.toFloat() + (ex.id.hashCode() % 7) * 0.2f
        val d0 = r * 0.35f
        val d1 = r * (0.75f + (i % 3) * 0.14f)
        drawLine(
            color = sparkCol.copy(alpha = fade * 0.85f),
            start = Offset(ex.x + cos(a) * d0, ex.y + sin(a) * d0),
            end = Offset(ex.x + cos(a) * d1, ex.y + sin(a) * d1),
            strokeWidth = 2.2f / camZoom.coerceAtLeast(0.55f),
            cap = StrokeCap.Round
        )
    }
}
