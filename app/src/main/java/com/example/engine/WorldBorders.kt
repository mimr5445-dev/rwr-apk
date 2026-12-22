package com.example.engine

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.PI
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Real country borders (Natural Earth, public domain) used as a physical
 * surface: point-in-polygon land/sea tests, country lookup, flat
 * equirectangular mapping and orthographic globe projection.
 *
 * Bundled file: assets/geo/world_borders.json (compact format, see
 * tools/build_world_borders.py). Users can also import full GeoJSON.
 */

data class LonLat(val lon: Float, val lat: Float)

class CountryBorder(
    val name: String,
    val code: String,
    /** polygons -> rings -> points. Ring 0 of each polygon is the shell, the rest are holes. */
    val polygons: List<List<List<LonLat>>>
) {
    val bbox: FloatArray by lazy {
        var minLon = 180f; var minLat = 90f; var maxLon = -180f; var maxLat = -90f
        for (poly in polygons) for (ring in poly) for (p in ring) {
            if (p.lon < minLon) minLon = p.lon
            if (p.lon > maxLon) maxLon = p.lon
            if (p.lat < minLat) minLat = p.lat
            if (p.lat > maxLat) maxLat = p.lat
        }
        floatArrayOf(minLon, minLat, maxLon, maxLat)
    }

    fun contains(lon: Float, lat: Float): Boolean {
        val b = bbox
        if (lon < b[0] || lat < b[1] || lon > b[2] || lat > b[3]) return false
        for (poly in polygons) {
            if (poly.isEmpty()) continue
            if (pointInRing(lon, lat, poly[0])) {
                var inHole = false
                for (h in 1 until poly.size) {
                    if (pointInRing(lon, lat, poly[h])) { inHole = true; break }
                }
                if (!inHole) return true
            }
        }
        return false
    }

    companion object {
        /** Ray casting (even-odd) in lon/lat space. */
        fun pointInRing(lon: Float, lat: Float, ring: List<LonLat>): Boolean {
            var inside = false
            var j = ring.size - 1
            for (i in ring.indices) {
                val xi = ring[i].lon; val yi = ring[i].lat
                val xj = ring[j].lon; val yj = ring[j].lat
                val intersects = ((yi > lat) != (yj > lat)) &&
                    (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)
                if (intersects) inside = !inside
                j = i
            }
            return inside
        }
    }
}

object WorldBorders {

    fun normalizeLon(lon: Float): Float {
        var l = lon % 360f
        if (l > 180f) l -= 360f
        if (l < -180f) l += 360f
        return l
    }

    /** Parse the bundled compact format: {"n":name,"c":ISO3,"r":[polygon,[ring,[lon,lat]...]]}. */
    fun parseCompact(jsonText: String): List<CountryBorder> {
        val root = JSONObject(jsonText)
        val arr = root.optJSONArray("countries") ?: JSONArray()
        val out = mutableListOf<CountryBorder>()
        for (i in 0 until arr.length()) {
            val c = arr.optJSONObject(i) ?: continue
            val polysArr = c.optJSONArray("r") ?: JSONArray()
            val polygons = mutableListOf<List<List<LonLat>>>()
            for (p in 0 until polysArr.length()) {
                val rings = parseRingsArray(polysArr.optJSONArray(p))
                if (rings.isNotEmpty()) polygons.add(rings)
            }
            if (polygons.isNotEmpty()) {
                out.add(CountryBorder(c.optString("n", ""), c.optString("c", ""), polygons))
            }
        }
        return out
    }

    /** Parse a standard GeoJSON FeatureCollection (Polygon/MultiPolygon). */
    fun parseGeoJson(jsonText: String): List<CountryBorder> {
        val root = JSONObject(jsonText)
        val features = root.optJSONArray("features") ?: JSONArray()
        val out = mutableListOf<CountryBorder>()
        for (i in 0 until features.length()) {
            val f = features.optJSONObject(i) ?: continue
            val geom = f.optJSONObject("geometry") ?: continue
            val type = geom.optString("type", "")
            val coords = geom.optJSONArray("coordinates") ?: continue
            val props = f.optJSONObject("properties") ?: JSONObject()
            val name = props.optString("name", props.optString("NAME", ""))
            val code = props.optString("ISO3166-1-Alpha-3",
                props.optString("iso_a3", props.optString("ISO_A3", "")))
            val polygons: List<List<List<LonLat>>> = when (type) {
                "Polygon" -> listOf(parseRingsArray(coords))
                "MultiPolygon" -> {
                    val list = mutableListOf<List<List<LonLat>>>()
                    for (p in 0 until coords.length()) {
                        list.add(parseRingsArray(coords.optJSONArray(p)))
                    }
                    list
                }
                else -> emptyList()
            }
            if (polygons.isNotEmpty()) out.add(CountryBorder(name, code, polygons))
        }
        if (out.isEmpty()) throw IllegalArgumentException("لا توجد مضلعات دول في الملف (تأكد أنه GeoJSON من نوع Polygon/MultiPolygon).")
        return out
    }

