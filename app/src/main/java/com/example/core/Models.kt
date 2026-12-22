package com.example.core

import androidx.compose.ui.graphics.Color

enum class Domain { LAND, SEA, AIR }

enum class Faction(val id: String, val labelAr: String, val colorHex: String) {
    BLUE("blue", "أزرق", "#38bdf8"),
    RED("red", "أحمر", "#ef4444"),
    NEUTRAL("neutral", "محايد", "#94a3b8");

    val color: Color
        get() = when (this) {
            BLUE -> Color(0xFF38BDF8)
            RED -> Color(0xFFEF4444)
            NEUTRAL -> Color(0xFF94A3B8)
        }

    companion object {
        fun fromId(id: String?): Faction = when (id?.lowercase()) {
            "red" -> RED
            "neutral" -> NEUTRAL
            else -> BLUE
        }
    }
}

enum class UnitKind { PERSON, VEHICLE, SHIP, BUILDING, AIR }

enum class UnitCategory(val id: String, val labelAr: String) {
    ALL("all", "الكل"),
    INFANTRY("infantry", "مشاة"),
    ARMOR("armor", "آليات"),
    NAVAL("naval", "بحرية"),
    AIR("air", "جوية"),
    BUILDING("building", "منشآت")
}

enum class StrikeMode(val id: String) {
    AIRSTRIKE("airstrike"),
    MISSILE("missile"),
    SHELL("shell"),
    BULLET("bullet"),
    ARTILLERY("artillery"),
    INTERCEPTOR("interceptor"),
    TORPEDO("torpedo"),
    SCAN("scan");

    companion object {
        fun fromId(id: String?): StrikeMode =
            entries.firstOrNull { it.id == id?.lowercase() } ?: MISSILE
    }
}

enum class SoundId(val id: String) {
    BUILD_COMPLETE("build_complete"),
    ALERT_PING("alert_ping"),
    MOVE_ORDER("move_order"),
    SPAWN_POP("spawn_pop"),
    JET_TAKEOFF("jet_takeoff"),
    MISSILE_LAUNCH("missile_launch"),
    EXPLOSION("explosion"),
    SHIP_HORN("ship_horn"),
    CANNON_FIRE("cannon_fire"),
    GUNFIRE_BURST("gunfire_burst"),
    ARTILLERY_FIRE("artillery_fire"),
    TORPEDO_LAUNCH("torpedo_launch"),
    RADAR_PING("radar_ping");

    companion object {
        fun fromId(id: String?): SoundId? =
            entries.firstOrNull { it.id == id?.lowercase() }
    }
}

enum class UnitCombatBehavior {
    INFANTRY_ASSAULT,
    TECHNICAL_GUNTRUCK,
    CARRIER_SORTIE,
    KAMIKAZE
}

data class Point(val x: Float, val y: Float)

data class MapAnchor(
    val id: String,
    val x: Float,
    val y: Float,
    val label: String
)

data class MapZoneDef(
    val id: String,
    val label: String,
    val polygon: List<Point>
)

data class MapPack(
    val id: String,
    val title: String,
    val kind: String, // "geopolitical" | "tactical"
    val width: Float,
    val height: Float,
    val cellSize: Float,
    val cols: Int,
    val rows: Int,
    val navGrid: IntArray, // 0=land, 1=sea, 2=obstacle, 3=canal/bridge
    val bgAssetPath: String? = null, // e.g. "images/map_eu_amber.jpg"
    val vectorMapStyle: String? = null, // "strait" | "valley" | "world_fallback"
    val unitScaleMultiplier: Float = 1.0f,
    val anchors: Map<String, MapAnchor>,
    val zones: Map<String, MapZoneDef>,
    val isWorldLevel: Boolean = false
)

data class ExplosionProfile(
    val id: String,
    val label: String,
    val kind: String,
    val baseRadius: Float,
    val shockwaveRings: Int,
    val waterShockwaves: Boolean,
    val shrapnelRayCount: Int,
    val debrisChunkCount: Int,
    val sparkCount: Int,
    val leavesCrater: Boolean,
    val coreColorHex: String,
    val ringColorHex: String,
    val sparkColorHex: String,
    val smokeColorHex: String
)

data class UnitIdentitySpec(
    val codeName: String,
    val referenceCardAsset: String, // e.g. "images/ref_drone.jpg"
    val profileSpec: String,
    val armamentSpec: String,
    val combatBehaviorSpec: String,
    val impactSpec: String,
    val explosionProfileId: String,
    val soundFolder: String
)

data class UnitAbilityDef(
    val mode: StrikeMode,
    val label: String,
    val shortLabel: String,
    val category: UnitCategory,
    val accentColorHex: String,
    val radius: Float
)

data class ActorTemplate(
    val domain: Domain,
    val kind: UnitKind,
    val speed: Float,
    val turnRate: Float,
    val scale: Float,
    val radius: Float
)

