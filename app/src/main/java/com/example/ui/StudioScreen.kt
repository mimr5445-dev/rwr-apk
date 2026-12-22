package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.CameraTransform
import com.example.core.GameLifecycleState
import com.example.core.getCameraPresetById
import com.example.data.StudioContent
import com.example.ui.canvas.TacticalMapCanvas
import com.example.ui.components.GameShellOverlays
import com.example.ui.components.StudioBottomOverlays
import com.example.ui.components.StudioTopHud
import com.example.ui.components.ToolsDock
import com.example.ui.components.UnitActionBar
import com.example.ui.components.UnitsDock
import com.example.ui.modals.AssetLabModal
import com.example.ui.modals.SpecModal
import com.example.ui.modals.TechLabModal
import com.example.ui.modals.UnitIdentityModal
import com.example.ui.modals.UnitShowcaseModal

@Composable
fun StudioScreen(
    viewModel: StudioViewModel = viewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val activeMap = StudioContent.maps[state.activeMapId] ?: viewModel.allMaps.first()
    val selectedEntity = state.selectedEntityId?.let { viewModel.engine.entities[it] }
    val selectedActor = selectedEntity?.let { viewModel.actorById(it.actorId) }
    val placingActor = state.placingActorId?.let { viewModel.actorById(it) }
    val activePreset = getCameraPresetById(state.cinematicPresetId)

    // Back gesture closes topmost modal/dock or pauses simulation
    BackHandler(
        enabled = state.showAssetLabModal ||
            state.showTechLabModal ||
            state.showSpecModal ||
            state.showcaseActorId != null ||
            state.identityActorId != null ||
            state.unitsDockOpen ||
            state.toolsDockOpen ||
            state.placingActorId != null ||
            state.armedAbility != null ||
            state.lifecycleState == GameLifecycleState.PLAYING
    ) {
        when {
            state.showAssetLabModal -> viewModel.closeAssetLabModal()
            state.showTechLabModal -> viewModel.closeTechLabModal()
            state.showSpecModal -> viewModel.closeSpecModal()
            state.showcaseActorId != null -> viewModel.closeShowcaseModal()
            state.identityActorId != null -> viewModel.closeIdentityModal()
            state.placingActorId != null || state.armedAbility != null -> viewModel.cancelPlacementOrArm()
            state.unitsDockOpen -> viewModel.toggleUnitsDock()
            state.toolsDockOpen -> viewModel.toggleToolsDock()
            state.lifecycleState == GameLifecycleState.PLAYING -> viewModel.togglePauseMenu()
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        // Primary 60/120Hz Hardware-Accelerated Map Canvas
        TacticalMapCanvas(
            engine = viewModel.engine,
            map = activeMap,
            camera = viewModel.camera,
            isPlaying = state.isPlaying && state.lifecycleState == GameLifecycleState.PLAYING,
            simSpeed = state.simSpeed,
            unitScale = state.unitScale,
            showAnchors = state.showAnchors,
            cinematicEnabled = state.cinematicEnabled,
            cinematicPresetId = state.cinematicPresetId,
            cameraBearingDeg = state.cameraBearingDeg,
            cameraTiltDeg = state.cameraTiltDeg,
            selectedEntityId = state.selectedEntityId,
            placingActorId = state.placingActorId,
            armedAbility = state.armedAbility,
            onMapTap = viewModel::onMapTap,
            onMapLockedStrike = viewModel::onMapLockedStrike,
            onCameraZoomChanged = viewModel::onCameraZoomChanged,
            onBearingTiltChanged = viewModel::setBearingTilt,
            onLockStateChanged = viewModel::onLockStateChanged,
            onHudPulse = viewModel::refreshHudFromEngine,
            modifier = Modifier.fillMaxSize()
        )

        // In-play HUD and Docks
        if (state.lifecycleState == GameLifecycleState.PLAYING) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .safeDrawingPadding()
            ) {
                // Top collapsible war-room HUD
                StudioTopHud(
                    activeMap = activeMap,
                    allMaps = viewModel.allMaps,
                    cameraZoom = state.cameraZoom,
                    showAnchors = state.showAnchors,
                    cinematicEnabled = state.cinematicEnabled,
                    cinematicPresetId = state.cinematicPresetId,
                    cameraBearingDeg = state.cameraBearingDeg,
                    cameraTiltDeg = state.cameraTiltDeg,
                    hudCollapsed = state.hudCollapsed,
                    toastMessage = state.toastMessage,
                    onToggleHudCollapsed = viewModel::toggleHudCollapsed,
                    onSelectMap = viewModel::selectMap,
                    onToggleCinematic = viewModel::toggleCinematic,
                    onSelectCinematicPreset = viewModel::selectCinematicPreset,
                    onBearingTiltChange = viewModel::setBearingTilt,
                    onOpenShowcase = { viewModel.openShowcaseModal(selectedActor?.id ?: "nimitz_carrier") },
                    onOpenTechLab = viewModel::openTechLabModal,
                    onOpenAssetLab = viewModel::openAssetLabModal,
                    onPauseGame = viewModel::togglePauseMenu,
                    onZoomIn = {
                        val cl = CameraTransform.clampCameraState(
                            viewModel.camera.targetX, viewModel.camera.targetY,
                            viewModel.camera.targetZoom * 1.25f,
                            activeMap.width, activeMap.height, 1280f, 720f,
                            state.cinematicEnabled, state.cameraBearingDeg, state.cameraTiltDeg
                        )
                        viewModel.camera.targetZoom = cl.zoom
                        viewModel.camera.manualPauseTimer = 4f
                    },
                    onZoomOut = {
                        val cl = CameraTransform.clampCameraState(
                            viewModel.camera.targetX, viewModel.camera.targetY,
                            viewModel.camera.targetZoom * 0.8f,
                            activeMap.width, activeMap.height, 1280f, 720f,
                            state.cinematicEnabled, state.cameraBearingDeg, state.cameraTiltDeg
                        )
                        viewModel.camera.targetZoom = cl.zoom
                        viewModel.camera.manualPauseTimer = 4f
                    },
                    onFitMap = {
                        viewModel.camera.fitToMap(activeMap, 1280f, 720f, state.cinematicEnabled)
                    },
                    onToggleAnchors = viewModel::toggleAnchors,
                    modifier = Modifier.align(Alignment.TopCenter)
                )

                // Start-side collapsible UnitsDock (right edge in RTL)
                UnitsDock(
                    isOpen = state.unitsDockOpen,
                    actors = (viewModel.allActors + state.dynamicActors).distinctBy { it.id },
                    activeFaction = state.activeFaction,
                    placingActorId = state.placingActorId,
                    placementScale = state.placementScale,
                    onToggleOpen = viewModel::toggleUnitsDock,
                    onSelectFaction = viewModel::selectFaction,
                    onSelectActorToPlace = viewModel::selectActorToPlace,
                    onPlacementScaleChange = viewModel::setPlacementScale,
                    onOpenIdentity = viewModel::openIdentityModal,
                    modifier = Modifier
                        .align(Alignment.CenterStart)
                        .padding(start = 10.dp, top = 66.dp, bottom = 74.dp)
                )

                // End-side collapsible ToolsDock (left edge in RTL)
                ToolsDock(
                    isOpen = state.toolsDockOpen,
                    isPlaying = state.isPlaying,
                    simSpeed = state.simSpeed,
                    muted = state.muted,
                    unitScale = state.unitScale,
                    isRecording = state.isRecording,
                    recordedStepCount = state.recordedStepCount,
                    savedScenarios = state.savedScenarios,
                    yamlText = state.yamlText,
                    syntaxError = state.syntaxError,
                    validationIssues = state.validationIssues,
                    onToggleOpen = viewModel::toggleToolsDock,
                    onTogglePlay = viewModel::togglePlay,
                    onRestartScenario = viewModel::restartScenario,
                    onClearBoard = viewModel::clearBoard,
                    onToggleMute = viewModel::toggleMute,
                    onSpeedChange = viewModel::setSimSpeed,
                    onUnitScaleChange = viewModel::setUnitScale,
                    onStartRecording = viewModel::startRecording,
                    onStopRecording = viewModel::stopRecording,
                    onRecordCamera = viewModel::recordCameraKeyframe,
                    onRecordPulse = viewModel::recordPulseAtCamera,
                    onRecordCaption = viewModel::recordCaption,
                    onLoadScenario = viewModel::loadScenario,
                    onDeleteScenario = viewModel::deleteScenario,
                    onYamlChange = viewModel::updateYamlText,
                    onRunYaml = viewModel::runYaml,
                    onSaveYaml = viewModel::saveCurrentYaml,
                    onOpenSpecModal = viewModel::openSpecModal,
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .padding(end = 10.dp, top = 66.dp, bottom = 74.dp)
                )

                // Bottom overlays + Selected Unit Action Bar
                Column(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (selectedEntity != null && selectedActor != null && !state.cinematicEnabled) {
                        UnitActionBar(
                            entity = selectedEntity,
                            actor = selectedActor,
                            isArmed = state.armedAbility?.entityId == selectedEntity.id,
                            lockPhase = state.lockPhase,
                            onToggleArm = viewModel::toggleArmSelectedAbility,
                            onOpenIdentity = { viewModel.openIdentityModal(selectedActor.id) },
                            onScaleDown = { viewModel.scaleSelected(-0.15f) },
                            onScaleUp = { viewModel.scaleSelected(0.15f) },
                            onDelete = viewModel::deleteSelected,
                            onDeselect = viewModel::deselectEntity,
                            modifier = Modifier.padding(bottom = 4.dp)
                        )
                    }
                    StudioBottomOverlays(
                        hud = state.hud,
                        isPlaying = state.isPlaying,
                        cinematicEnabled = state.cinematicEnabled,
                        cinematicPresetName = activePreset.name,
                        placingActorLabel = placingActor?.label,
                        armedAbility = state.armedAbility,
                        lockPhase = state.lockPhase,
                        lockProgress = state.lockProgress,
                        timelineVisible = !state.hudCollapsed,
                        onCancelPlacementOrArm = viewModel::cancelPlacementOrArm,
                        onTogglePlay = viewModel::togglePlay,
                        onSeekTick = viewModel::seekToTick,
                        onToggleTimeline = {}
                    )
                }
            }
        }

        // Lifecycle Overlays (Title, Pause, Summary)
        GameShellOverlays(
            lifecycleState = state.lifecycleState,
            summarySnapshot = state.summarySnapshot,
            activeMapTitle = activeMap.title,
            activeScenarioTitle = state.activeScenarioTitle,
            onStartPlaying = viewModel::startStudio,
            onResume = viewModel::resumeFromPause,
            onRestartScenario = viewModel::restartScenario,
            onReturnToTitle = viewModel::returnToTitle,
            onOpenTechLab = viewModel::openTechLabModal,
            onOpenShowcase = { viewModel.openShowcaseModal("nimitz_carrier") }
        )

        // Modals
        state.identityActorId?.let { id ->
            viewModel.actorById(id)?.let { actor ->
                UnitIdentityModal(
                    actor = actor,
                    onDismiss = viewModel::closeIdentityModal,
                    onOpenShowcase = viewModel::openShowcaseModal
                )
            }
        }

        state.showcaseActorId?.let { id ->
            UnitShowcaseModal(
                initialActorId = id,
                onDismiss = viewModel::closeShowcaseModal
            )
        }

        if (state.showSpecModal) {
            SpecModal(
                activeMap = activeMap,
                onDismiss = viewModel::closeSpecModal,
                onCopiedToast = viewModel::showToast
            )
        }

        if (state.showAssetLabModal) {
            AssetLabModal(
                viewModel = viewModel,
                state = state,
                onDismiss = viewModel::closeAssetLabModal
            )
        }

        if (state.showTechLabModal) {
            TechLabModal(
                telemetry = state.telemetry,
                onSetCommandDelay = viewModel::setCommandDelayTicks,
                onDismiss = viewModel::closeTechLabModal
            )
        }
    }
}
