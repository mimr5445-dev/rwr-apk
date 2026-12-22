package com.example.core

import androidx.compose.ui.graphics.Color

data class CameraMotionSettings(
    val bearingDeg: Float = 0f,
    val tiltDeg: Float = 0f,
    val defaultZoom: Float = 1.0f,
    val posSmoothing: Float = 3.0f,
    val zoomSmoothing: Float = 2.5f,
    val minZoomMul: Float = 1.0f,
    val maxZoomMul: Float = 2.25f,
    val aftermathHoldSec: Float = 1.45f,
    val leadWeight: Float = 0.42f,
    val manualPauseSec: Float = 4.0f,
    val shakeIntensity: Float = 1.0f
)

data class CameraPresetRecord(
    val id: String,
    val name: String,
    val description: String,
    val settings: CameraMotionSettings
)

data class CinematicMoodProfile(
    val id: String,
    val shortLabel: String,
    val tintColor: Color,
    val tintAlpha: Float,
    val vignetteColor: Color,
    val vignetteAlpha: Float,
    val borderHairlineColor: Color,
    val borderHairlineAlpha: Float,
    val handheldSwayAmp: Float,
    val handheldSwayFreq: Float,
    val zoomBreathAmp: Float
)

val BUILT_IN_CAMERA_PRESETS = listOf(
    CameraPresetRecord(
        id = "preset_standard",
        name = "الوضع القياسي المتوازن",
        description = "حركة ناعمة متوازنة بين نظرة الخريطة العامة وتتبع الأحداث.",
        settings = CameraMotionSettings()
    ),
    CameraPresetRecord(
        id = "preset_action",
        name = "أكشن ومطاردة",
        description = "ملاحقة سريعة للصواريخ والاشتباكات مع ارتجاج قوي عند الانفجارات وزاوية هجومية.",
        settings = CameraMotionSettings(
            bearingDeg = 14f, tiltDeg = 32f, defaultZoom = 1.48f,
            posSmoothing = 7.4f, zoomSmoothing = 4.9f, minZoomMul = 1.15f,
            maxZoomMul = 2.75f, aftermathHoldSec = 0.95f, leadWeight = 0.68f,
            manualPauseSec = 3.0f, shakeIntensity = 1.95f
        )
    ),
    CameraPresetRecord(
        id = "preset_drama",
        name = "دراما ملحمي",
        description = "انسيابية بطيئة واسعة الزاوية بعمق 2.5D وتريّث مهيب بعد كل ضربة.",
        settings = CameraMotionSettings(
            bearingDeg = -22f, tiltDeg = 44f, defaultZoom = 1.25f,
            posSmoothing = 2.05f, zoomSmoothing = 1.65f, minZoomMul = 1.0f,
            maxZoomMul = 2.15f, aftermathHoldSec = 2.9f, leadWeight = 0.34f,
            manualPauseSec = 4.5f, shakeIntensity = 0.85f
        )
    ),
    CameraPresetRecord(
        id = "preset_fear",
        name = "خوف ورعب",
        description = "تقريب خانق مضطرب مع هالة قاتمة وارتجاف يدوي بطيء وصدمة عنيفة عند الخطر.",
        settings = CameraMotionSettings(
            bearingDeg = -12f, tiltDeg = 39f, defaultZoom = 1.72f,
            posSmoothing = 2.45f, zoomSmoothing = 2.1f, minZoomMul = 1.32f,
            maxZoomMul = 3.15f, aftermathHoldSec = 2.1f, leadWeight = 0.28f,
            manualPauseSec = 3.5f, shakeIntensity = 2.15f
        )
    ),
    CameraPresetRecord(
        id = "preset_anxiety",
        name = "قلق وتوتر",
        description = "ترقّب متوتر سريع التنقّل بين التهديدات مع ارتجاف عصبي وإطار مشدود.",
        settings = CameraMotionSettings(
            bearingDeg = 19f, tiltDeg = 28f, defaultZoom = 1.56f,
            posSmoothing = 5.6f, zoomSmoothing = 4.1f, minZoomMul = 1.18f,
            maxZoomMul = 2.65f, aftermathHoldSec = 0.72f, leadWeight = 0.58f,
            manualPauseSec = 3.0f, shakeIntensity = 1.5f
        )
    ),
    CameraPresetRecord(
        id = "preset_cinematic_3d",
        name = "درامي مائل 2.5D",
        description = "منظور تكتيكي مائل 38° مع تتبع سريع للضربات والصواريخ.",
        settings = CameraMotionSettings(
            bearingDeg = -18f, tiltDeg = 38f, defaultZoom = 1.4f,
            posSmoothing = 4.2f, zoomSmoothing = 3.2f, maxZoomMul = 2.5f,
            aftermathHoldSec = 1.85f, shakeIntensity = 1.35f
        )
    ),
    CameraPresetRecord(
        id = "preset_recon_lock",
        name = "استطلاع وملاحقة سريعة",
        description = "استجابة فائقة لتتبع المقاتلات والصواريخ بدون اهتزاز.",
        settings = CameraMotionSettings(
            tiltDeg = 22f, defaultZoom = 1.65f, posSmoothing = 6.4f,
            zoomSmoothing = 4.5f, minZoomMul = 1.15f, maxZoomMul = 2.8f,
            aftermathHoldSec = 0.9f, leadWeight = 0.65f, shakeIntensity = 0.45f
        )
    )
)

