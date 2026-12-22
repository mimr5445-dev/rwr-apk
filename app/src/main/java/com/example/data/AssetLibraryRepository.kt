package com.example.data

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

private val Context.assetLibraryDataStore by preferencesDataStore(name = "asset_library_prefs")

/** A user-imported rigged model file (device storage, copied from SAF picker). */
data class ImportedAssetRecord(
    val id: String,
    val displayName: String,
    val fileName: String,
    val kindHint: String, // person | vehicle | ship | air
    val nodes: Int = 0,
    val skeletonJoints: Int = 0,
    val triangles: Int = 0,
    val clips: List<String> = emptyList(),
    val sizeBytes: Long = 0L,
    val importedAt: Long = 0L
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("displayName", displayName).put("fileName", fileName)
        .put("kindHint", kindHint).put("nodes", nodes).put("skeletonJoints", skeletonJoints)
        .put("triangles", triangles).put("clips", JSONArray(clips))
        .put("sizeBytes", sizeBytes).put("importedAt", importedAt)

    companion object {
        fun fromJson(o: JSONObject): ImportedAssetRecord {
            val clipsArr = o.optJSONArray("clips") ?: JSONArray()
            val clips = (0 until clipsArr.length()).map { clipsArr.optString(it) }
            return ImportedAssetRecord(
                id = o.optString("id"),
                displayName = o.optString("displayName"),
                fileName = o.optString("fileName"),
                kindHint = o.optString("kindHint", "person"),
                nodes = o.optInt("nodes"),
                skeletonJoints = o.optInt("skeletonJoints"),
                triangles = o.optInt("triangles"),
                clips = clips,
                sizeBytes = o.optLong("sizeBytes"),
                importedAt = o.optLong("importedAt")
            )
        }
    }
}

/** One director shot in the film timeline. */
data class FilmShot(
    val shotId: String,
    val assetId: String,
    val assetLabel: String,
    /** "bundled:models/soldier.glb" or "imported:<fileName>" — how to reload the model. */
    val sourceKey: String,
    val clipName: String,
    val caption: String,
    val durationSec: Float,
    val cameraYawDeg: Float,
    val cameraPitchDeg: Float,
    val cameraZoom: Float
) {
    fun toJson(): JSONObject = JSONObject()
        .put("shotId", shotId).put("assetId", assetId).put("assetLabel", assetLabel)
        .put("sourceKey", sourceKey).put("clipName", clipName).put("caption", caption)
        .put("durationSec", durationSec.toDouble()).put("cameraYawDeg", cameraYawDeg.toDouble())
        .put("cameraPitchDeg", cameraPitchDeg.toDouble()).put("cameraZoom", cameraZoom.toDouble())

    companion object {
        fun fromJson(o: JSONObject): FilmShot = FilmShot(
            shotId = o.optString("shotId"),
            assetId = o.optString("assetId"),
            assetLabel = o.optString("assetLabel"),
            sourceKey = o.optString("sourceKey"),
            clipName = o.optString("clipName"),
            caption = o.optString("caption"),
            durationSec = o.optDouble("durationSec", 4.0).toFloat(),
            cameraYawDeg = o.optDouble("cameraYawDeg", -30.0).toFloat(),
            cameraPitchDeg = o.optDouble("cameraPitchDeg", 18.0).toFloat(),
            cameraZoom = o.optDouble("cameraZoom", 1.0).toFloat()
        )
    }
}

data class AssetLibraryState(
    val importedAssets: List<ImportedAssetRecord> = emptyList(),
    /** File names inside imported_sounds/. */
    val soundFiles: List<String> = emptyList(),
    /** key "actorId|MOVE_LOOP|FIRE|LAUNCH|IMPACT" -> "builtin:<SoundIdName>" or "file:<fileName>" */
    val soundAssignments: Map<String, String> = emptyMap(),
    val filmShots: List<FilmShot> = emptyList(),
    /** Imported GeoJSON borders file (in imported_geo/), replaces bundled borders when set. */
    val bordersFileName: String? = null
)

/**
 * Device-side asset library: SAF imports for rigged models (.glb/.gltf),
 * per-vehicle sounds (.ogg/.wav/.mp3), GeoJSON borders, per-actor sound
 * assignments and the director's film shot list. Files live in internal
 * storage; metadata in DataStore.
 */
class AssetLibraryRepository(context: Context) {
    private val appContext = context.applicationContext

    val importedModelsDir: File get() = File(appContext.filesDir, "imported_models").apply { mkdirs() }
    val importedSoundsDir: File get() = File(appContext.filesDir, "imported_sounds").apply { mkdirs() }
    val importedGeoDir: File get() = File(appContext.filesDir, "imported_geo").apply { mkdirs() }

