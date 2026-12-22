package com.example.data

import com.example.core.Faction
import com.example.core.Point
import com.example.core.ScenarioFile
import com.example.core.ScenarioSpawnItem
import com.example.core.ScenarioStep
import com.example.core.StrikeMode
import kotlin.math.max
import kotlin.math.roundToInt

class ActionRecorder {
    var isRecording = false
        private set
    var mapId: String = ""
        private set
    private val steps = mutableListOf<ScenarioStep>()
    private var startMs = 0L
    private var lastSec = 0f

    val stepCount: Int get() = steps.size

    fun start(mapId: String, camX: Float, camY: Float, camZoom: Float) {
        this.isRecording = true
        this.mapId = mapId
        this.lastSec = 0f
        this.steps.clear()
        this.steps.add(
            ScenarioStep(
                atSec = 0f,
                cameraFocusPoint = Point(camX.roundToInt().toFloat(), camY.roundToInt().toFloat()),
                cameraZoom = camZoom,
                cameraDurationSec = 0.8f
            )
        )
        this.startMs = System.currentTimeMillis()
    }

    fun stop() {
        isRecording = false
    }

    fun elapsedSec(): Float {
        if (!isRecording) return 0f
        val raw = max(0f, (System.currentTimeMillis() - startMs) / 1000f)
        if (raw > lastSec) lastSec = raw
        return lastSec
    }

    private fun roundPt(pt: Point) = Point(pt.x.roundToInt().toFloat(), pt.y.roundToInt().toFloat())

    fun recordSpawn(id: String, actorId: String, pt: Point, faction: Faction, scale: Float? = null) {
        if (!isRecording) return
        steps.add(
            ScenarioStep(
                atSec = elapsedSec(),
                spawn = listOf(ScenarioSpawnItem(id, actorId, atPoint = roundPt(pt), faction = faction, scale = scale))
            )
        )
    }

    fun recordMove(entityId: String, pt: Point) {
        if (!isRecording) return
        steps.add(ScenarioStep(atSec = elapsedSec(), moveEntity = entityId, moveToPoint = roundPt(pt)))
    }

    fun recordResize(entityId: String, scale: Float) {
        if (!isRecording) return
        steps.add(ScenarioStep(atSec = elapsedSec(), resizeEntity = entityId, resizeScale = scale))
    }

    fun recordRemove(entityId: String) {
        if (!isRecording) return
        steps.add(ScenarioStep(atSec = elapsedSec(), removeEntity = entityId))
    }

    fun recordArrow(id: String, from: Point, to: Point, colorHex: String = "#f59e0b", dashed: Boolean = true) {
        if (!isRecording) return
        steps.add(
            ScenarioStep(
                atSec = elapsedSec(),
                arrowId = id,
                arrowFromPoint = roundPt(from),
                arrowToPoint = roundPt(to),
                arrowColor = colorHex,
                arrowDashed = dashed,
                arrowDurationSec = 1.2f
            )
        )
    }

    fun recordPulse(pt: Point, colorHex: String = "#ef4444", radius: Float = 70f) {
        if (!isRecording) return
        steps.add(ScenarioStep(atSec = elapsedSec(), pulseAtPoint = roundPt(pt), pulseColor = colorHex, pulseRadius = radius))
    }

    fun recordStrike(mode: StrikeMode, to: Point, attackerId: String?, radius: Float?, colorHex: String?) {
        if (!isRecording) return
        steps.add(
            ScenarioStep(
                atSec = elapsedSec(),
                strikeAttacker = attackerId,
                strikeMode = mode,
                strikeToPoint = roundPt(to),
                strikeRadius = radius,
                strikeColor = colorHex
            )
        )
    }

    fun recordCaption(text: String) {
        if (!isRecording) return
        steps.add(ScenarioStep(atSec = elapsedSec(), captionText = text))
    }

    fun recordCamera(camX: Float, camY: Float, camZoom: Float) {
        if (!isRecording) return
        steps.add(
            ScenarioStep(
                atSec = elapsedSec(),
                cameraFocusPoint = Point(camX.roundToInt().toFloat(), camY.roundToInt().toFloat()),
                cameraZoom = camZoom,
                cameraDurationSec = 1.0f
            )
        )
    }

    fun toYaml(title: String): String =
        ScenarioParser.toYaml(ScenarioFile(title = title, mapId = mapId, timeline = steps.toList()))
}
