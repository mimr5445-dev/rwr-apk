package com.example.core

enum class GameLifecycleState {
    TITLE_MENU,
    PLAYING,
    PAUSED,
    ROUND_SUMMARY,
    GAME_OVER
}

data class RunSummarySnapshot(
    val outcome: String = "summary", // "victory" | "defeat" | "summary"
    val simTimeSec: Float = 0f,
    val tick: Int = 0,
    val entityCount: Int = 0,
    val executedSteps: Int = 0,
    val totalSteps: Int = 0,
    val checksumHex: String = "0x00000000"
)

class GameStateMachine(initialState: GameLifecycleState = GameLifecycleState.TITLE_MENU) {
    var current: GameLifecycleState = initialState
        private set
    var summarySnapshot: RunSummarySnapshot? = null
        private set

    fun startGame(): GameLifecycleState {
        summarySnapshot = null
        current = GameLifecycleState.PLAYING
        return current
    }

    fun pauseGame(): GameLifecycleState {
        if (current == GameLifecycleState.PLAYING) {
            current = GameLifecycleState.PAUSED
        }
        return current
    }

    fun resumeGame(): GameLifecycleState {
        if (current == GameLifecycleState.PAUSED) {
            current = GameLifecycleState.PLAYING
        }
        return current
    }

    fun togglePause(): GameLifecycleState = when (current) {
        GameLifecycleState.PLAYING -> pauseGame()
        GameLifecycleState.PAUSED -> resumeGame()
        else -> current
    }

    fun finishRun(snapshot: RunSummarySnapshot): GameLifecycleState {
        summarySnapshot = snapshot
        current = if (snapshot.outcome == "defeat") {
            GameLifecycleState.GAME_OVER
        } else {
            GameLifecycleState.ROUND_SUMMARY
        }
        return current
    }

    fun returnToTitle(): GameLifecycleState {
        summarySnapshot = null
        current = GameLifecycleState.TITLE_MENU
        return current
    }
}