data class ActorPack(
    val id: String,
    val label: String,
    val extendsTemplate: String,
    val domain: Domain,
    val kind: UnitKind,
    val speed: Float,
    val turnRate: Float,
    val scale: Float,
    val radius: Float,
    val ability: UnitAbilityDef,
    val behavior: UnitCombatBehavior? = null,
    val identity: UnitIdentitySpec
)

data class PendingStrike(
    val to: Point,
    val radius: Float,
    val mode: StrikeMode,
    val colorHex: String,
    val returnTo: Point,
    val expendsAttacker: Boolean = false,
    val explosionProfileId: String? = null
)

data class EntityState(
    val id: String,
    val actorId: String,
    val kind: UnitKind,
    val domain: Domain,
    val faction: Faction,
    var x: Float,
    var y: Float,
    var prevX: Float = x,
    var prevY: Float = y,
    var angle: Float = 0f,
    var prevAngle: Float = 0f,
    var currentSpeed: Float = 0f,
    var altitude: Float = 0f,
    var prevAltitude: Float = 0f,
    var bankAngle: Float = 0f,
    var prevBankAngle: Float = 0f,
    var fireAnimTimer: Float = 0f,
    var diveProgress: Float = 0f,
    var path: MutableList<Point> = mutableListOf(),
    val speed: Float,
    val turnRate: Float,
    val scale: Float,
    var scaleMul: Float = 1f,
    val radius: Float,
    var buildProgress: Float = 1f,
    var prevBuildProgress: Float = 1f,
    val buildRate: Float = 1f,
    var isMoving: Boolean = false,
    var arrivedTick: Int? = null,
    var builtTick: Int? = null,
    var homeX: Float = x,
    var homeY: Float = y,
    var pendingStrike: PendingStrike? = null,
    var hp: Float = 100f,
    var maxHp: Float = 100f,
    var energy: Float = 25f,
    val memory: MutableMap<String, Any> = mutableMapOf("ammo" to 2.0, "level" to 1.0)
)

data class ProjectileState(
    val id: String,
    val mode: String, // "bomb" | "missile" | "shell" | "bullet" | "artillery" | "interceptor" | "torpedo"
    var x: Float,
    var y: Float,
    var prevX: Float = x,
    var prevY: Float = y,
    val startX: Float,
    val startY: Float,
    val targetX: Float,
    val targetY: Float,
    var altitude: Float = 0f,
    var prevAltitude: Float = 0f,
    var progress: Float = 0f,
    var prevProgress: Float = 0f,
    var delaySec: Float = 0f,
    val durationSec: Float,
    val radius: Float,
    val colorHex: String,
    val faction: Faction,
    val impactDamage: Boolean = true,
    val actorId: String? = null,
    val explosionProfileId: String? = null,
    val sourceKind: UnitKind? = null,
    val sourceScale: Float = 1f
)

data class MuzzleFlashState(
    val x: Float,
    val y: Float,
    val angle: Float,
    val kind: String, // "cannon" | "bullet" | "missile" | "artillery" | "catapult"
    val actorId: String? = null,
    val colorHex: String,
    var progress: Float = 0f,
    var prevProgress: Float = 0f
)

data class ExplosionState(
    val id: String,
    val x: Float,
    val y: Float,
    val maxRadius: Float,
    var progress: Float = 0f,
    var prevProgress: Float = 0f,
    val colorHex: String,
    val kind: String,
    val actorId: String? = null,
    val explosionProfileId: String? = null,
    val surface: String = "land" // "land" | "water" | "air"
)

data class CraterDecal(
    val x: Float,
    val y: Float,
    val radius: Float,
    var life: Float,
    var prevLife: Float = life,
    val maxLife: Float = life
)

data class ArrowState(
    val id: String,
    val from: Point,
    val to: Point,
    val colorHex: String,
    val dashed: Boolean,
    var progress: Float = 0f,
    var prevProgress: Float = 0f,
    val rate: Float
)

data class ZoneVisualState(
    val id: String,
    var colorHex: String = "#3b82f6",
    var targetOpacity: Float = 0f,
    var opacity: Float = 0f,
    var prevOpacity: Float = 0f,
    var rate: Float = 0f
)

data class CalloutState(
    val id: String,
    val target: String,
    val text: String,
    val colorHex: String,
    var remainingTicks: Int? = null
)

data class PulseState(
    val x: Float,
    val y: Float,
    val colorHex: String,
    val maxRadius: Float,
    var progress: Float = 0f,
    var prevProgress: Float = 0f
)

data class CameraTarget(
    val x: Float,
    val y: Float,
    val zoom: Float,
    val durationSec: Float,
    val seq: Int
)

data class EngineTelemetrySnapshot(
    val tick: Int = 0,
    val checksum: Long = 0L,
    val checksumHex: String = "0x00000000",
    val checksumTick: Int = 0,
    val entityCount: Int = 0,
    val pendingCommands: Int = 0,
    val executedCommands: Int = 0,
    val lockstepBlocked: Boolean = false,
    val spatialGridOccupiedCells: Int = 0,
    val spatialGridMaxBucket: Int = 0,
    val autoTriggerEvaluations: Int = 0,
    val autoTriggerHits: Int = 0
)

