package com.example.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.ActorPack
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
import com.example.data.AssetLibraryRepository
import com.example.data.BundledAssets
import com.example.data.FilmShot
import com.example.data.ImportedAssetRecord
import com.example.data.sanitizeActorId
import com.example.data.ScenarioParser
import com.example.data.StudioContent
import com.example.data.StudioRepository
import com.example.engine.SoundEngine
import com.example.engine.VehicleSoundEvents
import com.example.engine.WorldBorders
import com.example.engine.gltf.GltfParser
import com.example.engine.StudioEngine
import com.example.ui.canvas.CameraController
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale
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
    val showTechLabModal: Boolean = false,
    val showAssetLabModal: Boolean = false,
    /** Bundled real GLB assets + user-imported assets as dynamic actors. */
    val dynamicActors: List<ActorPack> = emptyList(),
    val importedAssets: List<ImportedAssetRecord> = emptyList(),
    val soundFiles: List<String> = emptyList(),
    val soundAssignments: Map<String, String> = emptyMap(),
    val filmShots: List<FilmShot> = emptyList(),
    val worldBorders: List<com.example.engine.CountryBorder> = emptyList(),
    val bordersLoaded: Boolean = false,
    val bordersSource: String = ""
)

class StudioViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = StudioRepository(application)
    private val assetRepository = AssetLibraryRepository(application)
    private var registeredImportedIds: Set<String> = emptySet()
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
        soundEngine.importedSoundsDirPath = assetRepository.importedSoundsDir.absolutePath
        // Register bundled real-rigged GLB assets as placeable dynamic actors.
        val bundledPacks = BundledAssets.entries.map { BundledAssets.actorFor(it) }
        bundledPacks.forEach { engine.registerActor(it) }
        _uiState.value = _uiState.value.copy(dynamicActors = bundledPacks)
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

        // Asset library (imported models / sounds / assignments / film shots)
        viewModelScope.launch {
            assetRepository.flow.collect { lib ->
                soundEngine.customAssignments = lib.soundAssignments
                val bundledPacks = BundledAssets.entries.map { BundledAssets.actorFor(it) }
                val importedPacks = lib.importedAssets
                    .filter { assetRepository.modelFile(it.fileName).exists() }
                    .map { BundledAssets.makeImportedActor(it) }
                val newIds = importedPacks.map { it.id }.toSet()
                (registeredImportedIds - newIds).forEach { engine.unregisterActor(it) }
                importedPacks.forEach { engine.registerActor(it) }
                registeredImportedIds = newIds
                _uiState.value = _uiState.value.copy(
                    importedAssets = lib.importedAssets,
                    soundFiles = lib.soundFiles,
                    soundAssignments = lib.soundAssignments,
                    filmShots = lib.filmShots,
                    dynamicActors = bundledPacks + importedPacks
                )
            }
        }
    }

    fun combinedActorsMap(): Map<String, ActorPack> = engine.allActorsSnapshot()

    fun actorById(actorId: String): ActorPack? = engine.actorById(actorId)

    // ---------------- Asset Lab: imports ----------------

    fun importModelFromUri(uri: Uri) {
        viewModelScope.launch {
            try {
                val record = withContext(Dispatchers.IO) {
                    val file = assetRepository.copyImportedFile(uri, assetRepository.importedModelsDir, "model_${System.currentTimeMillis()}.glb")
                    val bytes = file.readBytes()
                    require(bytes.size in 1 until 40 * 1024 * 1024) { "حجم الملف غير صالح (يجب أقل من 40MB)" }
                    val model = GltfParser.parseBytes(file.name, bytes)
                    require(model.nodes.isNotEmpty()) { "النموذج فارغ (لا عقد فيه)" }
                    val kind = BundledAssets.classifyKind(file.name, model)
                    val id = "imported_${kind}_" + sanitizeActorId(file.name.substringBeforeLast('.')).take(28) + "_" + (System.currentTimeMillis() % 100000)
                    ImportedAssetRecord(
                        id = id,
                        displayName = file.name.substringBeforeLast('.'),
                        fileName = file.name,
                        kindHint = kind,
                        nodes = model.nodes.size,
                        skeletonJoints = model.totalJoints,
                        triangles = model.totalTriangles,
                        clips = model.animations.map { it.name },
                        sizeBytes = bytes.size.toLong(),
                        importedAt = System.currentTimeMillis()
                    )
                }
                val updated = _uiState.value.importedAssets + record
                assetRepository.saveAssets(updated)
                showToast("تم استيراد: ${record.displayName} — عظام ${record.skeletonJoints}، عقد ${record.nodes}، حركات ${record.clips.size}")
            } catch (e: Exception) {
                showToast("فشل استيراد النموذج: ${e.message ?: "خطأ غير معروف"}")
            }
        }
    }

    fun importSoundFromUri(uri: Uri) {
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    assetRepository.copyImportedFile(uri, assetRepository.importedSoundsDir, "sound_${System.currentTimeMillis()}.ogg")
                }
                _uiState.value = _uiState.value.copy(
                    soundFiles = assetRepository.importedSoundsDir.listFiles()?.map { it.name }?.sorted() ?: emptyList()
                )
                showToast("تم استيراد الصوت: ${file.name} — اربطه الآن بآلية وحدث")
            } catch (e: Exception) {
                showToast("فشل استيراد الصوت: ${e.message ?: "خطأ غير معروف"}")
            }
        }
    }

    fun importGeoJsonFromUri(uri: Uri) {
        viewModelScope.launch {
            try {
                val file = withContext(Dispatchers.IO) {
                    val f = assetRepository.copyImportedFile(uri, assetRepository.importedGeoDir, "borders_${System.currentTimeMillis()}.geojson")
                    val parsed = WorldBorders.parseAny(f.readText())
                    require(parsed.isNotEmpty()) { "لا توجد دول في الملف" }
                    f
                }
                assetRepository.saveBordersFile(file.name)
                _uiState.value = _uiState.value.copy(bordersLoaded = false)
                loadBordersAsync()
                showToast("تم استيراد حدود: ${file.name}")
            } catch (e: Exception) {
                showToast("فشل استيراد الحدود: ${e.message ?: "خطأ غير معروف"}")
            }
        }
    }

    fun deleteImportedAsset(record: ImportedAssetRecord) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                try { assetRepository.modelFile(record.fileName).delete() } catch (_: Exception) { }
            }
            val updated = _uiState.value.importedAssets.filter { it.id != record.id }
            assetRepository.saveAssets(updated)
            engine.unregisterActor(record.id)
            showToast("تم حذف: ${record.displayName}")
        }
    }

    fun deleteSoundFile(fileName: String) {
        viewModelScope.launch {
            withContext(Dispatchers.IO) {
                try { assetRepository.soundFile(fileName).delete() } catch (_: Exception) { }
            }
            soundEngine.stopEngineLoop()
            val updated = _uiState.value.soundAssignments.filterValues { it != "file:$fileName" }
            setSoundAssignmentsInternal(updated)
            _uiState.value = _uiState.value.copy(
                soundFiles = assetRepository.importedSoundsDir.listFiles()?.map { it.name }?.sorted() ?: emptyList()
            )
            showToast("تم حذف الصوت: $fileName")
        }
    }

    fun resetBordersToBundled() {
        viewModelScope.launch {
            assetRepository.saveBordersFile(null)
            _uiState.value = _uiState.value.copy(bordersLoaded = false)
            loadBordersAsync()
            showToast("تمت العودة لحدود العالم المدمجة")
        }
    }

    fun loadBordersAsync() {
        if (_uiState.value.bordersLoaded) return
        viewModelScope.launch {
            try {
                val (countries, source) = withContext(Dispatchers.IO) {
                    val storedName = try {
                        assetRepository.flow.first().bordersFileName
                    } catch (_: Exception) { null }
                    val name = storedName
                    if (name != null) {
                        val f = assetRepository.bordersFile(name)
                        if (f.exists()) {
                            WorldBorders.parseAny(f.readText()) to "geojson مستورد: $name"
                        } else {
                            bundledBorders() to "حدود مدمجة (Natural Earth)"
                        }
                    } else {
                        bundledBorders() to "حدود مدمجة (Natural Earth)"
                    }
                }
                _uiState.value = _uiState.value.copy(
                    worldBorders = countries,
                    bordersLoaded = true,
                    bordersSource = source
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(bordersLoaded = true, bordersSource = "خطأ تحميل الحدود: ${e.message}")
            }
        }
    }

    private fun bundledBorders(): List<com.example.engine.CountryBorder> {
        val text = getApplication<Application>().assets.open("geo/world_borders.json").bufferedReader().use { it.readText() }
        return WorldBorders.parseCompact(text)
    }

    // ---------------- Asset Lab: sounds ----------------

    private fun setSoundAssignmentsInternal(updated: Map<String, String>) {
        soundEngine.customAssignments = updated
        _uiState.value = _uiState.value.copy(soundAssignments = updated)
        viewModelScope.launch { assetRepository.saveAssignments(updated) }
    }

    fun setSoundAssignment(actorId: String, event: String, value: String?) {
        val key = "$actorId|$event"
        val updated = _uiState.value.soundAssignments.toMutableMap()
        if (value.isNullOrBlank()) updated.remove(key) else updated[key] = value
        setSoundAssignmentsInternal(updated)
    }

    fun soundAssignment(actorId: String, event: String): String? =
        _uiState.value.soundAssignments["$actorId|$event"]

    fun playVehicleSoundEvent(event: String, actorId: String?) {
        soundEngine.playEvent(event, actorId)
    }

    fun playSoundFileByName(fileName: String, rate: Float = 1f) {
        soundEngine.playCustomFile(assetRepository.soundFile(fileName), rate)
    }

    /** Starts the looping move/engine sound for [actorId]; returns true if a loop is playing. */
    fun startVehicleEngineLoop(actorId: String, rate: Float): Boolean {
        val assigned = soundAssignment(actorId, VehicleSoundEvents.MOVE_LOOP)
        if (assigned != null && assigned.startsWith("file:")) {
            val f = assetRepository.soundFile(assigned.removePrefix("file:"))
            val ok = soundEngine.startEngineLoop(f, rate)
            if (!ok) showToast("تعذّر تشغيل حلقة المحرك — تحقق من ملف الصوت")
            return ok
        }
        // builtin clips are short one-shots; play once and tell the director to import a loop
        soundEngine.playEvent(VehicleSoundEvents.MOVE_LOOP, actorId, rate)
        showToast("الصوت المدمج مقطع قصير — استورد ملف محرك/حركة (ogg/wav/mp3) للحلقة المتكررة")
        return false
    }

    fun setVehicleEngineLoopRate(rate: Float) = soundEngine.setEngineLoopRate(rate)

    fun stopVehicleEngineLoop() = soundEngine.stopEngineLoop()

    fun isVehicleLoopPlaying(): Boolean = soundEngine.isLoopPlaying()

    /** Place a bundled/imported asset on the tactical map (director placement mode). */
    fun placeAssetOnMap(actorId: String) {
        _uiState.value = _uiState.value.copy(
            showAssetLabModal = false,
            placingActorId = actorId,
            armedAbility = null,
            unitsDockOpen = false
        )
        showToast("اختر موقعاً على الخريطة لوضع هذا الأصل")
    }

    // ---------------- Asset Lab: film/director shots ----------------

    fun addFilmShot(shot: FilmShot) {
        val updated = _uiState.value.filmShots + shot
        _uiState.value = _uiState.value.copy(filmShots = updated)
        viewModelScope.launch { assetRepository.saveShots(updated) }
        showToast("أُضيفت لقطة: ${shot.assetLabel} — ${shot.clipName}")
    }

    fun removeFilmShot(shotId: String) {
        val updated = _uiState.value.filmShots.filter { it.shotId != shotId }
        _uiState.value = _uiState.value.copy(filmShots = updated)
        viewModelScope.launch { assetRepository.saveShots(updated) }
    }

    fun moveFilmShot(shotId: String, dir: Int) {
        val list = _uiState.value.filmShots.toMutableList()
        val idx = list.indexOfFirst { it.shotId == shotId }
        val target = idx + dir
        if (idx < 0 || target !in list.indices) return
        val tmp = list[idx]; list[idx] = list[target]; list[target] = tmp
        _uiState.value = _uiState.value.copy(filmShots = list)
        viewModelScope.launch { assetRepository.saveShots(list) }
    }

    fun buildFilmYaml(): String {
        val shots = _uiState.value.filmShots
        val sb = StringBuilder()
        sb.appendLine("meta:")
        sb.appendLine("  title: \"فيلم المخرج — لقطات الأصول الحقيقية\"")
        sb.appendLine("  map: ${_uiState.value.activeMapId}")
        sb.appendLine("timeline:")
        var at = 0f
        if (shots.isEmpty()) {
            sb.appendLine("  - at: \"0s\"")
            sb.appendLine("    caption: { text: \"أضف لقطات من مختبر الأصول الحقيقية\" }")
        }
        shots.forEachIndexed { index, shot ->
            val atStr = String.format(Locale.US, "%.1fs", at)
            val durStr = String.format(Locale.US, "%.1fs", shot.durationSec)
            val caption = shot.caption.replace('\\', '/').replace('"', '\'').replace("\n", " ")
            sb.appendLine("  - at: \"$atStr\"")
            sb.appendLine("    caption: { text: \"$caption\" }")
            val zoomStr = String.format(Locale.US, "%.2f", shot.cameraZoom)
            sb.appendLine("    film_shot: { asset: \"${shot.assetId}\", clip: \"${shot.clipName}\", duration: \"$durStr\", camera_yaw: ${shot.cameraYawDeg.toInt()}, camera_pitch: ${shot.cameraPitchDeg.toInt()}, camera_zoom: $zoomStr }")
            sb.appendLine("    spawn:")
            sb.appendLine("      - { id: shot_$index, actor: ${shot.assetId}, at: { x: 600, y: 320 }, faction: blue }")
            sb.appendLine("    sound: alert_ping")
            at += shot.durationSec
        }
        return sb.toString()
    }

    fun saveFilmScenario() {
        if (_uiState.value.filmShots.isEmpty()) {
            showToast("أضف لقطة أولاً من تبويب المشهد والفيلم")
            return
        }
        val yaml = buildFilmYaml()
        val rec = SavedScenarioRecord(
            id = "film_${System.currentTimeMillis()}",
            title = "فيلم المخرج (${_uiState.value.filmShots.size} لقطات)",
            mapId = _uiState.value.activeMapId,
            yaml = yaml,
            source = "film",
            updatedAt = System.currentTimeMillis()
        )
        customScenarios = listOf(rec) + customScenarios
        _uiState.value = _uiState.value.copy(savedScenarios = defaultPresetRecords + customScenarios, yamlText = yaml)
        viewModelScope.launch { repository.saveScenarios(customScenarios) }
        showToast("حُفظ الفيلم كسيناريو — حمّله من قائمة الأدوات")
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
        val actor = engine.actorById(entity.actorId) ?: return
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
        val result = ScenarioParser.parse(yaml, StudioContent.maps, engine.allActorsSnapshot())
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
        val result = ScenarioParser.parse(_uiState.value.yamlText, StudioContent.maps, engine.allActorsSnapshot())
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

    fun openAssetLabModal() {
        _uiState.value = _uiState.value.copy(showAssetLabModal = true)
        loadBordersAsync()
    }

    fun closeAssetLabModal() {
        soundEngine.stopEngineLoop()
        _uiState.value = _uiState.value.copy(showAssetLabModal = false)
    }
}
