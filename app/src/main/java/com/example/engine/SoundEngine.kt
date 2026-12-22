package com.example.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.media.SoundPool
import com.example.core.SoundId
import java.io.File
import kotlin.random.Random

/** Director sound events that can be assigned per vehicle/character in the Asset Lab. */
object VehicleSoundEvents {
    const val MOVE_LOOP = "MOVE_LOOP"
    const val FIRE = "FIRE"
    const val LAUNCH = "LAUNCH"
    const val IMPACT = "IMPACT"

    val all = listOf(MOVE_LOOP, FIRE, LAUNCH, IMPACT)

    fun labelAr(event: String): String = when (event) {
        MOVE_LOOP -> "الحركة / المحرك"
        FIRE -> "الإطلاق الناري"
        LAUNCH -> "إطلاق الصاروخ"
        IMPACT -> "لحظة الارتطام"
        else -> event
    }

    fun eventForSound(soundId: SoundId): String? = when (soundId) {
        SoundId.CANNON_FIRE, SoundId.GUNFIRE_BURST, SoundId.ARTILLERY_FIRE -> FIRE
        SoundId.MISSILE_LAUNCH, SoundId.JET_TAKEOFF, SoundId.TORPEDO_LAUNCH -> LAUNCH
        SoundId.EXPLOSION -> IMPACT
        SoundId.MOVE_ORDER -> MOVE_LOOP
        else -> null
    }

    fun defaultBuiltin(event: String): SoundId = when (event) {
        FIRE -> SoundId.CANNON_FIRE
        LAUNCH -> SoundId.MISSILE_LAUNCH
        IMPACT -> SoundId.EXPLOSION
        else -> SoundId.MOVE_ORDER
    }
}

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

    /**
     * Per-actor custom sound assignments from the Asset Lab:
     * key "actorId|EVENT" -> "builtin:<SoundIdName>" or "file:<fileName>".
     * Loaded by the ViewModel from AssetLibraryRepository.
     */
    @Volatile
    var customAssignments: Map<String, String> = emptyMap()

    /** Directory holding user-imported sound files (filesDir/imported_sounds). */
    @Volatile
    var importedSoundsDirPath: String? = null

    private var loopPlayer: MediaPlayer? = null

    private fun assignmentFor(actorId: String?, event: String?): String? {
        if (actorId.isNullOrBlank() || event.isNullOrBlank()) return null
        return customAssignments["$actorId|$event"]
    }

    private fun fileForAssignment(value: String): File? {
        if (!value.startsWith("file:")) return null
        val name = value.removePrefix("file:")
        val dir = importedSoundsDirPath ?: return null
        val f = File(dir, name)
        return if (f.exists()) f else null
    }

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
        // Director-assigned custom sound for this actor/event wins over the builtin clip.
        val event = VehicleSoundEvents.eventForSound(soundId)
        val assigned = assignmentFor(actorId, event)
        if (assigned != null) {
            if (assigned.startsWith("file:")) {
                val f = fileForAssignment(assigned)
                if (f != null && playCustomFile(f, rate = 1f)) return
            } else if (assigned.startsWith("builtin:")) {
                val target = SoundId.entries.firstOrNull { it.name == assigned.removePrefix("builtin:") }
                if (target != null && target != soundId) {
                    playBuiltin(target, actorId)
                    return
                }
            }
        }
        playBuiltin(soundId, actorId)
    }

    /** Play one of the four assignable vehicle events (used by the Asset Lab). */
    fun playEvent(event: String, actorId: String? = null, rate: Float = 1f) {
        if (muted) return
        val assigned = assignmentFor(actorId, event)
        if (assigned != null) {
            if (assigned.startsWith("file:")) {
                val f = fileForAssignment(assigned)
                if (f != null && playCustomFile(f, rate = rate)) return
            } else if (assigned.startsWith("builtin:")) {
                val target = SoundId.entries.firstOrNull { it.name == assigned.removePrefix("builtin:") }
                if (target != null) {
                    playBuiltin(target, actorId)
                    return
                }
            }
        }
        playBuiltin(VehicleSoundEvents.defaultBuiltin(event), actorId)
    }

    /** Play an arbitrary imported audio file (.ogg/.wav/.mp3) once. Returns false on failure. */
    fun playCustomFile(file: File, rate: Float = 1f): Boolean {
        if (muted || !file.exists()) return false
        return try {
            val mp = MediaPlayer()
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            mp.setDataSource(file.path)
            mp.setOnCompletionListener {
                try { it.release() } catch (_: Exception) { }
            }
            mp.setOnErrorListener { p, _, _ ->
                try { p.release() } catch (_: Exception) { }
                true
            }
            mp.prepare()
            try {
                mp.playbackParams = PlaybackParams().setSpeed(rate.coerceIn(0.25f, 3f))
            } catch (_: Exception) { }
            mp.start()
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Start (or restart) a looping engine/move sound; pitch follows [rate]. */
    fun startEngineLoop(file: File, rate: Float = 1f): Boolean {
        if (muted || !file.exists()) return false
        stopEngineLoop()
        return try {
            val mp = MediaPlayer()
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            )
            mp.setDataSource(file.path)
            mp.isLooping = true
            mp.prepare()
            try {
                val rr = rate.coerceIn(0.3f, 2.5f)
                mp.playbackParams = PlaybackParams().setSpeed(rr).setPitch(rr)
            } catch (_: Exception) { }
            mp.start()
            loopPlayer = mp
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Change loop pitch/speed while playing (vehicle speed coupling). */
    fun setEngineLoopRate(rate: Float) {
        val mp = loopPlayer ?: return
        try {
            val r = rate.coerceIn(0.3f, 2.5f)
            mp.playbackParams = PlaybackParams().setSpeed(r).setPitch(r)
        } catch (_: Exception) { }
    }

    fun stopEngineLoop() {
        val mp = loopPlayer ?: return
        loopPlayer = null
        try {
            if (mp.isPlaying) mp.stop()
        } catch (_: Exception) { }
        try { mp.release() } catch (_: Exception) { }
    }

    fun isLoopPlaying(): Boolean = try { loopPlayer?.isPlaying == true } catch (_: Exception) { false }

    private fun playBuiltin(soundId: SoundId, actorId: String? = null) {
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
        stopEngineLoop()
        try {
            soundPool.release()
        } catch (_: Exception) {
            // Ignore
        }
    }
}
