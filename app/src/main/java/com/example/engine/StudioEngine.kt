package com.example.engine

import com.example.core.ActorPack
import com.example.core.ArrowState
import com.example.core.CalloutState
import com.example.core.CameraTarget
import com.example.core.CraterDecal
import com.example.core.Domain
import com.example.core.EngineOrder
import com.example.core.EngineTelemetrySnapshot
import com.example.core.EntityState
import com.example.core.ExplosionState
import com.example.core.Faction
import com.example.core.MapPack
import com.example.core.MuzzleFlashState
import com.example.core.PendingStrike
import com.example.core.Point
import com.example.core.ProjectileState
import com.example.core.PulseState
import com.example.core.ScenarioFile
import com.example.core.SoundId
import com.example.core.StrikeMode
import com.example.core.UnitCombatBehavior
import com.example.core.UnitKind
import com.example.core.ZoneVisualState
import com.example.data.StudioContent
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

class StudioEngine(
    initialMap: MapPack,
    actors: Map<String, ActorPack> = StudioContent.actors
) {
    /** Mutable registry so imported/bundled real 3D assets can be registered at runtime. */
    private val actors: MutableMap<String, ActorPack> = LinkedHashMap(actors)

    fun registerActor(pack: ActorPack) {
        actors[pack.id] = pack
    }

    fun unregisterActor(actorId: String) {
        if (!StudioContent.actors.containsKey(actorId)) actors.remove(actorId)
    }

    fun actorById(actorId: String): ActorPack? = actors[actorId]

    fun allActorsSnapshot(): Map<String, ActorPack> = LinkedHashMap(actors)
    companion object {
        const val TPS = 60
        const val DT = 1f / TPS.toFloat()
        private const val MAX_CRATERS = 42
        private const val MAX_EXPLOSIONS = 48
        private const val MAX_MUZZLES = 40
    }

    var map: MapPack = initialMap
        private set

    var tick: Int = 0
        private set
    val simTimeSec: Float get() = tick * DT
    var maxTicks: Int = 1200
        private set

    var scenario: ScenarioFile? = null
        private set
    private val executedSteps = mutableSetOf<Int>()
    val executedStepCount: Int get() = executedSteps.size
    val totalStepCount: Int get() = scenario?.timeline?.size ?: 0

    var caption: String = ""
        private set
    var cameraTarget: CameraTarget? = null
        private set
    private var cameraSeq = 0

    val entities = linkedMapOf<String, EntityState>()
    val projectiles = mutableListOf<ProjectileState>()
    val muzzleFlashes = mutableListOf<MuzzleFlashState>()
    val explosions = mutableListOf<ExplosionState>()
    val craters = mutableListOf<CraterDecal>()
    val arrows = linkedMapOf<String, ArrowState>()
    val zones = linkedMapOf<String, ZoneVisualState>()
    val callouts = linkedMapOf<String, CalloutState>()
    val pulses = mutableListOf<PulseState>()

    val commandBus = CommandBus(0)
    val spatialGrid = SpatialGrid(96f)
    private var autoTriggerEvaluations = 0
    private var autoTriggerHits = 0
    private var lastChecksum = 0L
    private var lastChecksumTick = 0
    private var nextFxId = 1

    var cameraShakeImpulse: Float = 0f
        private set
    var lastActionPoint: Point? = null
        private set

    var onSound: ((SoundId, String?) -> Unit)? = null
    var onMoveBlocked: ((String, Domain) -> Unit)? = null

    private val autoStrikeRule = LogicBooleanAst.compile("enemyInRange and ammo >= 1 and energy > 15").ast

    init {
        initZonesFromMap(initialMap)
    }

    fun consumeCameraShakeImpulse(): Float {
        val v = cameraShakeImpulse
        cameraShakeImpulse = 0f
        return v
    }

    private fun initZonesFromMap(m: MapPack) {
        zones.clear()
        m.zones.keys.forEach { zId ->
            zones[zId] = ZoneVisualState(id = zId)
        }
    }

    fun setMap(newMap: MapPack) {
        map = newMap
        resetBoard(keepScenario = false)
    }

    fun loadScenario(newScenario: ScenarioFile, newMap: MapPack? = null) {
        if (newMap != null) map = newMap
        scenario = newScenario
        maxTicks = computeScenarioMaxTicks(newScenario)
        resetBoard(keepScenario = true)
    }

    private fun computeScenarioMaxTicks(sc: ScenarioFile): Int {
        sc.durationHintSec?.let { return max(600, (it * TPS).roundToInt() + 180) }
        val maxAt = sc.timeline.mapNotNull { it.atSec }.maxOrNull() ?: 14f
        return max(900, ((maxAt + 6f) * TPS).roundToInt())
    }

    fun resetBoard(keepScenario: Boolean = false) {
        tick = 0
        executedSteps.clear()
        entities.clear()
        projectiles.clear()
        muzzleFlashes.clear()
        explosions.clear()
        craters.clear()
        arrows.clear()
        callouts.clear()
        pulses.clear()
        caption = ""
        cameraTarget = null
        cameraShakeImpulse = 0f
        lastActionPoint = null
        autoTriggerEvaluations = 0
        autoTriggerHits = 0
        commandBus.reset(commandBus.delayTicks)
        initZonesFromMap(map)
        if (!keepScenario) {
            scenario = null
            maxTicks = 1200
        }
        lastChecksum = computeEngineChecksum(tick, entities.values)
        lastChecksumTick = tick
    }

    fun resolveRef(anchorId: String?, pt: Point?): Point? {
        if (anchorId != null) {
            map.anchors[anchorId]?.let { return Point(it.x, it.y) }
            entities[anchorId]?.let { return Point(it.x, it.y) }
        }
        return pt
    }

    fun dispatchOrder(order: EngineOrder, team: String = "blue", customDelay: Int? = null) {
        commandBus.dispatch(tick, order, team, customDelay)
        if ((customDelay ?: commandBus.delayTicks) == 0 && !commandBus.lockstepEnabled) {
            val due = commandBus.drainDueCommands(tick)
            due.forEach { applyOrder(it.order) }
            capturePrevSnapshot()
        }
    }

    fun applyImmediateOrder(order: EngineOrder) {
        applyOrder(order)
    }

    fun seekToTick(targetTick: Int) {
        val sc = scenario ?: return
        val clamped = targetTick.coerceIn(0, maxTicks)
        val savedSound = onSound
        onSound = null
        loadScenario(sc, map)
        for (i in 0 until clamped) {
            stepSimulation()
        }
        onSound = savedSound
    }

    private fun capturePrevSnapshot() {
        for (e in entities.values) {
            e.prevX = e.x
            e.prevY = e.y
            e.prevAngle = e.angle
            e.prevAltitude = e.altitude
            e.prevBankAngle = e.bankAngle
            e.prevBuildProgress = e.buildProgress
        }
        for (p in projectiles) {
            p.prevX = p.x
            p.prevY = p.y
            p.prevAltitude = p.altitude
            p.prevProgress = p.progress
        }
        for (m in muzzleFlashes) m.prevProgress = m.progress
        for (ex in explosions) ex.prevProgress = ex.progress
        for (c in craters) c.prevLife = c.life
        for (a in arrows.values) a.prevProgress = a.progress
        for (z in zones.values) z.prevOpacity = z.opacity
        for (pl in pulses) pl.prevProgress = pl.progress
    }

    fun stepSimulation() {
        // Step 1: Lockstep barrier
        if (!commandBus.canAdvance()) return

        // Step 6 (pre-step snapshot for Double Buffer interpolation)
        capturePrevSnapshot()

        // Step 2: Drain T+Q due commands
        val dueCommands = commandBus.drainDueCommands(tick)
        for (cmd in dueCommands) applyOrder(cmd.order)

        // Step 3: Scenario timeline events (at / after)
        evaluateScenarioTimeline()

        // Step 4: Rebuild spatial hash grid
        spatialGrid.rebuild(entities.values)

        // Step 5: Evaluate LogicBoolean AST stats
        if (tick % 15 == 0 && autoStrikeRule != null) {
            for (e in entities.values) {
                autoTriggerEvaluations++
                val nearby = spatialGrid.queryRadius(e.x, e.y, 260f).any { it.faction != e.faction }
                val ammo = (e.memory["ammo"] as? Number)?.toFloat() ?: 1f
                val ctx = com.example.engine.LogicContext(
                    hp = e.hp, maxHp = e.maxHp, ammo = ammo, energy = e.energy,
                    isMoving = e.isMoving, enemyInRange = nearby, airborne = e.domain == Domain.AIR
                )
                if (LogicBooleanAst.evaluate(autoStrikeRule, ctx)) autoTriggerHits++
            }
        }

        // Steps 7-10: Update entities (kinematics, rotation, build, pending strikes)
        updateEntities()

        // Step 11: Update projectiles
        updateProjectiles()

        // Step 12: Update muzzle flashes, explosions, craters
        updateCombatFx()

        // Step 13: Update arrows, zones, callouts, pulses
        updateOverlays()

        // Step 14: Deterministic checksum & advance tick
        tick++
        if (tick % 10 == 0 || tick == 1) {
            lastChecksum = computeEngineChecksum(tick, entities.values)
            lastChecksumTick = tick
        }
    }

    private fun evaluateScenarioTimeline() {
        val sc = scenario ?: return
        val curSec = tick * DT
        sc.timeline.forEachIndexed { idx, step ->
            if (executedSteps.contains(idx)) return@forEachIndexed
            val shouldFire = when {
                step.atSec != null -> curSec + 1e-4f >= step.atSec
                step.afterEvent != null -> checkAfterEvent(step.afterEvent)
                else -> false
            }
            if (shouldFire) {
                executedSteps.add(idx)
                executeScenarioStep(step)
            }
        }
    }

    private fun checkAfterEvent(eventExpr: String): Boolean {
        val parts = eventExpr.trim().split('.')
        if (parts.size != 2) return false
        val entity = entities[parts[0]] ?: return false
        return when (parts[1].lowercase()) {
            "arrived" -> entity.arrivedTick != null
            "built" -> entity.builtTick != null
            else -> false
        }
    }

    private fun executeScenarioStep(step: com.example.core.ScenarioStep) {
        step.captionText?.let { caption = it }
        step.sound?.let { onSound?.invoke(it, null) }

        if (step.cameraZoom != null || step.cameraFocusAnchor != null || step.cameraFocusPoint != null) {
            val focus = resolveRef(step.cameraFocusAnchor, step.cameraFocusPoint)
                ?: Point(map.width / 2f, map.height / 2f)
            cameraTarget = CameraTarget(
                x = focus.x,
                y = focus.y,
                zoom = step.cameraZoom ?: 1f,
                durationSec = step.cameraDurationSec ?: 1.0f,
                seq = ++cameraSeq
            )
        }

        step.spawn.forEach { sp ->
            val pt = resolveRef(sp.atAnchor, sp.atPoint) ?: return@forEach
            applyOrder(EngineOrder.Spawn(sp.id, sp.actor, pt, sp.faction, sp.scale))
        }

        if (step.constructId != null && step.constructActor != null) {
            val pt = resolveRef(step.constructAtAnchor, step.constructAtPoint)
            if (pt != null) {
                applyOrder(
                    EngineOrder.Construct(
                        step.constructId, step.constructActor, pt,
                        step.constructFaction, step.constructDurationSec, step.constructScale
                    )
                )
            }
        }

        if (step.moveEntity != null) {
            val pt = resolveRef(step.moveToAnchor, step.moveToPoint)
            if (pt != null) applyOrder(EngineOrder.Move(step.moveEntity, pt))
        }

        if (step.resizeEntity != null && step.resizeScale != null) {
            applyOrder(EngineOrder.Resize(step.resizeEntity, step.resizeScale))
        }

        step.removeEntity?.let { applyOrder(EngineOrder.Remove(it)) }

        if (step.arrowId != null) {
            val from = resolveRef(step.arrowFromAnchor, step.arrowFromPoint)
            val to = resolveRef(step.arrowToAnchor, step.arrowToPoint)
            if (from != null && to != null) {
                arrows[step.arrowId] = ArrowState(
                    id = step.arrowId,
                    from = from, to = to,
                    colorHex = step.arrowColor,
                    dashed = step.arrowDashed,
                    progress = 0f,
                    rate = 1f / max(0.15f, step.arrowDurationSec)
                )
            }
        }

        if (step.zoneId != null) {
            val z = zones.getOrPut(step.zoneId) { ZoneVisualState(id = step.zoneId) }
            z.colorHex = step.zoneColor
            z.targetOpacity = step.zoneOpacity
            z.rate = max(0.1f, abs(z.targetOpacity - z.opacity) / max(0.15f, step.zoneDurationSec))
        }

        if (step.calloutId != null && step.calloutTarget != null && step.calloutText != null) {
            callouts[step.calloutId] = CalloutState(
                id = step.calloutId,
                target = step.calloutTarget,
                text = step.calloutText,
                colorHex = step.calloutColor,
                remainingTicks = step.calloutDurationSec?.let { (it * TPS).roundToInt() }
            )
        }

        if (step.pulseAtAnchor != null || step.pulseAtPoint != null) {
            val pt = resolveRef(step.pulseAtAnchor, step.pulseAtPoint)
            if (pt != null) {
                pulses.add(PulseState(pt.x, pt.y, step.pulseColor, step.pulseRadius))
            }
        }

        if (step.strikeMode != null) {
            val to = resolveRef(step.strikeToAnchor, step.strikeToPoint)
            if (to != null) {
                val from = resolveRef(step.strikeFromAnchor, step.strikeFromPoint)
                applyOrder(
                    EngineOrder.Strike(
                        attackerId = step.strikeAttacker,
                        mode = step.strikeMode,
                        from = from,
                        to = to,
                        radius = step.strikeRadius,
                        colorHex = step.strikeColor
                    )
                )
            }
        }
    }

    private fun applyOrder(order: EngineOrder) {
        when (order) {
            is EngineOrder.Spawn -> spawnEntity(order.id, order.actorId, order.at, order.faction, order.scale, 1f, 1f)
            is EngineOrder.Construct -> {
                val rate = 1f / max(0.2f, order.durationSec)
                spawnEntity(order.id, order.actorId, order.at, order.faction, order.scale, 0.05f, rate)
            }
            is EngineOrder.Move -> {
                val e = entities[order.entityId] ?: return
                if (e.kind == UnitKind.BUILDING || e.speed <= 0f) return
                val path = Pathfinding.findPath(map, Point(e.x, e.y), order.to, e.domain)
                if (path.isEmpty()) {
                    onMoveBlocked?.invoke(e.id, e.domain)
                    return
                }
                e.path = path.toMutableList()
                e.isMoving = true
                e.arrivedTick = null
                e.pendingStrike = null
                onSound?.invoke(if (e.domain == Domain.SEA) SoundId.SHIP_HORN else SoundId.MOVE_ORDER, e.actorId)
            }
            is EngineOrder.Resize -> {
                entities[order.entityId]?.let { it.scaleMul = order.scale.coerceIn(0.4f, 3.0f) }
            }
            is EngineOrder.Remove -> {
                entities.remove(order.entityId)
            }
            is EngineOrder.Strike -> executeStrikeOrder(order)
        }
    }

    private fun spawnEntity(
        id: String,
        actorId: String,
        requestedPt: Point,
        faction: Faction,
        scaleMul: Float?,
        buildProgress: Float,
        buildRate: Float
    ) {
        val pack = actors[actorId] ?: return
        val safePt = Pathfinding.findNearestWalkable(map, requestedPt, pack.domain) ?: requestedPt
        val e = EntityState(
            id = id,
            actorId = actorId,
            kind = pack.kind,
            domain = pack.domain,
            faction = faction,
            x = safePt.x,
            y = safePt.y,
            angle = if (faction == Faction.RED) PI.toFloat() else 0f,
            altitude = if (pack.domain == Domain.AIR) 28f else 0f,
            speed = pack.speed,
            turnRate = pack.turnRate,
            scale = pack.scale,
            scaleMul = (scaleMul ?: 1f).coerceIn(0.4f, 3.0f),
            radius = pack.radius,
            buildProgress = buildProgress,
            prevBuildProgress = buildProgress,
            buildRate = buildRate,
            homeX = safePt.x,
            homeY = safePt.y
        )
        entities[id] = e
        lastActionPoint = safePt
        pulses.add(PulseState(safePt.x, safePt.y, faction.colorHex, max(36f, pack.radius * 2.2f)))
        onSound?.invoke(SoundId.SPAWN_POP, actorId)
    }

    private fun executeStrikeOrder(order: EngineOrder.Strike) {
        val attacker = order.attackerId?.let { entities[it] }
        val pack = attacker?.let { actors[it.actorId] }
        val mode = order.mode
        val colorHex = order.colorHex ?: pack?.ability?.accentColorHex ?: "#f97316"
        val radius = order.radius ?: pack?.ability?.radius ?: 54f
        val fromPt = order.from ?: attacker?.let { Point(it.x, it.y) } ?: Point(order.to.x - 160f, order.to.y - 120f)
        val faction = order.faction ?: attacker?.faction ?: Faction.BLUE
        val profileId = pack?.identity?.explosionProfileId
        lastActionPoint = order.to

        if (attacker != null && pack?.behavior == UnitCombatBehavior.KAMIKAZE && mode == StrikeMode.AIRSTRIKE) {
            attacker.pendingStrike = PendingStrike(
                to = order.to,
                radius = radius,
                mode = mode,
                colorHex = colorHex,
                returnTo = Point(attacker.x, attacker.y),
                expendsAttacker = true,
                explosionProfileId = profileId
            )
            attacker.path = mutableListOf(order.to)
            attacker.isMoving = true
            onSound?.invoke(SoundId.JET_TAKEOFF, attacker.actorId)
            return
        }

        if (attacker != null) {
            attacker.angle = atan2(order.to.y - attacker.y, order.to.x - attacker.x)
            attacker.fireAnimTimer = 0.5f
        }

        when {
            pack?.behavior == UnitCombatBehavior.CARRIER_SORTIE && mode == StrikeMode.AIRSTRIKE -> {
                spawnMuzzle(fromPt.x, fromPt.y, attacker?.angle ?: 0f, "catapult", attacker?.actorId, "#e0f2fe")
                onSound?.invoke(SoundId.JET_TAKEOFF, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                val dur = (dist / 290f).coerceIn(1.0f, 3.2f)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "bomb",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = dur,
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId,
                        sourceKind = UnitKind.AIR,
                        sourceScale = 1.0f
                    )
                )
            }
            mode == StrikeMode.SCAN -> {
                pulses.add(PulseState(order.to.x, order.to.y, colorHex, max(85f, radius * 1.4f)))
                onSound?.invoke(SoundId.RADAR_PING, attacker?.actorId)
                // Clear obstacle cells inside radius if HET Dozer
                if (attacker?.actorId == "het_dozer") {
                    for (gy in 0 until map.rows) {
                        for (gx in 0 until map.cols) {
                            val cx = (gx + 0.5f) * map.cellSize
                            val cy = (gy + 0.5f) * map.cellSize
                            if (hypot(cx - order.to.x, cy - order.to.y) <= radius &&
                                map.navGrid[gy * map.cols + gx] == 2
                            ) {
                                map.navGrid[gy * map.cols + gx] = 0
                            }
                        }
                    }
                    spawnExplosion(order.to.x, order.to.y, radius * 0.55f, colorHex, "engineer", attacker.actorId, profileId)
                }
            }
            mode == StrikeMode.BULLET -> {
                val isCram = attacker?.actorId == "cram_phalanx"
                val count = if (isCram) 8 else 5
                val muzzleAng = atan2(order.to.y - fromPt.y, order.to.x - fromPt.x)
                spawnMuzzle(fromPt.x, fromPt.y, muzzleAng, "bullet", attacker?.actorId, colorHex)
                onSound?.invoke(SoundId.GUNFIRE_BURST, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                val baseDur = (dist / (if (isCram) 680f else 560f)).coerceIn(0.24f, 0.9f)
                for (i in 0 until count) {
                    val spread = if (isCram) 14f else 10f
                    val ox = ((i % 3) - 1) * spread * 0.5f
                    val oy = (((i + 1) % 3) - 1) * spread * 0.5f
                    projectiles.add(
                        ProjectileState(
                            id = "proj_${nextFxId++}",
                            mode = "bullet",
                            x = fromPt.x, y = fromPt.y,
                            startX = fromPt.x, startY = fromPt.y,
                            targetX = order.to.x + ox, targetY = order.to.y + oy,
                            delaySec = i * (if (isCram) 0.055f else 0.085f),
                            durationSec = baseDur,
                            radius = if (i == count - 1) radius else radius * 0.65f,
                            colorHex = colorHex,
                            faction = faction,
                            impactDamage = i == count - 1,
                            actorId = attacker?.actorId,
                            explosionProfileId = profileId
                        )
                    )
                }
            }
            mode == StrikeMode.INTERCEPTOR -> {
                val ang = atan2(order.to.y - fromPt.y, order.to.x - fromPt.x)
                spawnMuzzle(fromPt.x, fromPt.y, ang, "missile", attacker?.actorId, "#bae6fd")
                onSound?.invoke(SoundId.MISSILE_LAUNCH, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "interceptor",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = (dist / 420f).coerceIn(0.45f, 1.8f),
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId
                    )
                )
            }
            mode == StrikeMode.TORPEDO -> {
                onSound?.invoke(SoundId.TORPEDO_LAUNCH, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "torpedo",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = (dist / 150f).coerceIn(0.8f, 3.8f),
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId
                    )
                )
            }
            mode == StrikeMode.ARTILLERY -> {
                val ang = atan2(order.to.y - fromPt.y, order.to.x - fromPt.x)
                spawnMuzzle(fromPt.x, fromPt.y, ang, "artillery", attacker?.actorId, colorHex)
                onSound?.invoke(SoundId.ARTILLERY_FIRE, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "artillery",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = (dist / 220f).coerceIn(0.9f, 2.8f),
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId
                    )
                )
            }
            mode == StrikeMode.SHELL -> {
                val ang = atan2(order.to.y - fromPt.y, order.to.x - fromPt.x)
                spawnMuzzle(fromPt.x, fromPt.y, ang, "cannon", attacker?.actorId, colorHex)
                onSound?.invoke(SoundId.CANNON_FIRE, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "shell",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = (dist / 360f).coerceIn(0.35f, 1.4f),
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId
                    )
                )
            }
            else -> {
                // MISSILE / default AIRSTRIKE
                val ang = atan2(order.to.y - fromPt.y, order.to.x - fromPt.x)
                spawnMuzzle(fromPt.x, fromPt.y, ang, "missile", attacker?.actorId, colorHex)
                onSound?.invoke(SoundId.MISSILE_LAUNCH, attacker?.actorId)
                val dist = hypot(order.to.x - fromPt.x, order.to.y - fromPt.y)
                projectiles.add(
                    ProjectileState(
                        id = "proj_${nextFxId++}",
                        mode = "missile",
                        x = fromPt.x, y = fromPt.y,
                        startX = fromPt.x, startY = fromPt.y,
                        targetX = order.to.x, targetY = order.to.y,
                        durationSec = (dist / 290f).coerceIn(0.65f, 2.5f),
                        radius = radius,
                        colorHex = colorHex,
                        faction = faction,
                        actorId = attacker?.actorId,
                        explosionProfileId = profileId
                    )
                )
            }
        }
    }

    private fun updateEntities() {
        val toRemove = mutableListOf<String>()
        for (e in entities.values) {
            // Build progress
            if (e.buildProgress < 1f) {
                e.buildProgress = min(1f, e.buildProgress + e.buildRate * DT)
                if (e.buildProgress >= 1f && e.builtTick == null) {
                    e.builtTick = tick
                    onSound?.invoke(SoundId.BUILD_COMPLETE, e.actorId)
                }
            }
            if (e.fireAnimTimer > 0f) e.fireAnimTimer = max(0f, e.fireAnimTimer - DT)
            e.energy = min(100f, e.energy + 3f * DT)

            val pending = e.pendingStrike
            if (e.path.isNotEmpty() && e.buildProgress >= 1f) {
                val target = e.path.first()
                val dx = target.x - e.x
                val dy = target.y - e.y
                val dist = hypot(dx, dy)
                val desiredAngle = atan2(dy, dx)
                val diff = angleDiffRad(desiredAngle, e.angle)
                val maxTurn = e.turnRate * DT * (if (e.domain == Domain.AIR) 2.2f else 1.6f)
                e.angle = normalizeAngleRad(e.angle + diff.coerceIn(-maxTurn, maxTurn))
                if (e.domain == Domain.AIR) {
                    e.bankAngle = (diff * 0.7f).coerceIn(-0.48f, 0.48f)
                    if (pending != null && pending.expendsAttacker) {
                        val totalDist = max(1f, hypot(pending.to.x - pending.returnTo.x, pending.to.y - pending.returnTo.y))
                        e.diveProgress = (1f - dist / totalDist).coerceIn(0f, 1f)
                        e.altitude = max(2f, 28f * (1f - e.diveProgress * e.diveProgress))
                    } else {
                        e.altitude = 28f
                    }
                }
                val stepDist = e.speed * DT * (if (pending?.expendsAttacker == true) 1.35f else 1f)
                e.currentSpeed = e.speed
                if (dist <= max(4f, stepDist)) {
                    e.x = target.x
                    e.y = target.y
                    e.path.removeAt(0)
                    if (e.path.isEmpty()) {
                        e.isMoving = false
                        e.currentSpeed = 0f
                        e.arrivedTick = tick
                        if (pending != null && pending.expendsAttacker) {
                            spawnExplosion(pending.to.x, pending.to.y, pending.radius, pending.colorHex, "he_frag", e.actorId, pending.explosionProfileId)
                            applySplashDamage(pending.to.x, pending.to.y, pending.radius, e.faction, 70f)
                            toRemove.add(e.id)
                            e.pendingStrike = null
                        }
                    }
                } else {
                    e.x += (dx / dist) * stepDist
                    e.y += (dy / dist) * stepDist
                }
            } else {
                e.currentSpeed = max(0f, e.currentSpeed - e.speed * 2.5f * DT)
                if (e.domain == Domain.AIR) {
                    e.bankAngle *= 0.9f
                    e.altitude = 28f + sin(tick * 0.06f) * 1.5f
                }
            }
        }
        for (id in toRemove) entities.remove(id)
    }

    private fun updateProjectiles() {
        val it = projectiles.iterator()
        while (it.hasNext()) {
            val p = it.next()
            if (p.delaySec > 0f) {
                p.delaySec = max(0f, p.delaySec - DT)
                continue
            }
            p.progress = min(1f, p.progress + DT / max(0.08f, p.durationSec))
            val t = p.progress
            val easeT = if (p.mode == "bullet") t else t * t * (3f - 2f * t) * 0.35f + t * 0.65f
            p.x = p.startX + (p.targetX - p.startX) * easeT
            p.y = p.startY + (p.targetY - p.startY) * easeT
            val arcH = when (p.mode) {
                "artillery" -> 115f
                "missile", "interceptor" -> 64f
                "bomb" -> 78f
                "shell" -> 20f
                else -> 0f
            }
            p.altitude = sin(t * PI.toFloat()) * arcH
            if (p.progress >= 1f) {
                if (p.impactDamage) {
                    spawnExplosion(p.targetX, p.targetY, p.radius, p.colorHex, p.mode, p.actorId, p.explosionProfileId)
                    applySplashDamage(p.targetX, p.targetY, p.radius, p.faction, if (p.mode == "bullet") 16f else 42f)
                } else {
                    explosions.add(
                        ExplosionState(
                            id = "fx_${nextFxId++}",
                            x = p.targetX, y = p.targetY,
                            maxRadius = p.radius * 0.5f,
                            colorHex = p.colorHex,
                            kind = p.mode,
                            actorId = p.actorId,
                            explosionProfileId = p.explosionProfileId,
                            surface = surfaceAt(p.targetX, p.targetY, p.mode)
                        )
                    )
                }
                it.remove()
            }
        }
    }

    private fun surfaceAt(x: Float, y: Float, mode: String): String {
        if (mode == "interceptor") return "air"
        val gx = (x / map.cellSize).toInt().coerceIn(0, map.cols - 1)
        val gy = (y / map.cellSize).toInt().coerceIn(0, map.rows - 1)
        return if (map.navGrid[gy * map.cols + gx] == 1) "water" else "land"
    }

    private fun spawnMuzzle(x: Float, y: Float, angle: Float, kind: String, actorId: String?, colorHex: String) {
        if (muzzleFlashes.size >= MAX_MUZZLES) muzzleFlashes.removeAt(0)
        muzzleFlashes.add(MuzzleFlashState(x, y, angle, kind, actorId, colorHex))
    }

    private fun spawnExplosion(
        x: Float,
        y: Float,
        radius: Float,
        colorHex: String,
        kind: String,
        actorId: String?,
        profileId: String?
    ) {
        val profile = profileId?.let { StudioContent.explosionProfiles[it] }
        val surf = surfaceAt(x, y, kind)
        if (explosions.size >= MAX_EXPLOSIONS) explosions.removeAt(0)
        explosions.add(
            ExplosionState(
                id = "ex_${nextFxId++}",
                x = x, y = y,
                maxRadius = max(radius, profile?.baseRadius ?: radius),
                colorHex = profile?.ringColorHex ?: colorHex,
                kind = kind,
                actorId = actorId,
                explosionProfileId = profileId,
                surface = surf
            )
        )
        if ((profile?.leavesCrater == true || kind in listOf("bomb", "missile", "artillery")) && surf == "land") {
            if (craters.size >= MAX_CRATERS) craters.removeAt(0)
            craters.add(CraterDecal(x, y, max(10f, radius * 0.42f), life = 18f, maxLife = 18f))
        }
        lastActionPoint = Point(x, y)
        cameraShakeImpulse = max(cameraShakeImpulse, (radius / 55f).coerceIn(0.3f, 1.5f))
        onSound?.invoke(SoundId.EXPLOSION, actorId)
    }

    private fun applySplashDamage(x: Float, y: Float, radius: Float, sourceFaction: Faction, damage: Float) {
        val targets = spatialGrid.queryRadius(x, y, radius * 1.1f)
        for (e in targets) {
            if (e.faction == sourceFaction) continue
            val d = hypot(e.x - x, e.y - y)
            val falloff = (1f - d / (radius * 1.2f)).coerceIn(0.25f, 1f)
            e.hp = max(10f, e.hp - damage * falloff)
        }
    }

    private fun updateCombatFx() {
        val mIt = muzzleFlashes.iterator()
        while (mIt.hasNext()) {
            val m = mIt.next()
            m.progress = min(1f, m.progress + DT * 4.5f)
            if (m.progress >= 1f) mIt.remove()
        }
        val eIt = explosions.iterator()
        while (eIt.hasNext()) {
            val ex = eIt.next()
            ex.progress = min(1f, ex.progress + DT * (if (ex.kind == "bullet") 2.2f else 0.92f))
            if (ex.progress >= 1f) eIt.remove()
        }
        val cIt = craters.iterator()
        while (cIt.hasNext()) {
            val c = cIt.next()
            c.life -= DT
            if (c.life <= 0f) cIt.remove()
        }
    }

    private fun updateOverlays() {
        for (a in arrows.values) {
            if (a.progress < 1f) a.progress = min(1f, a.progress + a.rate * DT)
        }
        for (z in zones.values) {
            if (z.opacity < z.targetOpacity) z.opacity = min(z.targetOpacity, z.opacity + z.rate * DT)
            else if (z.opacity > z.targetOpacity) z.opacity = max(z.targetOpacity, z.opacity - z.rate * DT)
        }
        val callIt = callouts.entries.iterator()
        while (callIt.hasNext()) {
            val c = callIt.next().value
            val rem = c.remainingTicks
            if (rem != null) {
                if (rem <= 1) callIt.remove() else c.remainingTicks = rem - 1
            }
        }
        val pIt = pulses.iterator()
        while (pIt.hasNext()) {
            val pl = pIt.next()
            pl.progress = min(1f, pl.progress + DT * 0.9f)
            if (pl.progress >= 1f) pIt.remove()
        }
    }

    fun getTelemetrySnapshot(): EngineTelemetrySnapshot {
        val busSnap = commandBus.getSnapshot(tick)
        val gridStats = spatialGrid.getStats()
        return EngineTelemetrySnapshot(
            tick = tick,
            checksum = lastChecksum,
            checksumHex = formatChecksumHex(lastChecksum),
            checksumTick = lastChecksumTick,
            entityCount = entities.size,
            pendingCommands = busSnap.pendingCount,
            executedCommands = busSnap.executedCount,
            lockstepBlocked = busSnap.lockstepBlocked,
            spatialGridOccupiedCells = gridStats.occupiedCells,
            spatialGridMaxBucket = gridStats.maxBucketSize,
            autoTriggerEvaluations = autoTriggerEvaluations,
            autoTriggerHits = autoTriggerHits
        )
    }
}