    private object Keys {
        val ASSETS_JSON = stringPreferencesKey("imported_assets_json")
        val ASSIGNMENTS_JSON = stringPreferencesKey("sound_assignments_json")
        val SHOTS_JSON = stringPreferencesKey("film_shots_json")
        val BORDERS_FILE = stringPreferencesKey("borders_file_name")
    }

    val flow: Flow<AssetLibraryState> = appContext.assetLibraryDataStore.data.map { prefs ->
        AssetLibraryState(
            importedAssets = decodeAssets(prefs[Keys.ASSETS_JSON]),
            soundFiles = importedSoundsDir.listFiles()?.map { it.name }?.sorted() ?: emptyList(),
            soundAssignments = decodeAssignments(prefs[Keys.ASSIGNMENTS_JSON]),
            filmShots = decodeShots(prefs[Keys.SHOTS_JSON]),
            bordersFileName = prefs[Keys.BORDERS_FILE]
        )
    }

    fun displayNameFor(uri: Uri): String {
        var name: String? = null
        try {
            appContext.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) name = cursor.getString(idx)
            }
        } catch (_: Exception) {
        }
        return sanitizeFileName(name ?: uri.lastPathSegment ?: "asset_${System.currentTimeMillis()}")
    }

    /** Copy a SAF-picked file into internal storage; returns the stored file name. */
    fun copyImportedFile(uri: Uri, dir: File, fallbackName: String): File {
        dir.mkdirs()
        val rawName = displayNameFor(uri).ifBlank { fallbackName }
        var target = File(dir, rawName)
        if (target.exists()) {
            val dot = rawName.lastIndexOf('.')
            val stem = if (dot > 0) rawName.substring(0, dot) else rawName
            val ext = if (dot > 0) rawName.substring(dot) else ""
            target = File(dir, "${stem}_${System.currentTimeMillis() % 100000}$ext")
        }
        val input = appContext.contentResolver.openInputStream(uri)
            ?: throw IllegalArgumentException("تعذّر فتح الملف المختار من الجهاز.")
        input.use { ins ->
            target.outputStream().use { out -> ins.copyTo(out) }
        }
        return target
    }

    fun modelFile(fileName: String): File = File(importedModelsDir, fileName)
    fun soundFile(fileName: String): File = File(importedSoundsDir, fileName)
    fun bordersFile(fileName: String): File = File(importedGeoDir, fileName)

    suspend fun saveAssets(records: List<ImportedAssetRecord>) {
        val arr = JSONArray()
        records.forEach { arr.put(it.toJson()) }
        appContext.assetLibraryDataStore.edit { it[Keys.ASSETS_JSON] = arr.toString() }
    }

    suspend fun saveAssignments(assignments: Map<String, String>) {
        val obj = JSONObject()
        assignments.forEach { (k, v) -> obj.put(k, v) }
        appContext.assetLibraryDataStore.edit { it[Keys.ASSIGNMENTS_JSON] = obj.toString() }
    }

    suspend fun saveShots(shots: List<FilmShot>) {
        val arr = JSONArray()
        shots.forEach { arr.put(it.toJson()) }
        appContext.assetLibraryDataStore.edit { it[Keys.SHOTS_JSON] = arr.toString() }
    }

    suspend fun saveBordersFile(fileName: String?) {
        appContext.assetLibraryDataStore.edit {
            if (fileName == null) it.remove(Keys.BORDERS_FILE) else it[Keys.BORDERS_FILE] = fileName
        }
    }

    private fun decodeAssets(raw: String?): List<ImportedAssetRecord> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { i ->
                arr.optJSONObject(i)?.let { ImportedAssetRecord.fromJson(it) }
            }.filter { it.id.isNotBlank() && it.fileName.isNotBlank() }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun decodeAssignments(raw: String?): Map<String, String> {
        if (raw.isNullOrBlank()) return emptyMap()
        return try {
            val obj = JSONObject(raw)
            val out = mutableMapOf<String, String>()
            obj.keys().forEach { k -> out[k] = obj.optString(k) }
            out
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun decodeShots(raw: String?): List<FilmShot> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { i ->
                arr.optJSONObject(i)?.let { FilmShot.fromJson(it) }
            }.filter { it.shotId.isNotBlank() }
        } catch (_: Exception) {
            emptyList()
        }
    }
}

fun sanitizeFileName(raw: String): String {
    val cleaned = raw.substringAfterLast('/').substringAfterLast('\\')
        .trim()
        .replace(Regex("[^A-Za-z0-9._\\-\\u0600-\\u06FF ]"), "_")
        .replace(" ", "_")
        .replace(Regex("_+"), "_")
    return cleaned.ifBlank { "asset_${System.currentTimeMillis()}" }
}

fun sanitizeActorId(raw: String): String {
    val cleaned = raw.lowercase()
        .replace(Regex("[^a-z0-9_\\-]"), "_")
        .replace(Regex("_+"), "_")
        .trim('_')
    return cleaned.ifBlank { "asset" }
}
