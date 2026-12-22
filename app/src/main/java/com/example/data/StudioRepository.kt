package com.example.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.core.SavedScenarioRecord
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject

private val Context.studioDataStore by preferencesDataStore(name = "scenario_studio_prefs")

data class StudioPreferences(
    val muted: Boolean = false,
    val unitScale: Float = 1.0f,
    val cinematicPresetId: String = "preset_standard",
    val savedScenarios: List<SavedScenarioRecord> = emptyList()
)

class StudioRepository(private val context: Context) {
    private object Keys {
        val MUTED = booleanPreferencesKey("muted")
        val UNIT_SCALE = floatPreferencesKey("unit_scale")
        val CINEMATIC_PRESET = stringPreferencesKey("cinematic_preset")
        val SCENARIOS_JSON = stringPreferencesKey("saved_scenarios_json")
    }

    val preferencesFlow: Flow<StudioPreferences> = context.studioDataStore.data.map { prefs ->
        StudioPreferences(
            muted = prefs[Keys.MUTED] ?: false,
            unitScale = prefs[Keys.UNIT_SCALE] ?: 1.0f,
            cinematicPresetId = prefs[Keys.CINEMATIC_PRESET] ?: "preset_standard",
            savedScenarios = decodeScenarios(prefs[Keys.SCENARIOS_JSON])
        )
    }

    suspend fun setMuted(muted: Boolean) {
        context.studioDataStore.edit { it[Keys.MUTED] = muted }
    }

    suspend fun setUnitScale(scale: Float) {
        context.studioDataStore.edit { it[Keys.UNIT_SCALE] = scale }
    }

    suspend fun setCinematicPreset(presetId: String) {
        context.studioDataStore.edit { it[Keys.CINEMATIC_PRESET] = presetId }
    }

    suspend fun saveScenarios(records: List<SavedScenarioRecord>) {
        val arr = JSONArray()
        records.forEach { r ->
            arr.put(
                JSONObject()
                    .put("id", r.id)
                    .put("title", r.title)
                    .put("mapId", r.mapId)
                    .put("yaml", r.yaml)
                    .put("source", r.source)
                    .put("updatedAt", r.updatedAt)
            )
        }
        context.studioDataStore.edit { it[Keys.SCENARIOS_JSON] = arr.toString() }
    }

    private fun decodeScenarios(raw: String?): List<SavedScenarioRecord> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        SavedScenarioRecord(
                            id = o.getString("id"),
                            title = o.getString("title"),
                            mapId = o.getString("mapId"),
                            yaml = o.getString("yaml"),
                            source = o.optString("source", "code"),
                            updatedAt = o.optLong("updatedAt", 0L)
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }
}