    private fun parseRingsArray(ringsArr: JSONArray?): List<List<LonLat>> {
        if (ringsArr == null) return emptyList()
        val rings = mutableListOf<List<LonLat>>()
        for (r in 0 until ringsArr.length()) {
            val ringArr = ringsArr.optJSONArray(r) ?: continue
            val pts = mutableListOf<LonLat>()
            for (pi in 0 until ringArr.length()) {
                val pt = ringArr.optJSONArray(pi) ?: continue
                if (pt.length() >= 2) pts.add(LonLat(pt.optDouble(0, 0.0).toFloat(), pt.optDouble(1, 0.0).toFloat()))
            }
            if (pts.size >= 3) rings.add(pts)
        }
        return rings
    }

    fun parseAny(jsonText: String): List<CountryBorder> {
        val trimmed = jsonText.trim()
        return if (trimmed.contains("\"countries\"")) parseCompact(trimmed) else parseGeoJson(trimmed)
    }

    fun countryAt(countries: List<CountryBorder>, lonIn: Float, lat: Float): CountryBorder? {
        val lon = normalizeLon(lonIn)
        if (lat < -90f || lat > 90f) return null
        return countries.firstOrNull { it.contains(lon, lat) }
    }

    fun isLand(countries: List<CountryBorder>, lon: Float, lat: Float): Boolean =
        countryAt(countries, lon, lat) != null

    /** Equirectangular flat-map coordinates: lon -180..180 -> 0..w, lat 90..-90 -> 0..h. */
    fun flatXY(lonIn: Float, lat: Float, w: Float, h: Float): Pair<Float, Float> {
        val lon = normalizeLon(lonIn)
        return ((lon + 180f) / 360f * w) to ((90f - lat) / 180f * h)
    }

    fun flatLonLat(x: Float, y: Float, w: Float, h: Float): LonLat {
        if (w <= 0f || h <= 0f) return LonLat(0f, 0f)
        return LonLat(normalizeLon(x / w * 360f - 180f), 90f - y / h * 180f)
    }

    /**
     * Orthographic globe projection centred at (centerLon, centerLat).
     * Returns (x, y, z) in unit-sphere space: z > 0 is the visible hemisphere.
     * x right, y DOWN (screen convention).
     */
    fun globeProject(lonIn: Float, lat: Float, centerLon: Float, centerLat: Float): Triple<Float, Float, Float> {
        val lam = Math.toRadians(normalizeLon(lonIn - centerLon).toDouble())
        val phi = Math.toRadians(lat.toDouble())
        val phi0 = Math.toRadians(centerLat.toDouble())
        val x = cos(phi) * sin(lam)
        val yDown = -(cos(phi0) * sin(phi) - sin(phi0) * cos(phi) * cos(lam))
        val z = sin(phi0) * sin(phi) + cos(phi0) * cos(phi) * cos(lam)
        return Triple(x.toFloat(), yDown.toFloat(), z.toFloat())
    }

    /** Inverse of [globeProject] for unit (x, yDown) on the disc; null outside the disc. */
    fun globeInverse(x: Float, yDownIn: Float, centerLon: Float, centerLat: Float): LonLat? {
        val yUp = -yDownIn
        val r2 = x * x + yUp * yUp
        if (r2 > 1f) return null
        val z = sqrt(1f - r2)
        val phi0 = Math.toRadians(centerLat.toDouble())
        val sinPhi = sin(phi0) * z + cos(phi0) * yUp
        val phi = Math.asin(sinPhi.coerceIn(-1.0, 1.0))
        val lam = atan2(x.toDouble(), cos(phi0) * z - sin(phi0) * yUp)
        return LonLat(
            normalizeLon((centerLon.toDouble() + Math.toDegrees(lam)).toFloat()),
            Math.toDegrees(phi).toFloat()
        )
    }
}
