package com.example.data

import com.example.core.ActorPack
import com.example.core.Faction
import com.example.core.MapPack
import com.example.core.Point
import com.example.core.ScenarioFile
import com.example.core.ScenarioSpawnItem
import com.example.core.ScenarioStep
import com.example.core.SoundId
import com.example.core.StrikeMode
import com.example.core.ValidationIssue
import kotlin.math.roundToInt

data class ScenarioParseResult(
    val scenario: ScenarioFile?,
    val syntaxError: String? = null,
    val issues: List<ValidationIssue> = emptyList()
)

object ScenarioParser {

    fun parseSec(raw: String?): Float? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw.trim().trim('"', '\'').removeSuffix("s").removeSuffix("S").trim()
        return cleaned.toFloatOrNull()?.takeIf { it.isFinite() && it >= 0f }
    }

    fun parse(
        yamlText: String,
        maps: Map<String, MapPack>,
        actors: Map<String, ActorPack>
    ): ScenarioParseResult {
        val trimmed = yamlText.trim()
        if (trimmed.isEmpty()) {
            return ScenarioParseResult(null, syntaxError = "ملف السيناريو فارغ.")
        }

        val lines = yamlText.lines()
        var title = "سيناريو جديد"
        var mapId = WORLD_LIVE_MAP_ID
        var durationHint: Float? = null
        val steps = mutableListOf<ScenarioStep>()

        var section = ""
        var currentStep: MutableStep? = null
        var inSpawnList = false

        fun flushStep() {
            currentStep?.let { steps.add(it.toScenarioStep()) }
            currentStep = null
            inSpawnList = false
        }

        try {
            for ((idx, rawLine) in lines.withIndex()) {
                val noComment = stripInlineComment(rawLine)
                if (noComment.isBlank()) continue
                val indent = rawLine.takeWhile { it == ' ' }.length
                val content = noComment.trim()

                if (indent == 0 && content.startsWith("meta:")) {
                    flushStep()
                    section = "meta"
                    continue
                }
                if (indent == 0 && content.startsWith("timeline:")) {
                    flushStep()
                    section = "timeline"
                    continue
                }

                if (section == "meta") {
                    val (k, v) = splitKeyVal(content) ?: continue
                    val cleanV = unquote(v)
                    when (k) {
                        "title" -> title = cleanV
                        "map" -> mapId = cleanV
                        "duration_hint" -> durationHint = parseSec(cleanV)
                    }
                } else if (section == "timeline") {
                    if (content.startsWith("- at:") || content.startsWith("- after:")) {
                        flushStep()
                        val st = MutableStep()
                        val inner = content.removePrefix("-").trim()
                        val (k, v) = splitKeyVal(inner) ?: throw IllegalArgumentException("سطر ${idx + 1}: صيغة خطوة غير صالحة")
                        if (k == "at") st.atSec = parseSec(v)
                        else if (k == "after") st.afterEvent = unquote(v)
                        currentStep = st
                        continue
                    }

                    val st = currentStep ?: continue
                    if (content.startsWith("- ") && inSpawnList) {
                        val spawnObj = parseInlineObject(content.removePrefix("-").trim())
                        parseSpawnItem(spawnObj)?.let { st.spawn.add(it) }
                        continue
                    }

                    val (k, v) = splitKeyVal(content) ?: continue
                    inSpawnList = false
                    when (k) {
                        "at" -> st.atSec = parseSec(v)
                        "after" -> st.afterEvent = unquote(v)
                        "sound" -> st.sound = SoundId.fromId(unquote(v))
                        "caption" -> {
                            val obj = parseInlineObject(v)
                            st.captionText = obj["text"]?.let(::unquote) ?: unquote(v)
                        }
                        "camera" -> {
                            val obj = parseInlineObject(v)
                            val (anchor, pt) = parsePointRef(obj["focus"])
                            st.cameraFocusAnchor = anchor
                            st.cameraFocusPoint = pt
                            st.cameraZoom = obj["zoom"]?.toFloatOrNull()
                            st.cameraDurationSec = parseSec(obj["duration"])
                        }
                        "spawn" -> {
                            inSpawnList = true
                            if (v.trim().startsWith("[")) {
                                parseInlineObjectList(v).forEach { o ->
                                    parseSpawnItem(o)?.let { st.spawn.add(it) }
                                }
                            }
                        }
                        "move" -> {
                            val obj = parseInlineObject(v)
                            st.moveEntity = obj["entity"]?.let(::unquote)
                            val (anchor, pt) = parsePointRef(obj["to"])
                            st.moveToAnchor = anchor
                            st.moveToPoint = pt
                        }
                        "resize" -> {
                            val obj = parseInlineObject(v)
                            st.resizeEntity = obj["entity"]?.let(::unquote)
                            st.resizeScale = obj["scale"]?.toFloatOrNull()
                        }
                        "remove" -> {
                            val obj = parseInlineObject(v)
                            st.removeEntity = obj["entity"]?.let(::unquote)
                        }
                        "construct" -> {
                            val obj = parseInlineObject(v)
                            st.constructId = obj["id"]?.let(::unquote)
                            st.constructActor = obj["actor"]?.let(::unquote)
                            val (anchor, pt) = parsePointRef(obj["at"])
                            st.constructAtAnchor = anchor
                            st.constructAtPoint = pt
                            st.constructFaction = Faction.fromId(obj["faction"])
                            st.constructDurationSec = parseSec(obj["duration"]) ?: 2f
                            st.constructScale = obj["scale"]?.toFloatOrNull()
                        }
                        "draw_arrow" -> {
                            val obj = parseInlineObject(v)
                            st.arrowId = obj["id"]?.let(::unquote)
                            val (fa, fp) = parsePointRef(obj["from"])
                            val (ta, tp) = parsePointRef(obj["to"])
                            st.arrowFromAnchor = fa; st.arrowFromPoint = fp
                            st.arrowToAnchor = ta; st.arrowToPoint = tp
                            obj["color"]?.let { st.arrowColor = unquote(it) }
                            obj["dashed"]?.let { st.arrowDashed = it.trim().equals("true", ignoreCase = true) }
                            st.arrowDurationSec = parseSec(obj["duration"]) ?: 1.5f
                        }
                        "zone" -> {
                            val obj = parseInlineObject(v)
                            st.zoneId = obj["id"]?.let(::unquote)
                            obj["color"]?.let { st.zoneColor = unquote(it) }
                            obj["opacity"]?.toFloatOrNull()?.let { st.zoneOpacity = it.coerceIn(0f, 1f) }
                            st.zoneDurationSec = parseSec(obj["duration"]) ?: 1.5f
                        }
                        "callout" -> {
                            val obj = parseInlineObject(v)
                            st.calloutId = obj["id"]?.let(::unquote)
                            st.calloutTarget = obj["target"]?.let(::unquote)
                            st.calloutText = obj["text"]?.let(::unquote)
                            obj["color"]?.let { st.calloutColor = unquote(it) }
                            st.calloutDurationSec = parseSec(obj["duration"])
                        }
                        "pulse" -> {
                            val obj = parseInlineObject(v)
                            val (anchor, pt) = parsePointRef(obj["at"])
                            st.pulseAtAnchor = anchor
                            st.pulseAtPoint = pt
                            obj["color"]?.let { st.pulseColor = unquote(it) }
                            obj["radius"]?.toFloatOrNull()?.let { st.pulseRadius = it }
                        }
                        "strike" -> {
                            val obj = parseInlineObject(v)
                            st.strikeAttacker = obj["attacker"]?.let(::unquote)
                            st.strikeMode = StrikeMode.fromId(unquote(obj["mode"] ?: "missile"))
                            val (fa, fp) = parsePointRef(obj["from"])
                            val (ta, tp) = parsePointRef(obj["to"])
                            st.strikeFromAnchor = fa; st.strikeFromPoint = fp
                            st.strikeToAnchor = ta; st.strikeToPoint = tp
                            st.strikeRadius = obj["radius"]?.toFloatOrNull()
                            st.strikeColor = obj["color"]?.let(::unquote)
                        }
                    }
                }
            }
            flushStep()
        } catch (e: Exception) {
            return ScenarioParseResult(null, syntaxError = "خطأ في صيغة YAML: ${e.message}")
        }

        val scenario = ScenarioFile(
            title = title,
            mapId = mapId,
            durationHintSec = durationHint,
            timeline = steps
        )
        val issues = validate(scenario, maps, actors)
        return ScenarioParseResult(scenario = scenario, issues = issues)
    }

    fun validate(
        scenario: ScenarioFile,
        maps: Map<String, MapPack>,
        actors: Map<String, ActorPack>
    ): List<ValidationIssue> {
        val issues = mutableListOf<ValidationIssue>()
        val map = maps[scenario.mapId]
        if (map == null) {
            issues.add(ValidationIssue(0, "meta.map", "الخريطة غير موجودة: ${scenario.mapId}"))
            return issues
        }
        val knownIds = mutableSetOf<String>()
        scenario.timeline.forEachIndexed { idx, step ->
            if (step.atSec != null && step.afterEvent != null) {
                issues.add(ValidationIssue(idx, "timing", "لا يمكن الجمع بين at و after في نفس الخطوة."))
            }
            if (step.atSec == null && step.afterEvent == null) {
                issues.add(ValidationIssue(idx, "timing", "يجب تحديد at أو after لكل خطوة."))
            }
            step.spawn.forEach { sp ->
                if (sp.id.isBlank() || sp.id.contains(' ') || sp.id.contains('.')) {
                    issues.add(ValidationIssue(idx, "spawn.id", "معرّف وحدة غير صالح: ${sp.id}"))
                } else if (!knownIds.add(sp.id)) {
                    issues.add(ValidationIssue(idx, "spawn.id", "معرّف مكرر: ${sp.id}"))
                }
                if (!actors.containsKey(sp.actor)) {
                    issues.add(ValidationIssue(idx, "spawn.actor", "وحدة غير معروفة: ${sp.actor}"))
                }
                if (sp.atAnchor != null && !map.anchors.containsKey(sp.atAnchor)) {
                    issues.add(ValidationIssue(idx, "spawn.at", "مرساة غير موجودة: ${sp.atAnchor}"))
                }
            }
            if (step.moveEntity != null && !knownIds.contains(step.moveEntity)) {
                issues.add(ValidationIssue(idx, "move.entity", "وحدة غير معرفة قبل التحريك: ${step.moveEntity}"))
            }
            if (step.moveToAnchor != null && !map.anchors.containsKey(step.moveToAnchor)) {
                issues.add(ValidationIssue(idx, "move.to", "مرساة هدف غير موجودة: ${step.moveToAnchor}"))
            }
            if (step.zoneId != null && !map.zones.containsKey(step.zoneId)) {
                issues.add(ValidationIssue(idx, "zone.id", "منطقة غير موجودة: ${step.zoneId}"))
            }
        }
        return issues
    }

    fun toYaml(scenario: ScenarioFile): String {
        val sb = StringBuilder()
        sb.appendLine("meta:")
        sb.appendLine("  title: \"${scenario.title.replace("\"", "'")}\"")
        sb.appendLine("  map: ${scenario.mapId}")
        scenario.durationHintSec?.let { sb.appendLine("  duration_hint: \"${it.roundToInt()}s\"") }
        sb.appendLine()
        sb.appendLine("timeline:")
        for (st in scenario.timeline) {
            val timing = when {
                st.atSec != null -> "- at: \"${String.format(java.util.Locale.US, "%.1f", st.atSec)}s\""
                st.afterEvent != null -> "- after: \"${st.afterEvent}\""
                else -> "- at: \"0.0s\""
            }
            sb.appendLine("  $timing")
            st.cameraZoom?.let { z ->
                val focusStr = formatPointRef(st.cameraFocusAnchor, st.cameraFocusPoint)
                sb.appendLine("    camera: { focus: $focusStr, zoom: ${String.format(java.util.Locale.US, "%.2f", z)}, duration: \"${String.format(java.util.Locale.US, "%.1f", st.cameraDurationSec ?: 1f)}s\" }")
            }
            st.captionText?.let { sb.appendLine("    caption: { text: \"${it.replace("\"", "'")}\" }") }
            st.sound?.let { sb.appendLine("    sound: ${it.id}") }
            if (st.spawn.isNotEmpty()) {
                sb.appendLine("    spawn:")
                for (sp in st.spawn) {
                    val atStr = formatPointRef(sp.atAnchor, sp.atPoint)
                    val sc = sp.scale?.takeIf { kotlin.math.abs(it - 1f) > 0.01f }?.let { ", scale: ${String.format(java.util.Locale.US, "%.2f", it)}" } ?: ""
                    sb.appendLine("      - { id: ${sp.id}, actor: ${sp.actor}, at: $atStr, faction: ${sp.faction.id}$sc }")
                }
            }
            st.moveEntity?.let { ent ->
                sb.appendLine("    move: { entity: $ent, to: ${formatPointRef(st.moveToAnchor, st.moveToPoint)} }")
            }
            st.resizeEntity?.let { ent ->
                sb.appendLine("    resize: { entity: $ent, scale: ${String.format(java.util.Locale.US, "%.2f", st.resizeScale ?: 1f)} }")
            }
            st.removeEntity?.let { sb.appendLine("    remove: { entity: $it }") }
            st.arrowId?.let { id ->
                sb.appendLine("    draw_arrow: { id: $id, from: ${formatPointRef(st.arrowFromAnchor, st.arrowFromPoint)}, to: ${formatPointRef(st.arrowToAnchor, st.arrowToPoint)}, color: \"${st.arrowColor}\", dashed: ${st.arrowDashed}, duration: \"${String.format(java.util.Locale.US, "%.1f", st.arrowDurationSec)}s\" }")
            }
            st.pulseAtPoint?.let { pt ->
                sb.appendLine("    pulse: { at: ${formatPointRef(st.pulseAtAnchor, pt)}, color: \"${st.pulseColor}\", radius: ${st.pulseRadius.roundToInt()} }")
            }
            st.strikeMode?.let { mode ->
                val att = st.strikeAttacker?.let { "attacker: $it, " } ?: ""
                val r = st.strikeRadius?.let { ", radius: ${it.roundToInt()}" } ?: ""
                val c = st.strikeColor?.let { ", color: \"$it\"" } ?: ""
                sb.appendLine("    strike: { ${att}mode: ${mode.id}, to: ${formatPointRef(st.strikeToAnchor, st.strikeToPoint)}$r$c }")
            }
        }
        return sb.toString()
    }

    private fun formatPointRef(anchor: String?, pt: Point?): String = when {
        anchor != null -> anchor
        pt != null -> "{ x: ${pt.x.roundToInt()}, y: ${pt.y.roundToInt()} }"
        else -> "{ x: 0, y: 0 }"
    }

    private fun parseSpawnItem(obj: Map<String, String>): ScenarioSpawnItem? {
        val id = obj["id"]?.let(::unquote) ?: return null
        val actor = obj["actor"]?.let(::unquote) ?: return null
        val (anchor, pt) = parsePointRef(obj["at"])
        return ScenarioSpawnItem(
            id = id,
            actor = actor,
            atAnchor = anchor,
            atPoint = pt,
            faction = Faction.fromId(obj["faction"]),
            scale = obj["scale"]?.toFloatOrNull()
        )
    }

    private fun parsePointRef(raw: String?): Pair<String?, Point?> {
        if (raw.isNullOrBlank()) return null to null
        val t = raw.trim()
        if (t.startsWith("{")) {
            val inner = parseInlineObject(t)
            val x = inner["x"]?.toFloatOrNull() ?: return null to null
            val y = inner["y"]?.toFloatOrNull() ?: return null to null
            return null to Point(x, y)
        }
        return unquote(t) to null
    }

    private fun parseInlineObjectList(raw: String): List<Map<String, String>> {
        val inner = raw.trim().removePrefix("[").removeSuffix("]")
        val result = mutableListOf<Map<String, String>>()
        var depth = 0
        var start = -1
        for (i in inner.indices) {
            if (inner[i] == '{') {
                if (depth == 0) start = i
                depth++
            } else if (inner[i] == '}') {
                depth--
                if (depth == 0 && start >= 0) {
                    result.add(parseInlineObject(inner.substring(start, i + 1)))
                    start = -1
                }
            }
        }
        return result
    }

    private fun parseInlineObject(raw: String): Map<String, String> {
        val map = linkedMapOf<String, String>()
        val inner = raw.trim().removePrefix("{").removeSuffix("}").trim()
        if (inner.isEmpty()) return map
        var depth = 0
        var inQuote = false
        var quoteChar = '"'
        val token = StringBuilder()
        val parts = mutableListOf<String>()
        for (ch in inner) {
            if (inQuote) {
                token.append(ch)
                if (ch == quoteChar) inQuote = false
            } else {
                when (ch) {
                    '"', '\'' -> { inQuote = true; quoteChar = ch; token.append(ch) }
                    '{' -> { depth++; token.append(ch) }
                    '}' -> { depth--; token.append(ch) }
                    ',' -> if (depth == 0) {
                        parts.add(token.toString().trim())
                        token.clear()
                    } else token.append(ch)
                    else -> token.append(ch)
                }
            }
        }
        if (token.isNotBlank()) parts.add(token.toString().trim())
        for (p in parts) {
            val (k, v) = splitKeyVal(p) ?: continue
            map[k] = v.trim()
        }
        return map
    }

    private fun splitKeyVal(line: String): Pair<String, String>? {
        val idx = line.indexOf(':')
        if (idx <= 0) return null
        return line.substring(0, idx).trim() to line.substring(idx + 1).trim()
    }

    private fun stripInlineComment(line: String): String {
        var inQuote = false
        var quoteChar = '"'
        for (i in line.indices) {
            val c = line[i]
            if (inQuote) {
                if (c == quoteChar) inQuote = false
            } else {
                if (c == '"' || c == '\'') {
                    inQuote = true
                    quoteChar = c
                } else if (c == '#') {
                    // Only treat # as comment if preceded by whitespace or start of line
                    if (i == 0 || line[i - 1].isWhitespace()) {
                        return line.substring(0, i)
                    }
                }
            }
        }
        return line
    }

    private fun unquote(s: String): String =
        s.trim().removeSurrounding("\"").removeSurrounding("'")

    private class MutableStep {
        var atSec: Float? = null
        var afterEvent: String? = null
        var cameraFocusAnchor: String? = null
        var cameraFocusPoint: Point? = null
        var cameraZoom: Float? = null
        var cameraDurationSec: Float? = null
        var captionText: String? = null
        var sound: SoundId? = null
        val spawn = mutableListOf<ScenarioSpawnItem>()
        var moveEntity: String? = null
        var moveToAnchor: String? = null
        var moveToPoint: Point? = null
        var resizeEntity: String? = null
        var resizeScale: Float? = null
        var removeEntity: String? = null
        var constructId: String? = null
        var constructActor: String? = null
        var constructAtAnchor: String? = null
        var constructAtPoint: Point? = null
        var constructFaction: Faction = Faction.BLUE
        var constructDurationSec: Float = 2f
        var constructScale: Float? = null
        var arrowId: String? = null
        var arrowFromAnchor: String? = null
        var arrowFromPoint: Point? = null
        var arrowToAnchor: String? = null
        var arrowToPoint: Point? = null
        var arrowColor: String = "#f59e0b"
        var arrowDashed: Boolean = true
        var arrowDurationSec: Float = 1.5f
        var zoneId: String? = null
        var zoneColor: String = "#3b82f6"
        var zoneOpacity: Float = 0.35f
        var zoneDurationSec: Float = 1.5f
        var calloutId: String? = null
        var calloutTarget: String? = null
        var calloutText: String? = null
        var calloutColor: String = "#38bdf8"
        var calloutDurationSec: Float? = null
        var pulseAtAnchor: String? = null
        var pulseAtPoint: Point? = null
        var pulseColor: String = "#ef4444"
        var pulseRadius: Float = 80f
        var strikeAttacker: String? = null
        var strikeMode: StrikeMode? = null
        var strikeFromAnchor: String? = null
        var strikeFromPoint: Point? = null
        var strikeToAnchor: String? = null
        var strikeToPoint: Point? = null
        var strikeRadius: Float? = null
        var strikeColor: String? = null

        fun toScenarioStep() = ScenarioStep(
            atSec, afterEvent, cameraFocusAnchor, cameraFocusPoint, cameraZoom, cameraDurationSec,
            captionText, sound, spawn.toList(), moveEntity, moveToAnchor, moveToPoint,
            resizeEntity, resizeScale, removeEntity, constructId, constructActor,
            constructAtAnchor, constructAtPoint, constructFaction, constructDurationSec, constructScale,
            arrowId, arrowFromAnchor, arrowFromPoint, arrowToAnchor, arrowToPoint,
            arrowColor, arrowDashed, arrowDurationSec, zoneId, zoneColor, zoneOpacity, zoneDurationSec,
            calloutId, calloutTarget, calloutText, calloutColor, calloutDurationSec,
            pulseAtAnchor, pulseAtPoint, pulseColor, pulseRadius,
            strikeAttacker, strikeMode, strikeFromAnchor, strikeFromPoint, strikeToAnchor, strikeToPoint,
            strikeRadius, strikeColor
        )
    }
}