data class ValidationIssue(
    val stepIndex: Int,
    val field: String,
    val message: String
)

sealed class EngineOrder {
    data class Spawn(
        val id: String,
        val actorId: String,
        val at: Point,
        val faction: Faction,
        val scale: Float? = null
    ) : EngineOrder()

    data class Move(val entityId: String, val to: Point) : EngineOrder()

    data class Construct(
        val id: String,
        val actorId: String,
        val at: Point,
        val faction: Faction,
        val durationSec: Float,
        val scale: Float? = null
    ) : EngineOrder()

    data class Resize(val entityId: String, val scale: Float) : EngineOrder()
    data class Remove(val entityId: String) : EngineOrder()

    data class Strike(
        val attackerId: String? = null,
        val mode: StrikeMode = StrikeMode.MISSILE,
        val from: Point? = null,
        val to: Point,
        val radius: Float? = null,
        val colorHex: String? = null,
        val faction: Faction? = null
    ) : EngineOrder()
}

data class ScenarioSpawnItem(
    val id: String,
    val actor: String,
    val atAnchor: String? = null,
    val atPoint: Point? = null,
    val faction: Faction = Faction.BLUE,
    val scale: Float? = null
)

data class ScenarioStep(
    val atSec: Float? = null,
    val afterEvent: String? = null,
    val cameraFocusAnchor: String? = null,
    val cameraFocusPoint: Point? = null,
    val cameraZoom: Float? = null,
    val cameraDurationSec: Float? = null,
    val captionText: String? = null,
    val sound: SoundId? = null,
    val spawn: List<ScenarioSpawnItem> = emptyList(),
    val moveEntity: String? = null,
    val moveToAnchor: String? = null,
    val moveToPoint: Point? = null,
    val resizeEntity: String? = null,
    val resizeScale: Float? = null,
    val removeEntity: String? = null,
    val constructId: String? = null,
    val constructActor: String? = null,
    val constructAtAnchor: String? = null,
    val constructAtPoint: Point? = null,
    val constructFaction: Faction = Faction.BLUE,
    val constructDurationSec: Float = 2f,
    val constructScale: Float? = null,
    val arrowId: String? = null,
    val arrowFromAnchor: String? = null,
    val arrowFromPoint: Point? = null,
    val arrowToAnchor: String? = null,
    val arrowToPoint: Point? = null,
    val arrowColor: String = "#f59e0b",
    val arrowDashed: Boolean = true,
    val arrowDurationSec: Float = 1.5f,
    val zoneId: String? = null,
    val zoneColor: String = "#3b82f6",
    val zoneOpacity: Float = 0.35f,
    val zoneDurationSec: Float = 1.5f,
    val calloutId: String? = null,
    val calloutTarget: String? = null,
    val calloutText: String? = null,
    val calloutColor: String = "#38bdf8",
    val calloutDurationSec: Float? = null,
    val pulseAtAnchor: String? = null,
    val pulseAtPoint: Point? = null,
    val pulseColor: String = "#ef4444",
    val pulseRadius: Float = 80f,
    val strikeAttacker: String? = null,
    val strikeMode: StrikeMode? = null,
    val strikeFromAnchor: String? = null,
    val strikeFromPoint: Point? = null,
    val strikeToAnchor: String? = null,
    val strikeToPoint: Point? = null,
    val strikeRadius: Float? = null,
    val strikeColor: String? = null
)

data class ScenarioFile(
    val title: String,
    val mapId: String,
    val durationHintSec: Float? = null,
    val timeline: List<ScenarioStep>
)

data class SavedScenarioRecord(
    val id: String,
    val title: String,
    val mapId: String,
    val yaml: String,
    val source: String, // "preset" | "recorded" | "code"
    val updatedAt: Long
)

data class ArmedAbilityState(
    val entityId: String,
    val mode: StrikeMode,
    val radius: Float,
    val colorHex: String,
    val label: String,
    val shortLabel: String
)

data class StudioHudState(
    val simTimeSec: Float = 0f,
    val tick: Int = 0,
    val maxTicks: Int = 1200,
    val caption: String = "",
    val entityCount: Int = 0,
    val executedSteps: Int = 0,
    val totalSteps: Int = 0
)

fun parseHexColor(hex: String?, fallback: Color = Color(0xFF38BDF8)): Color {
    if (hex.isNullOrBlank()) return fallback
    return try {
        val clean = hex.trim().removePrefix("#").removePrefix("0x").removePrefix("0X")
        val full = if (clean.length == 3) {
            clean.map { "$it$it" }.joinToString("")
        } else {
            clean.padEnd(6, '0').take(6)
        }
        Color((0xFF000000L or full.toLong(16)).toInt())
    } catch (_: Exception) {
        fallback
    }
}
