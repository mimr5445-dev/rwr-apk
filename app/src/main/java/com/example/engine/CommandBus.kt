package com.example.engine

import com.example.core.EngineOrder
import kotlin.math.max

data class ScheduledCommand(
    val id: String,
    val issuedTick: Int,
    val executeTick: Int,
    val team: String,
    val order: EngineOrder
)

data class CommandBusSnapshot(
    val currentTick: Int,
    val delayTicks: Int,
    val pendingCount: Int,
    val executedCount: Int,
    val lockstepBlocked: Boolean,
    val waitingForTeams: List<String>
)

class CommandBus(var delayTicks: Int = 0) {
    private val pending = mutableListOf<ScheduledCommand>()
    private val ackedTeams = mutableSetOf<String>()
    private val expectedTeams = mutableSetOf<String>()
    var executedCount = 0
        private set
    private var nextSeq = 1
    var lockstepEnabled = false

    fun reset(delay: Int = 0) {
        delayTicks = max(0, delay)
        pending.clear()
        ackedTeams.clear()
        executedCount = 0
        nextSeq = 1
    }

    fun setExpectedTeams(teams: Collection<String>) {
        expectedTeams.clear()
        expectedTeams.addAll(teams)
    }

    fun acknowledgeTeam(team: String) {
        ackedTeams.add(team)
    }

    fun dispatch(currentTick: Int, order: EngineOrder, team: String = "blue", customDelay: Int? = null): ScheduledCommand {
        val d = max(0, customDelay ?: delayTicks)
        val cmd = ScheduledCommand(
            id = "cmd_${nextSeq++}",
            issuedTick = currentTick,
            executeTick = currentTick + d,
            team = team,
            order = order
        )
        pending.add(cmd)
        return cmd
    }

    fun canAdvance(): Boolean {
        if (!lockstepEnabled || expectedTeams.isEmpty()) return true
        return expectedTeams.all { ackedTeams.contains(it) }
    }

    fun drainDueCommands(currentTick: Int): List<ScheduledCommand> {
        if (pending.isEmpty()) return emptyList()
        val due = mutableListOf<ScheduledCommand>()
        val it = pending.iterator()
        while (it.hasNext()) {
            val cmd = it.next()
            if (cmd.executeTick <= currentTick) {
                due.add(cmd)
                it.remove()
            }
        }
        due.sortWith(compareBy<ScheduledCommand> { it.executeTick }.thenBy { it.id })
        executedCount += due.size
        if (lockstepEnabled) ackedTeams.clear()
        return due
    }

    fun getSnapshot(currentTick: Int): CommandBusSnapshot {
        val waiting = if (lockstepEnabled) expectedTeams.filterNot { ackedTeams.contains(it) } else emptyList()
        return CommandBusSnapshot(
            currentTick = currentTick,
            delayTicks = delayTicks,
            pendingCount = pending.size,
            executedCount = executedCount,
            lockstepBlocked = waiting.isNotEmpty(),
            waitingForTeams = waiting
        )
    }
}
