package com.example.core

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

const val MAX_TILT_DEG = 52f

data class SafeViewportFrame(
    val screenWidth: Float,
    val screenHeight: Float,
    val topInset: Float,
    val bottomInset: Float,
    val safeWidth: Float,
    val safeHeight: Float,
    val centerX: Float,
    val centerY: Float
)

data class ClampedCameraState(
    val x: Float,
    val y: Float,
    val zoom: Float
)

data class CameraAnglePreset(
    val id: String,
    val label: String,
    val bearingDeg: Float,
    val tiltDeg: Float
)

val CAMERA_ANGLE_PRESETS = listOf(
    CameraAnglePreset("top", "علوية 0°", 0f, 0f),
    CameraAnglePreset("tactical", "تكتيكية 35°", 0f, 35f),
    CameraAnglePreset("dramatic", "درامية 48°", -24f, 48f),
    CameraAnglePreset("east", "يمين +35°", 35f, 32f),
    CameraAnglePreset("west", "يسار -35°", -35f, 32f)
)

object CameraTransform {
    fun normalizeAngleDeg(deg: Float): Float {
        if (!deg.isFinite()) return 0f
        var wrapped = ((deg + 180f) % 360f + 360f) % 360f - 180f
        if (wrapped == -180f) wrapped = 180f
        return if (wrapped == -0f) 0f else wrapped
    }

    fun shortestAngleDiffDeg(targetDeg: Float, currentDeg: Float): Float =
        normalizeAngleDeg(targetDeg - currentDeg)

    fun clampTiltDeg(deg: Float): Float =
        if (!deg.isFinite()) 0f else deg.coerceIn(0f, MAX_TILT_DEG)

    fun tiltToScaleYRatio(tiltDeg: Float): Float {
        val rad = clampTiltDeg(tiltDeg) * (PI.toFloat() / 180f)
        return max(0.55f, cos(rad))
    }

    fun getSafeViewportFrame(
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean
    ): SafeViewportFrame {
        val sw = max(1f, screenWidth)
        val sh = max(1f, screenHeight)
        val topInset = if (cinematicEnabled) min(120f, sh * 0.10f) else 0f
        val bottomInset = if (cinematicEnabled) min(140f, sh * 0.12f) else 0f
        val safeHeight = max(1f, sh - topInset - bottomInset)
        return SafeViewportFrame(
            screenWidth = sw,
            screenHeight = sh,
            topInset = topInset,
            bottomInset = bottomInset,
            safeWidth = sw,
            safeHeight = safeHeight,
            centerX = sw / 2f,
            centerY = topInset + safeHeight / 2f
        )
    }

    fun computeSafeFitZoom(
        mapWidth: Float,
        mapHeight: Float,
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean
    ): Float {
        val mw = max(1f, mapWidth)
        val mh = max(1f, mapHeight)
        val frame = getSafeViewportFrame(screenWidth, screenHeight, cinematicEnabled)
        val fillRatio = if (cinematicEnabled) 0.96f else 0.94f
        return min(frame.safeWidth / mw, frame.safeHeight / mh) * fillRatio
    }

    fun getMinAllowedZoom(
        mapWidth: Float,
        mapHeight: Float,
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean
    ): Float = max(0.08f, computeSafeFitZoom(mapWidth, mapHeight, screenWidth, screenHeight, cinematicEnabled) * 0.92f)

