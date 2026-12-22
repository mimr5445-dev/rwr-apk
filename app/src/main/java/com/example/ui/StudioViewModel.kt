package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.ArmedAbilityState
import com.example.core.Domain
import com.example.core.EngineOrder
import com.example.core.EngineTelemetrySnapshot
import com.example.core.Faction
import com.example.core.GameLifecycleState
import com.example.core.GameStateMachine
import com.example.core.MapPack
import com.example.core.Point
import com.example.core.RunSummarySnapshot
import com.example.core.SavedScenarioRecord
import com.example.core.StrikeLockPhase
import com.example.core.StudioHudState
import com.example.core.ValidationIssue
import com.example.core.getCameraPresetById
import com.example.data.ActionRecorder
import com.example.data.ScenarioParser
import com.example.data.StudioContent
import com.example.data.StudioRepository
import com.example.engine.SoundEngine
import com.example.engine.StudioEngine
import com.example.ui.canvas.CameraController
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlin.math.hypot
import kotlin.math.max

data class StudioUiState(
    val lifecycleState: GameLifecycleState = GameLifecycleState.TITLE_MENU,
    val summarySnapshot: RunSummarySnapshot? = null,
    val activeMapId: String = "geopolitics_strait",
    val activeScenarioTitle: String = "عمليات حاملة الطائرات نيميتز والمسيّرات الانقضاضية",
    val isPlaying: Boolean = true,
    val simSpeed: Float = 1f,
    val muted: Boolean = false,
    val unitScale: Float = 1f,
    val placementScale: Float = 1f,
    val activeFaction: Faction = Faction.BLUE,
    val showAnchors: Boolean = true,
    val cinematicEnabled: Boolean = false,
    val cinematicPresetId: String = "preset_standard",
    val cameraBearingDeg: Float = 0f,
    val cameraTiltDeg: Float = 0f,
    val cameraZoom: Float = 1f,
    val hudCollapsed: Boolean = false,
    val unitsDockOpen: Boolean = false,
    val toolsDockOpen: Boolean = false,
    val selectedEntityId: String? = null,
    val placingActorId: String? = null,
    val armedAbility: ArmedAbilityState? = null,
    val lockPhase: StrikeLockPhase = StrikeLockPhase.IDLE,
    val lockProgress: Float = 0f,
    val isRecording: Boolean = false,
    val recordedStepCount: Int = 0,
    val yamlText: String = StudioContent.presetScenarios["air_sea_strike"].orEmpty(),
    val syntaxError: String? = null,
    val validationIssues: List<ValidationIssue> = emptyList(),
    val savedScenarios: List<SavedScenarioRecord> = emptyList(),
    val hud: StudioHudState = StudioHudState(),
    val telemetry: EngineTelemetrySnapshot = EngineTelemetrySnapshot(),
    val toastMessage: String? = null,
    val identityActorId: String? = null,
    val showcaseActorId: String? = null,
    val showSpecModal: Boolean = false,
    val showTechLabModal: Boolean = false
)

class StudioViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = StudioRepository(application)
    val soundEngine = SoundEngine(application)
    val recorder = ActionRecorder()
    val stateMachine = GameStateMachine(GameLifecycleState.TITLE_MENU)
    val camera = CameraController()

    val allMaps: List<MapPack> = StudioContent.maps.values.toList()
    val allActors = StudioContent.actors.values.toList()

    private val defaultPresetRecords: List<SavedScenarioRecord> = listOf(
        SavedScenarioRecord(
            id = "preset_air_sea_strike",
            title = "عمليات نيميتز والمسيّرات الانقضاضية",
            mapId = "geopolitics_strait",
            yaml = StudioContent.presetScenarios["air_sea_strike"].orEmpty(),
            source = "preset",
            updatedAt = 0L
        ),
        SavedScenarioRecord(
            id = "preset_valley_advance",
            title = "عملية عبور الجسر وتأمين المرتفع",
            mapId = "tactical_valley",
            yaml = StudioContent.presetScenarios["valley_advance"].orEmpty(),
            source = "preset",
            updatedAt = 0L
        ),
        SavedScenarioRecord(
            id = "preset_world_demo",
            title = "الملاحة العالمية الحية",
            mapId = "world_live",
            yaml = StudioContent.presetScenarios["world_demo"].orEmpty(),
            source = "preset",
            updatedAt = 0L
        )
    )

    private var customScenarios = listOf<SavedScenarioRecord>()
    private var nextUserUnitSeq = 1
    private var toastJob: Job? = null

    val engine: StudioEngine = StudioEngine(StudioContent.maps.getValue("geopolitics_strait"))

    private val _uiState = MutableStateFlow(
        StudioUiState(savedScenarios = defaultPresetRecords)
    )
    val uiState: StateFlow<StudioUiState> = _uiState.asStateFlow()

    val activeMap: MapPack
        get() = StudioContent.maps[_uiState.value.activeMapId] ?: allMaps.first()

    init {
        engine.onSound = { soundId, actorId ->
            soundEngine.play(soundId, actorId)
        }
        engine.onMoveBlocked = { _, domain ->
            val msg = if (domain == Domain.SEA) "لا يمكن إبحار السفينة على اليابسة" else "المسار مسدود أو الهدف غير صالح"
            showToast(msg)
        }

        // Load initial scenario
        runYamlInternal(StudioContent.presetScenarios["air_sea_strike"].orEmpty(), startPlaying = false)

        // Restore persisted preferences
        viewModelScope.launch {
            val prefs = repository.preferencesFlow.first()
            soundEngine.muted = prefs.muted
            customScenarios = prefs.savedScenarios
            _uiState.value = _uiState.value.copy(
                muted = prefs.muted,
                unitScale = prefs.unitScale,
                cinematicPresetId = prefs.cinematicPresetId,
                savedScenarios = defaultPresetRecords + customScenarios
            )
        }
    }

    override fun onCleared() {
        soundEngine.release()
        super.onCleared()
    }

    fun showToast(message: String) {
        toastJob?.cancel()
        _uiState.value = _uiState.value.copy(toastMessage = message)
        toastJob = viewModelScope.launch {
            delay(2600L)
            _uiState.value = _uiState.value.copy(toastMessage = null)
        }
    }

    fun refreshHudFromEngine() {
        val hud = StudioHudState(
            simTimeSec = engine.simTimeSec,
            tick = engine.tick,
            maxTicks = engine.maxTicks,
            caption = engine.caption,
            entityCount = engine.entities.size,
            executedSteps = engine.executedStepCount,
            totalSteps = engine.totalStepCount
        )
        _uiState.value = _uiState.value.copy(
            hud = hud,
            telemetry = engine.getTelemetrySnapshot()
        )
    }

    fun startStudio() {
        val next = stateMachine.startGame()
        _uiState.value = _uiState.value.copy(lifecycleState = next, isPlaying = true)
    }

    fun togglePauseMenu() {
        val next = stateMachine.togglePause()
        _uiState.value = _uiState.value.copy(
            lifecycleState = next,
            isPlaying = next == GameLifecycleState.PLAYING
        )
    }

    fun resumeFromPause() {
        val next = stateMachine.resumeGame()
        _uiState.value = _uiState.value.copy(lifecycleState = next, isPlaying = true)
    }

    fun returnToTitle() {
        val next = stateMachine.returnToTitle()
        _uiState.value = _uiState.value.copy(lifecycleState = next, isPlaying = false)
    }

    fun selectMap(mapId: String) {
        val m = StudioContent.maps[mapId] ?: return
        engine.setMap(m)
        _uiState.value = _uiState.value.copy(
            activeMapId = m.id,
            activeScenarioTitle = "وضع حر — ${m.title}",
            selectedEntityId = null,
            placingActorId = null,
            armedAbility = null,
            syntaxError = null,
            validationIssues = emptyList()
        )
        refreshHudFromEngine()
        showToast("تم التبديل إلى: ${m.title}")
    }

    fun togglePlay() {
        _uiState.value = _uiState.value.copy(isPlaying = !_uiState.value.isPlaying)
    }

    fun setSimSpeed(speed: Float) {
        _uiState.value = _uiState.value.copy(simSpeed = speed)
    }

    fun toggleMute() {
        val next = !_uiState.value.muted
        soundEngine.muted = next
        _uiState.value = _uiState.value.copy(muted = next)
        viewModelScope.launch { repository.setMuted(next) }
    }

    fun setUnitScale(scale: Float) {
        _uiState.value = _uiState.value.copy(unitScale = scale)
        viewModelScope.launch { repository.setUnitScale(scale) }
    }

    fun setPlacementScale(scale: Float) {
        _uiState.value = _uiState.value.copy(placementScale = scale)
    }

    fun selectFaction(faction: Faction) {
        _uiState.value = _uiState.value.copy(activeFaction = faction)
    }

    fun toggleAnchors() {
        _uiState.value = _uiState.value.copy(showAnchors = !_uiState.value.showAnchors)
    }

    fun toggleHudCollapsed() {
        _uiState.value = _uiState.value.copy(hudCollapsed = !_uiState.value.hudCollapsed)
    }

    fun toggleUnitsDock() {
        val next = !_uiState.value.unitsDockOpen
        _uiState.value = _uiState.value.copy(unitsDockOpen = next, toolsDockOpen = if (next) false else _uiState.value.toolsDockOpen)
    }

    fun toggleToolsDock() {
        val next = !_uiState.value.toolsDockOpen
        _uiState.value = _uiState.value.copy(toolsDockOpen = next, unitsDockOpen = if (next) false else _uiState.value.unitsDockOpen)
    }

    fun toggleCinematic() {
        val next = !_uiState.value.cinematicEnabled
        _uiState.value = _uiState.value.copy(
            cinematicEnabled = next,
            unitsDockOpen = if (next) false else _uiState.value.unitsDockOpen,
            toolsDockOpen = if (next) false else _uiState.value.toolsDockOpen
        )
    }

    fun selectCinematicPreset(presetId: String) {
        val p = getCameraPresetById(presetId)
        _uiState.value = _uiState.value.copy(
            cinematicPresetId = p.id,
            cameraBearingDeg = p.settings.bearingDeg,
            cameraTiltDeg = p.settings.tiltDeg
        )
        viewModelScope.launch { repository.setCinematicPreset(p.id) }
        showToast("وضع الكاميرا: ${p.name}")
    }

    fun setBearingTilt(bearingDeg: Float, tiltDeg: Float) {
        _uiState.value = _uiState.value.copy(cameraBearingDeg = bearingDeg, cameraTiltDeg = tiltDeg)
    }

    fun onCameraZoomChanged(zoom: Float) {
        if (kotlin.math.abs(_uiState.value.cameraZoom - zoom) > 0.01f) {
            _uiState.value = _uiState.value.copy(cameraZoom = zoom)
        }
    }

    fun onLockStateChanged(phase: StrikeLockPhase, progress: Float) {
        _uiState.value = _uiState.value.copy(lockPhase = phase, lockProgress = progress)
    }

    fun selectActorToPlace(actorId: String) {
        val next = if (_uiState.value.placingActorId == actorId) null else actorId
        _uiState.value = _uiState.value.copy(placingActorId = next, armedAbility = null)
    }

    fun cancelPlacementOrArm() {
        _uiState.value = _uiState.value.copy(placingActorId = null, armedAbility = null, lockPhase = StrikeLockPhase.IDLE, lockProgress = 0f)
    }

    fun clearBoard() {
        engine.resetBoard(keepScenario = false)
        _uiState.value = _uiState.value.copy(
            selectedEntityId = null,
            armedAbility = null,
            placingActorId = null,
            activeScenarioTitle = "خريطة فارغة"
        )
        refreshHudFromEngine()
        showToast("تم مسح جميع الوحدات")
    }

    fun restartScenario() {
        val sc = engine.scenario
        if (sc != null) {
            engine.loadScenario(sc, StudioContent.maps[sc.mapId])
        } else {
            runYamlInternal(_uiState.value.yamlText, startPlaying = true)
        }
        val next = stateMachine.startGame()
        _uiState.value = _uiState.value.copy(lifecycleState = next, isPlaying = true, selectedEntityId = null, armedAbility = null)
        refreshHudFromEngine()
    }

    fun seekToTick(targetTick: Int) {
        engine.seekToTick(targetTick)
        refreshHudFromEngine()
    }

    fun setCommandDelayTicks(q: Int) {
        engine.commandBus.delayTicks = q
        showToast("تأخير Lockstep: T+$q")
    }

    fun onMapTap(worldPt: Point) {
        val st = _uiState.value
        val armed = st.armedAbility
        if (armed != null) {
            engine.dispatchOrder(
                EngineOrder.Strike(
                    attackerId = armed.entityId,
                    mode = armed.mode,
                    to = worldPt,
                    radius = armed.radius,
                    colorHex = armed.colorHex
                )
            )
            if (recorder.isRecording) {
                recorder.recordStrike(armed.mode, worldPt, armed.entityId, armed.radius, armed.colorHex)
                _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
            }
            _uiState.value = _uiState.value.copy(armedAbility = null)
            return
        }

        val placing = st.placingActorId
        if (placing != null) {
            val id = "${placing}_${nextUserUnitSeq++}"
            engine.dispatchOrder(EngineOrder.Spawn(id, placing, worldPt, st.activeFaction, st.placementScale))
            if (recorder.isRecording) {
                recorder.recordSpawn(id, placing, worldPt, st.activeFaction, st.placementScale)
                _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
            }
            _uiState.value = _uiState.value.copy(selectedEntityId = id, placingActorId = null)
            refreshHudFromEngine()
            return
        }

        // Hit-test entities
        val hit = engine.entities.values.reversed().firstOrNull { e ->
            val r = max(22f, e.radius * e.scaleMul * engine.map.unitScaleMultiplier * st.unitScale * 1.15f)
            hypot(worldPt.x - e.x, worldPt.y - e.y) <= r
        }
        if (hit != null) {
            _uiState.value = _uiState.value.copy(selectedEntityId = hit.id)
        } else if (st.selectedEntityId != null) {
            engine.dispatchOrder(EngineOrder.Move(st.selectedEntityId, worldPt))
            if (recorder.isRecording) {
                recorder.recordMove(st.selectedEntityId, worldPt)
                _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
            }
        }
    }

    fun onMapLockedStrike(worldPt: Point, boostedRadius: Float) {
        val armed = _uiState.value.armedAbility ?: return
        engine.dispatchOrder(
            EngineOrder.Strike(
                attackerId = armed.entityId,
                mode = armed.mode,
                to = worldPt,
                radius = boostedRadius,
                colorHex = armed.colorHex
            )
        )
        if (recorder.isRecording) {
            recorder.recordStrike(armed.mode, worldPt, armed.entityId, boostedRadius, armed.colorHex)
            _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        }
        _uiState.value = _uiState.value.copy(armedAbility = null, lockPhase = StrikeLockPhase.IDLE, lockProgress = 0f)
        showToast("إطلاق بقفل مؤكد (+25% مدى)")
    }

    fun toggleArmSelectedAbility() {
        val selId = _uiState.value.selectedEntityId ?: return
        val entity = engine.entities[selId] ?: return
        val actor = StudioContent.actors[entity.actorId] ?: return
        val already = _uiState.value.armedAbility?.entityId == selId
        _uiState.value = _uiState.value.copy(
            armedAbility = if (already) null else ArmedAbilityState(
                entityId = selId,
                mode = actor.ability.mode,
                radius = actor.ability.radius,
                colorHex = actor.ability.accentColorHex,
                label = actor.ability.label,
                shortLabel = actor.ability.shortLabel
            ),
            placingActorId = null
        )
    }

    fun scaleSelected(delta: Float) {
        val selId = _uiState.value.selectedEntityId ?: return
        val entity = engine.entities[selId] ?: return
        val next = (entity.scaleMul + delta).coerceIn(0.4f, 3.0f)
        engine.dispatchOrder(EngineOrder.Resize(selId, next))
        if (recorder.isRecording) {
            recorder.recordResize(selId, next)
            _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        }
        refreshHudFromEngine()
    }

    fun deleteSelected() {
        val selId = _uiState.value.selectedEntityId ?: return
        engine.dispatchOrder(EngineOrder.Remove(selId))
        if (recorder.isRecording) {
            recorder.recordRemove(selId)
            _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        }
        _uiState.value = _uiState.value.copy(selectedEntityId = null, armedAbility = null)
        refreshHudFromEngine()
    }

    fun deselectEntity() {
        _uiState.value = _uiState.value.copy(selectedEntityId = null, armedAbility = null)
    }

    // Recorder
    fun startRecording() {
        recorder.start(_uiState.value.activeMapId, camera.x, camera.y, camera.zoom)
        _uiState.value = _uiState.value.copy(isRecording = true, recordedStepCount = recorder.stepCount)
        showToast("بدأ تسجيل السيناريو الحي")
    }

    fun stopRecording() {
        recorder.stop()
        val yaml = recorder.toYaml("سيناريو مسجل (${_uiState.value.activeMapId})")
        _uiState.value = _uiState.value.copy(isRecording = false, yamlText = yaml)
        showToast("تم توليد YAML من التسجيل")
    }

    fun recordCameraKeyframe() {
        recorder.recordCamera(camera.x, camera.y, camera.zoom)
        _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        showToast("تم تسجيل لقطة كاميرا")
    }

    fun recordPulseAtCamera() {
        recorder.recordPulse(Point(camera.x, camera.y))
        _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        showToast("تم تسجيل نبضة تنبيه")
    }

    fun recordCaption(text: String) {
        recorder.recordCaption(text)
        _uiState.value = _uiState.value.copy(recordedStepCount = recorder.stepCount)
        showToast("تم تسجيل نص الشرح")
    }

    // YAML & Scenarios
    fun updateYamlText(text: String) {
        _uiState.value = _uiState.value.copy(yamlText = text)
    }

    fun runYaml() {
        runYamlInternal(_uiState.value.yamlText, startPlaying = true)
    }

    private fun runYamlInternal(yaml: String, startPlaying: Boolean) {
        val result = ScenarioParser.parse(yaml, StudioContent.maps, StudioContent.actors)
        if (result.syntaxError != null || result.scenario == null) {
            _uiState.value = _uiState.value.copy(syntaxError = result.syntaxError, validationIssues = emptyList())
            showToast("خطأ في قراءة YAML")
            return
        }
        val sc = result.scenario
        val targetMap = StudioContent.maps[sc.mapId] ?: activeMap
        engine.loadScenario(sc, targetMap)
        _uiState.value = _uiState.value.copy(
            activeMapId = targetMap.id,
            activeScenarioTitle = sc.title,
            yamlText = yaml,
            syntaxError = null,
            validationIssues = result.issues,
            selectedEntityId = null,
            armedAbility = null,
            placingActorId = null,
            isPlaying = if (startPlaying) true else _uiState.value.isPlaying
        )
        refreshHudFromEngine()
        if (startPlaying) showToast("تم تشغيل: ${sc.title}")
    }

    fun saveCurrentYaml() {
        val result = ScenarioParser.parse(_uiState.value.yamlText, StudioContent.maps, StudioContent.actors)
        if (result.scenario == null) {
            showToast("صحّح أخطاء YAML قبل الحفظ")
            return
        }
        val rec = SavedScenarioRecord(
            id = "usr_${System.currentTimeMillis()}",
            title = result.scenario.title,
            mapId = result.scenario.mapId,
            yaml = _uiState.value.yamlText,
            source = "code",
            updatedAt = System.currentTimeMillis()
        )
        customScenarios = listOf(rec) + customScenarios
        _uiState.value = _uiState.value.copy(savedScenarios = defaultPresetRecords + customScenarios)
        viewModelScope.launch { repository.saveScenarios(customScenarios) }
        showToast("تم حفظ السيناريو محلياً")
    }

    fun loadScenario(record: SavedScenarioRecord) {
        runYamlInternal(record.yaml, startPlaying = true)
    }

    fun deleteScenario(id: String) {
        customScenarios = customScenarios.filterNot { it.id == id }
        _uiState.value = _uiState.value.copy(savedScenarios = defaultPresetRecords + customScenarios)
        viewModelScope.launch { repository.saveScenarios(customScenarios) }
        showToast("تم حذف السيناريو")
    }

    // Modals
    fun openIdentityModal(actorId: String) {
        _uiState.value = _uiState.value.copy(identityActorId = actorId)
    }

    fun closeIdentityModal() {
        _uiState.value = _uiState.value.copy(identityActorId = null)
    }

    fun openShowcaseModal(actorId: String = "nimitz_carrier") {
        _uiState.value = _uiState.value.copy(identityActorId = null, showcaseActorId = actorId)
    }

    fun closeShowcaseModal() {
        _uiState.value = _uiState.value.copy(showcaseActorId = null)
    }

    fun openSpecModal() {
        _uiState.value = _uiState.value.copy(showSpecModal = true)
    }

    fun closeSpecModal() {
        _uiState.value = _uiState.value.copy(showSpecModal = false)
    }

    fun openTechLabModal() {
        refreshHudFromEngine()
        _uiState.value = _uiState.value.copy(showTechLabModal = true)
    }

    fun closeTechLabModal() {
        _uiState.value = _uiState.value.copy(showTechLabModal = false)
    }
}
