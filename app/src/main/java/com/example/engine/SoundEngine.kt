package com.example.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import com.example.core.SoundId
import kotlin.random.Random

class SoundEngine(context: Context) {
    private val soundPool: SoundPool = SoundPool.Builder()
        .setMaxStreams(10)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        )
        .build()

    private val clipsBySound = HashMap<SoundId, MutableList<Int>>()
    private val volumeBySound = mapOf(
        SoundId.EXPLOSION to 0.85f,
        SoundId.MISSILE_LAUNCH to 0.78f,
        SoundId.JET_TAKEOFF to 0.75f,
        SoundId.CANNON_FIRE to 0.8f,
        SoundId.GUNFIRE_BURST to 0.72f,
        SoundId.ARTILLERY_FIRE to 0.8f,
        SoundId.TORPEDO_LAUNCH to 0.75f,
        SoundId.SHIP_HORN to 0.72f,
        SoundId.SPAWN_POP to 0.65f,
        SoundId.MOVE_ORDER to 0.72f,
        SoundId.BUILD_COMPLETE to 0.7f,
        SoundId.ALERT_PING to 0.68f,
        SoundId.RADAR_PING to 0.65f
    )

    @Volatile
    var muted: Boolean = false

    init {
        val assetMap: Map<SoundId, List<String>> = mapOf(
            SoundId.EXPLOSION to (1..5).map { "sounds/weapons/explosion_0$it.ogg" },
            SoundId.MISSILE_LAUNCH to listOf("sounds/weapons/missile_launch_01.ogg", "sounds/weapons/missile_launch_02.ogg"),
            SoundId.JET_TAKEOFF to listOf("sounds/vehicles/jet_takeoff_01.ogg", "sounds/vehicles/jet_takeoff_02.ogg"),
            SoundId.CANNON_FIRE to listOf("sounds/weapons/cannon_fire_01.ogg", "sounds/weapons/cannon_fire_02.ogg"),
            SoundId.GUNFIRE_BURST to listOf("sounds/weapons/gunfire_burst_01.ogg", "sounds/weapons/gunfire_burst_02.ogg", "sounds/weapons/gunfire_burst_03.ogg"),
            SoundId.ARTILLERY_FIRE to listOf("sounds/weapons/artillery_fire_01.ogg", "sounds/weapons/artillery_fire_02.ogg"),
            SoundId.TORPEDO_LAUNCH to listOf("sounds/naval/torpedo_launch_01.ogg", "sounds/naval/torpedo_launch_02.ogg", "sounds/naval/torpedo_launch_03.ogg"),
            SoundId.SHIP_HORN to listOf("sounds/naval/ship_horn_01.ogg", "sounds/naval/ship_horn_02.ogg"),
            SoundId.SPAWN_POP to listOf("sounds/system/spawn_pop_01.ogg", "sounds/system/spawn_pop_02.ogg"),
            SoundId.MOVE_ORDER to (1..7).map { "sounds/infantry/move_order_0$it.ogg" },
            SoundId.BUILD_COMPLETE to listOf("sounds/system/build_complete_01.ogg", "sounds/system/build_complete_02.ogg"),
            SoundId.ALERT_PING to listOf("sounds/system/alert_ping_01.ogg", "sounds/system/alert_ping_02.ogg"),
            SoundId.RADAR_PING to listOf("sounds/system/radar_ping_01.ogg", "sounds/system/radar_ping_02.ogg")
        )

        val am = context.assets
        for ((soundId, paths) in assetMap) {
            val loadedIds = mutableListOf<Int>()
            for (path in paths) {
                try {
                    am.openFd(path).use { afd ->
                        loadedIds.add(soundPool.load(afd, 1))
                    }
                } catch (_: Exception) {
                    // Skip missing or compressed asset safely
                }
            }
            if (loadedIds.isNotEmpty()) clipsBySound[soundId] = loadedIds
        }
    }

    fun play(soundId: SoundId, actorId: String? = null) {
        if (muted) return
        val ids = clipsBySound[soundId] ?: return
        if (ids.isEmpty()) return
        val chosen = ids[Random.nextInt(ids.size)]
        val baseVol = volumeBySound[soundId] ?: 0.75f
        val rate = when (actorId) {
            "yemeni_combatant" -> 1.12f
            "cram_phalanx" -> 1.25f
            "nimitz_carrier" -> 0.88f
            else -> 0.96f + Random.nextFloat() * 0.08f
        }
        try {
            soundPool.play(chosen, baseVol, baseVol, 1, 0, rate)
        } catch (_: Exception) {
            // Audio device unavailable
        }
    }

    fun release() {
        try {
            soundPool.release()
        } catch (_: Exception) {
            // Ignore
        }
    }
}