    fun clampCameraState(
        targetX: Float,
        targetY: Float,
        targetZoom: Float,
        mapWidth: Float,
        mapHeight: Float,
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean,
        bearingDeg: Float = 0f,
        tiltDeg: Float = 0f
    ): ClampedCameraState {
        val mw = max(1f, mapWidth)
        val mh = max(1f, mapHeight)
        val frame = getSafeViewportFrame(screenWidth, screenHeight, cinematicEnabled)
        val minZoom = getMinAllowedZoom(mw, mh, frame.screenWidth, frame.screenHeight, cinematicEnabled)
        val zoom = if (targetZoom.isFinite() && targetZoom > 0f) {
            targetZoom.coerceIn(minZoom, 6.0f)
        } else {
            computeSafeFitZoom(mw, mh, frame.screenWidth, frame.screenHeight, cinematicEnabled)
        }
        val rawX = if (targetX.isFinite()) targetX else mw / 2f
        val rawY = if (targetY.isFinite()) targetY else mh / 2f

        val normBearing = normalizeAngleDeg(bearingDeg)
        val normTilt = clampTiltDeg(tiltDeg)
        val scaleYRatio = tiltToScaleYRatio(normTilt)

        if (abs(normBearing) < 0.01f && normTilt < 0.01f) {
            val halfW = frame.safeWidth / (2f * zoom)
            val halfH = frame.safeHeight / (2f * zoom)
            val x = if (halfW * 2f >= mw) mw / 2f else rawX.coerceIn(halfW, mw - halfW)
            val y = if (halfH * 2f >= mh) mh / 2f else rawY.coerceIn(halfH, mh - halfH)
            return ClampedCameraState(x, y, zoom)
        }

        val rad = normBearing * (PI.toFloat() / 180f)
        val absCos = abs(cos(rad))
        val absSin = abs(sin(rad))
        val viewHalfX = frame.safeWidth / (2f * zoom)
        val viewHalfY = frame.safeHeight / (2f * zoom * scaleYRatio)
        val halfWorldW = viewHalfX * absCos + viewHalfY * absSin
        val halfWorldH = viewHalfX * absSin + viewHalfY * absCos

        val marginX = min(mw * 0.45f, max(0f, halfWorldW * 0.65f))
        val marginY = min(mh * 0.45f, max(0f, halfWorldH * 0.65f))
        val x = if (halfWorldW * 2f >= mw) mw / 2f else rawX.coerceIn(marginX, mw - marginX)
        val y = if (halfWorldH * 2f >= mh) mh / 2f else rawY.coerceIn(marginY, mh - marginY)
        return ClampedCameraState(x, y, zoom)
    }

    fun projectWorldToScreen(
        worldX: Float,
        worldY: Float,
        camX: Float,
        camY: Float,
        camZoom: Float,
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean,
        bearingDeg: Float = 0f,
        tiltDeg: Float = 0f
    ): Point {
        val frame = getSafeViewportFrame(screenWidth, screenHeight, cinematicEnabled)
        val safeZoom = if (camZoom.isFinite() && camZoom > 0f) camZoom else 1f
        val rad = normalizeAngleDeg(bearingDeg) * (PI.toFloat() / 180f)
        val scaleYRatio = tiltToScaleYRatio(tiltDeg)
        val dx = worldX - camX
        val dy = worldY - camY
        val cosR = cos(rad)
        val sinR = sin(rad)
        val rx = dx * cosR - dy * sinR
        val ry = dx * sinR + dy * cosR
        return Point(
            x = rx * safeZoom + frame.centerX,
            y = ry * safeZoom * scaleYRatio + frame.centerY
        )
    }

    fun unprojectScreenToWorld(
        screenX: Float,
        screenY: Float,
        camX: Float,
        camY: Float,
        camZoom: Float,
        screenWidth: Float,
        screenHeight: Float,
        cinematicEnabled: Boolean,
        bearingDeg: Float = 0f,
        tiltDeg: Float = 0f
    ): Point {
        val frame = getSafeViewportFrame(screenWidth, screenHeight, cinematicEnabled)
        val safeZoom = if (camZoom.isFinite() && camZoom > 0f) camZoom else 1f
        val rad = normalizeAngleDeg(bearingDeg) * (PI.toFloat() / 180f)
        val scaleYRatio = tiltToScaleYRatio(tiltDeg)
        val rx = (screenX - frame.centerX) / safeZoom
        val ry = (screenY - frame.centerY) / (safeZoom * scaleYRatio)
        val cosR = cos(rad)
        val sinR = sin(rad)
        return Point(
            x = camX + rx * cosR + ry * sinR,
            y = camY - rx * sinR + ry * cosR
        )
    }

    fun unprojectScreenDeltaToWorld(
        dxScreen: Float,
        dyScreen: Float,
        camZoom: Float,
        bearingDeg: Float = 0f,
        tiltDeg: Float = 0f
    ): Point {
        val safeZoom = if (camZoom.isFinite() && camZoom > 0f) camZoom else 1f
        val rad = normalizeAngleDeg(bearingDeg) * (PI.toFloat() / 180f)
        val scaleYRatio = tiltToScaleYRatio(tiltDeg)
        val rx = dxScreen / safeZoom
        val ry = dyScreen / (safeZoom * scaleYRatio)
        val cosR = cos(rad)
        val sinR = sin(rad)
        return Point(
            x = rx * cosR + ry * sinR,
            y = -rx * sinR + ry * cosR
        )
    }
}