private val MOOD_PROFILES = mapOf(
    "preset_standard" to CinematicMoodProfile("preset_standard", "قياسي", Color(0xFF000000), 0f, Color(0xFF020617), 0.14f, Color(0xFFF59E0B), 0.36f, 0f, 0f, 0f),
    "preset_action" to CinematicMoodProfile("preset_action", "أكشن", Color(0xFF260904), 0.08f, Color(0xFF1A0505), 0.30f, Color(0xFFEF4444), 0.50f, 1.35f, 4.4f, 0.008f),
    "preset_drama" to CinematicMoodProfile("preset_drama", "دراما", Color(0xFF120C1A), 0.10f, Color(0xFF090714), 0.38f, Color(0xFFD97706), 0.48f, 0.35f, 1.2f, 0.012f),
    "preset_fear" to CinematicMoodProfile("preset_fear", "خوف", Color(0xFF020A14), 0.20f, Color(0xFF010308), 0.58f, Color(0xFF475569), 0.55f, 2.5f, 2.3f, 0.024f),
    "preset_anxiety" to CinematicMoodProfile("preset_anxiety", "قلق", Color(0xFF171103), 0.12f, Color(0xFF0F0B02), 0.42f, Color(0xFFEAB308), 0.52f, 2.1f, 6.8f, 0.016f),
    "preset_cinematic_3d" to CinematicMoodProfile("preset_cinematic_3d", "مائل 3D", Color(0xFF100C18), 0.07f, Color(0xFF060813), 0.28f, Color(0xFFF59E0B), 0.42f, 0.4f, 1.5f, 0f),
    "preset_recon_lock" to CinematicMoodProfile("preset_recon_lock", "استطلاع", Color(0xFF03111C), 0.06f, Color(0xFF020812), 0.20f, Color(0xFF38BDF8), 0.45f, 0f, 0f, 0f)
)

fun getCameraPresetById(id: String?): CameraPresetRecord =
    BUILT_IN_CAMERA_PRESETS.firstOrNull { it.id == id } ?: BUILT_IN_CAMERA_PRESETS.first()

fun getCinematicMoodProfile(id: String?): CinematicMoodProfile =
    MOOD_PROFILES[id] ?: MOOD_PROFILES.getValue("preset_standard")

enum class StrikeLockPhase { IDLE, LOCKING, LOCKED }

const val LOCK_HOLD_THRESHOLD_MS = 120L
const val LOCK_COMPLETE_MS = 480L

fun computeTargetingLockProgress(holdMs: Long): Pair<StrikeLockPhase, Float> {
    if (holdMs < LOCK_HOLD_THRESHOLD_MS) return StrikeLockPhase.IDLE to 0f
    val span = (LOCK_COMPLETE_MS - LOCK_HOLD_THRESHOLD_MS).coerceAtLeast(1L).toFloat()
    val progress = ((holdMs - LOCK_HOLD_THRESHOLD_MS) / span).coerceIn(0f, 1f)
    return (if (progress >= 1f) StrikeLockPhase.LOCKED else StrikeLockPhase.LOCKING) to progress
}

fun computeLockedStrikeRadius(baseRadius: Float, phase: StrikeLockPhase): Float =
    if (phase == StrikeLockPhase.LOCKED) baseRadius * 1.25f else baseRadius
