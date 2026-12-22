package com.example.engine.gltf

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder

class GltfParseException(message: String) : Exception(message)

/**
 * Minimal but real glTF 2.0 reader for binary .glb and embedded .gltf files:
 * node hierarchies, skins/joints, skinned meshes, materials (with texture
 * sampled into per-vertex colors), and animation clips.
 *
 * Unsupported, with an explicit Arabic error so users know what to fix:
 * Draco / meshopt compressed geometry, sparse accessors, external .bin buffers.
 */
object GltfParser {

    fun parseBytes(sourceName: String, bytes: ByteArray): GltfModel {
        if (bytes.size >= 4 && bytes[0] == 'g'.code.toByte() && bytes[1] == 'l'.code.toByte() &&
            bytes[2] == 'T'.code.toByte() && bytes[3] == 'F'.code.toByte()
        ) {
            return parseGlb(sourceName, bytes)
        }
        val text = bytes.decodeToString().trim()
        if (!text.startsWith("{")) {
            throw GltfParseException("الملف ليس GLB ولا glTF JSON صالح (لا توجد بصمة glTF في البداية).")
        }
        return parseJsonRoot(sourceName, JSONObject(text), binChunk = null)
    }

    private fun parseGlb(sourceName: String, bytes: ByteArray): GltfModel {
        val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        if (bb.remaining() < 20) throw GltfParseException("ملف GLB قصير جداً أو تالف.")
        bb.position(12)
        var jsonText: String? = null
        var bin: ByteArray? = null
        while (bb.remaining() >= 8) {
            val chunkLen = bb.int
            val chunkType = bb.int
            if (chunkLen < 0 || chunkLen > bb.remaining()) break
            val chunkStart = bb.position()
            when (chunkType) {
                0x4E4F534A -> jsonText = bytes.decodeToString(chunkStart, chunkStart + chunkLen).trim()
                0x004E4942 -> {
                    bin = ByteArray(chunkLen)
                    bb.get(bin)
                }
                else -> bb.position(chunkStart + chunkLen)
            }
            if (bb.position() < chunkStart + chunkLen) bb.position(chunkStart + chunkLen)
        }
        val jt = jsonText ?: throw GltfParseException("GLB بدون JSON chunk — الملف تالف.")
        return parseJsonRoot(sourceName, JSONObject(jt), binChunk = bin)
    }

    private data class BufferViewDef(
        val buffer: Int,
        val byteOffset: Int,
        val byteLength: Int,
        val byteStride: Int?
    )

    private data class AccessorDef(
        val bufferView: Int,
        val byteOffset: Int,
        val componentType: Int,
        val count: Int,
        val type: String,
        val normalized: Boolean,
        val sparse: Boolean
    )

    private fun parseJsonRoot(sourceName: String, root: JSONObject, binChunk: ByteArray?): GltfModel {
        val extUsed = mutableListOf<String>()
        root.optJSONArray("extensionsUsed")?.let { arr ->
            for (i in 0 until arr.length()) extUsed.add(arr.optString(i))
        }
        if (extUsed.any { it.contains("draco", true) || it.contains("meshopt", true) }) {
            throw GltfParseException(
                "هذا النموذج مضغوط بـ Draco/meshopt وغير مدعوم في العارض الحالي. " +
                    "أعد تصديره من Blender كـ .glb عادي بدون ضغط رقمي (Export > glTF Binary, بدون Draco)."
            )
        }

        // ---- buffers ----
        val buffers = mutableListOf<ByteArray>()
        root.optJSONArray("buffers")?.let { arr ->
            for (i in 0 until arr.length()) {
                val b = arr.optJSONObject(i) ?: continue
                val uri = b.optString("uri", "")
                val data: ByteArray? = when {
                    uri.startsWith("data:") -> {
                        val comma = uri.indexOf(',')
                        if (comma < 0) null else try {
                            Base64.decode(uri.substring(comma + 1), Base64.DEFAULT)
                        } catch (_: Exception) {
                            null
                        }
                    }
                    uri.isEmpty() && i == 0 && binChunk != null -> binChunk
                    uri.isNotEmpty() && !uri.startsWith("data:") -> throw GltfParseException(
                        "ملف glTF يشير إلى مخزن خارجي ($uri) — استورد نسخة .glb مدمجة بدلاً منه."
                    )
                    else -> null
                }
                buffers.add(data ?: ByteArray(0))
            }
        }
        if (buffers.isEmpty() || buffers.all { it.isEmpty() }) {
            if (binChunk != null && binChunk.isNotEmpty()) {
                buffers.clear(); buffers.add(binChunk)
            }
        }

        // ---- bufferViews / accessors ----
        val bufferViews = mutableListOf<BufferViewDef>()
        root.optJSONArray("bufferViews")?.let { arr ->
            for (i in 0 until arr.length()) {
                val v = arr.getJSONObject(i)
                bufferViews.add(
                    BufferViewDef(
                        buffer = v.optInt("buffer", 0),
                        byteOffset = v.optInt("byteOffset", 0),
                        byteLength = v.optInt("byteLength", 0),
                        byteStride = if (v.has("byteStride")) v.optInt("byteStride") else null
                    )
                )
            }
        }
        val accessors = mutableListOf<AccessorDef>()
        root.optJSONArray("accessors")?.let { arr ->
            for (i in 0 until arr.length()) {
                val a = arr.getJSONObject(i)
                accessors.add(
                    AccessorDef(
                        bufferView = a.optInt("bufferView", -1),
                        byteOffset = a.optInt("byteOffset", 0),
                        componentType = a.optInt("componentType", 5126),
                        count = a.optInt("count", 0),
                        type = a.optString("type", "SCALAR"),
                        normalized = a.optBoolean("normalized", false),
                        sparse = a.has("sparse")
                    )
                )
            }
        }

        fun compCount(type: String): Int = when (type) {
            "SCALAR" -> 1; "VEC2" -> 2; "VEC3" -> 3; "VEC4" -> 4
            "MAT2" -> 4; "MAT3" -> 9; "MAT4" -> 16
            else -> 1
        }

        fun compSize(ct: Int): Int = when (ct) {
            5120, 5121 -> 1; 5122, 5123 -> 2; 5125, 5126 -> 4
            else -> 4
        }

        fun readFloats(accIndex: Int): FloatArray {
            val acc = accessors.getOrNull(accIndex) ?: throw GltfParseException("accessor $accIndex غير موجود")
            if (acc.sparse) throw GltfParseException("accessor متناثر (sparse) غير مدعوم — أعد التصدير من Blender بدون Sparse Accessors.")
            val bv = bufferViews.getOrNull(acc.bufferView) ?: throw GltfParseException("accessor $accIndex بلا bufferView")
            val buf = buffers.getOrNull(bv.buffer) ?: throw GltfParseException("bufferView يشير إلى مخزن مفقود")
            val comps = compCount(acc.type)
            val stride = bv.byteStride ?: (compSize(acc.componentType) * comps)
            val bb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN)
            val out = FloatArray(acc.count * comps)
            for (i in 0 until acc.count) {
                val base = bv.byteOffset + acc.byteOffset + i * stride
                for (c in 0 until comps) {
                    val off = base + c * compSize(acc.componentType)
                    if (off < 0 || off + compSize(acc.componentType) > buf.size) continue
                    out[i * comps + c] = when (acc.componentType) {
                        5126 -> bb.getFloat(off)
                        5125 -> bb.getInt(off).toLong().and(0xFFFFFFFFL).toFloat()
                        5123 -> if (acc.normalized) bb.getShort(off).toInt().and(0xFFFF) / 65535f else bb.getShort(off).toInt().and(0xFFFF).toFloat()
                        5122 -> if (acc.normalized) bb.getShort(off).toFloat() / 32767f else bb.getShort(off).toFloat()
                        5121 -> if (acc.normalized) (bb.get(off).toInt() and 0xFF) / 255f else (bb.get(off).toInt() and 0xFF).toFloat()
                        5120 -> if (acc.normalized) bb.get(off).toFloat() / 127f else bb.get(off).toFloat()
                        else -> bb.getFloat(off.coerceAtMost(buf.size - 4))
                    }
                }
            }
            return out
        }

        fun readInts(accIndex: Int): IntArray {
            val acc = accessors.getOrNull(accIndex) ?: throw GltfParseException("index accessor $accIndex غير موجود")
            val bv = bufferViews.getOrNull(acc.bufferView) ?: throw GltfParseException("index accessor بلا bufferView")
            val buf = buffers.getOrNull(bv.buffer) ?: throw GltfParseException("buffer مفقود")
            val comps = compCount(acc.type)
            val stride = bv.byteStride ?: (compSize(acc.componentType) * comps)
            val bb = ByteBuffer.wrap(buf).order(ByteOrder.LITTLE_ENDIAN)
            val out = IntArray(acc.count * comps)
            for (i in 0 until acc.count) {
                val base = bv.byteOffset + acc.byteOffset + i * stride
                for (c in 0 until comps) {
                    val off = base + c * compSize(acc.componentType)
                    if (off < 0 || off + compSize(acc.componentType) > buf.size) continue
                    out[i * comps + c] = when (acc.componentType) {
                        5123, 5121 -> when (acc.componentType) {
                            5123 -> bb.getShort(off).toInt() and 0xFFFF
                            else -> bb.get(off).toInt() and 0xFF
                        }
                        5126 -> bb.getFloat(off).toInt()
                        5122 -> bb.getShort(off).toInt()
                        5120 -> bb.get(off).toInt()
                        else -> bb.getInt(off)
                    }
                }
            }
            return out
        }

        // ---- materials & textures (sampled into vertex colors later) ----
        data class MatTmp(val def: GltfMaterialDef, val textureIndex: Int?)

        val matTmps = mutableListOf<MatTmp>()
        root.optJSONArray("materials")?.let { arr ->
            for (i in 0 until arr.length()) {
                val m = arr.optJSONObject(i) ?: continue
                val pbr = m.optJSONObject("pbrMetallicRoughness") ?: JSONObject()
                val bc = pbr.optJSONArray("baseColorFactor")
                val color = floatArrayOf(1f, 1f, 1f, 1f)
                if (bc != null) for (c in 0..3) color[c] = bc.optDouble(c, 1.0).toFloat()
                val texIdx = pbr.optJSONObject("baseColorTexture")?.optInt("index", -1)?.takeIf { it >= 0 }
                matTmps.add(
                    MatTmp(
                        GltfMaterialDef(
                            name = m.optString("name", "material_$i"),
                            baseColor = color,
                            metallicFactor = pbr.optDouble("metallicFactor", 0.0).toFloat(),
                            roughnessFactor = pbr.optDouble("roughnessFactor", 1.0).toFloat()
                        ), texIdx
                    )
                )
            }
        }
        val textures = mutableListOf<Int>() // texture index -> image index
        root.optJSONArray("textures")?.let { arr ->
            for (i in 0 until arr.length()) {
                textures.add(arr.optJSONObject(i)?.optInt("source", -1) ?: -1)
            }
        }
        val imageBitmaps = mutableListOf<Bitmap?>()
        val bitmapCache = HashMap<Int, Bitmap?>()
        fun bitmapForImage(imageIndex: Int): Bitmap? {
            if (bitmapCache.containsKey(imageIndex)) return bitmapCache[imageIndex]
            var bmp: Bitmap? = null
            try {
                val images = root.optJSONArray("images")
                val img = images?.optJSONObject(imageIndex)
                val bvIdx = img?.optInt("bufferView", -1) ?: -1
                if (img != null && bvIdx >= 0) {
                    val bv = bufferViews.getOrNull(bvIdx)
                    val buf = bv?.let { buffers.getOrNull(it.buffer) }
                    if (bv != null && buf != null) {
                        val bytes = buf.copyOfRange(bv.byteOffset, bv.byteOffset + bv.byteLength)
                        val opts = BitmapFactory.Options()
                        opts.inJustDecodeBounds = true
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                        var sample = 1
                        while (opts.outWidth / (sample * 2) >= 512 && opts.outHeight / (sample * 2) >= 512) sample *= 2
                        val o2 = BitmapFactory.Options().apply { inSampleSize = sample }
                        bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o2)
                        if (bmp != null && (bmp.width > 700 || bmp.height > 700)) {
                            val scaled = Bitmap.createScaledBitmap(bmp, 700, (700f * bmp.height / bmp.width).toInt().coerceAtLeast(1), true)
                            if (scaled !== bmp) bmp.recycle()
                            bmp = scaled
                        }
                    }
                }
            } catch (_: Exception) {
                bmp = null
            }
            bitmapCache[imageIndex] = bmp
            return bmp
        }

        fun sampleBitmap(bmp: Bitmap, u: Float, v: Float): FloatArray {
            val uu = ((u % 1f) + 1f) % 1f
            val vv = ((v % 1f) + 1f) % 1f
            val x = (uu * (bmp.width - 1)).toInt().coerceIn(0, bmp.width - 1)
            val y = (vv * (bmp.height - 1)).toInt().coerceIn(0, bmp.height - 1)
            val px = try { bmp.getPixel(x, y) } catch (_: Exception) { 0xFFFFFFFF.toInt() }
            return floatArrayOf(
                ((px shr 16) and 0xFF) / 255f,
                ((px shr 8) and 0xFF) / 255f,
                (px and 0xFF) / 255f
            )
        }

        // ---- meshes ----
        val meshes = mutableListOf<GltfMeshDef>()
        root.optJSONArray("meshes")?.let { arr ->
            for (mi in 0 until arr.length()) {
                val meshObj = arr.optJSONObject(mi) ?: continue
                val prims = mutableListOf<GltfPrimitiveDef>()
                val primArr = meshObj.optJSONArray("primitives") ?: JSONArray()
                for (pi in 0 until primArr.length()) {
                    val p = primArr.optJSONObject(pi) ?: continue
                    val attrs = p.optJSONObject("attributes") ?: continue
                    val posIdx = attrs.optInt("POSITION", -1)
                    if (posIdx < 0) continue
                    val positions = readFloats(posIdx)
                    val vertexCount = positions.size / 3
                    val normals = if (attrs.has("NORMAL")) readFloats(attrs.optInt("NORMAL")) else null
                    val uvs = if (attrs.has("TEXCOORD_0")) readFloats(attrs.optInt("TEXCOORD_0")) else null
                    val color0 = if (attrs.has("COLOR_0")) readFloats(attrs.optInt("COLOR_0")) else null
                    val jointIndices = if (attrs.has("JOINTS_0")) readInts(attrs.optInt("JOINTS_0")) else null
                    val jointWeights = if (attrs.has("WEIGHTS_0")) readFloats(attrs.optInt("WEIGHTS_0")) else null
                    val matIndex = if (p.has("material")) p.optInt("material", -1).takeIf { it >= 0 } else null
                    val mat = matIndex?.let { matTmps.getOrNull(it) }
                    val base = mat?.def?.baseColor ?: floatArrayOf(1f, 1f, 1f, 1f)
                    val bmp: Bitmap? = mat?.textureIndex?.let { ti ->
                        textures.getOrNull(ti)?.takeIf { it >= 0 }?.let { bitmapForImage(it) }
                    }
                    val vcolors = FloatArray(vertexCount * 3)
                    for (v in 0 until vertexCount) {
                        var r = base[0]; var g = base[1]; var b = base[2]
                        if (bmp != null && uvs != null && uvs.size >= v * 2 + 2) {
                            val s = sampleBitmap(bmp, uvs[v * 2], uvs[v * 2 + 1])
                            r *= s[0]; g *= s[1]; b *= s[2]
                        }
                        if (color0 != null) {
                            val comps = if (color0.size == vertexCount * 4) 4 else 3
                            if (color0.size >= v * comps + 3) {
                                r *= color0[v * comps]; g *= color0[v * comps + 1]; b *= color0[v * comps + 2]
                            }
                        }
                        vcolors[v * 3] = r.coerceIn(0f, 1f)
                        vcolors[v * 3 + 1] = g.coerceIn(0f, 1f)
                        vcolors[v * 3 + 2] = b.coerceIn(0f, 1f)
                    }
                    val idxList = mutableListOf<Int>()
                    val srcIndices: IntArray = if (p.has("indices")) readInts(p.optInt("indices"))
                    else IntArray(vertexCount) { it }
                    val mode = p.optInt("mode", 4)
                    when (mode) {
                        4 -> srcIndices.forEach { idxList.add(it) }
                        5 -> for (i in 0 until srcIndices.size - 2) {
                            if (i % 2 == 0) {
                                idxList.add(srcIndices[i]); idxList.add(srcIndices[i + 1]); idxList.add(srcIndices[i + 2])
                            } else {
                                idxList.add(srcIndices[i + 1]); idxList.add(srcIndices[i]); idxList.add(srcIndices[i + 2])
                            }
                        }
                        6 -> for (i in 1 until srcIndices.size - 1) {
                            idxList.add(srcIndices[0]); idxList.add(srcIndices[i]); idxList.add(srcIndices[i + 1])
                        }
                        else -> srcIndices.forEach { idxList.add(it) }
                    }
                    prims.add(
                        GltfPrimitiveDef(
                            positions = positions,
                            normals = normals,
                            vertexColors = vcolors,
                            jointIndices = jointIndices,
                            jointWeights = jointWeights,
                            indices = idxList.toIntArray(),
                            materialIndex = matIndex
                        )
                    )
                }
                meshes.add(GltfMeshDef(meshObj.optString("name", "mesh_$mi"), prims))
            }
        }

        // ---- nodes ----
        val nodes = mutableListOf<GltfNodeDef>()
        root.optJSONArray("nodes")?.let { arr ->
            for (ni in 0 until arr.length()) {
                val n = arr.optJSONObject(ni) ?: continue
                fun vec3(key: String, def: Vec3): Vec3 {
                    val a = n.optJSONArray(key) ?: return def
                    if (a.length() < 3) return def
                    return Vec3(a.optDouble(0, 0.0).toFloat(), a.optDouble(1, 0.0).toFloat(), a.optDouble(2, 0.0).toFloat())
                }
                val rotArr = n.optJSONArray("rotation")
                val rot = if (rotArr != null && rotArr.length() >= 4) Quat(
                    rotArr.optDouble(0, 0.0).toFloat(), rotArr.optDouble(1, 0.0).toFloat(),
                    rotArr.optDouble(2, 0.0).toFloat(), rotArr.optDouble(3, 1.0).toFloat()
                ).normalized() else Quat.IDENTITY
                val children = mutableListOf<Int>()
                n.optJSONArray("children")?.let { ch -> for (ci in 0 until ch.length()) children.add(ch.optInt(ci)) }
                val matrix = n.optJSONArray("matrix")?.let { ma ->
                    if (ma.length() == 16) {
                        val f = FloatArray(16)
                        for (k in 0..15) f[k] = ma.optDouble(k, 0.0).toFloat()
                        Mat4.fromGlTFArray(f)
                    } else null
                }
                nodes.add(
                    GltfNodeDef(
                        index = ni,
                        name = n.optString("name", ""),
                        children = children,
                        meshIndex = if (n.has("mesh")) n.optInt("mesh", -1).takeIf { it >= 0 } else null,
                        skinIndex = if (n.has("skin")) n.optInt("skin", -1).takeIf { it >= 0 } else null,
                        translation = vec3("translation", Vec3.ZERO),
                        rotation = rot,
                        scale = vec3("scale", Vec3.ONE),
                        matrix = matrix
                    )
                )
            }
        }
        val parentOf = IntArray(nodes.size) { -1 }
        nodes.forEach { nd -> nd.children.forEach { ch -> if (ch in parentOf.indices) parentOf[ch] = nd.index } }

        // ---- skins ----
        val skins = mutableListOf<GltfSkinDef>()
        root.optJSONArray("skins")?.let { arr ->
            for (si in 0 until arr.length()) {
                val s = arr.optJSONObject(si) ?: continue
                val joints = mutableListOf<Int>()
                s.optJSONArray("joints")?.let { ja -> for (ji in 0 until ja.length()) joints.add(ja.optInt(ji)) }
                val ibm = if (s.has("inverseBindMatrices")) {
                    try { readFloats(s.optInt("inverseBindMatrices")) } catch (_: Exception) { FloatArray(joints.size * 16) }
                } else {
                    val ident = FloatArray(joints.size * 16)
                    for (j in joints.indices) {
                        val b = j * 16
                        ident[b] = 1f; ident[b + 5] = 1f; ident[b + 10] = 1f; ident[b + 15] = 1f
                    }
                    ident
                }
                skins.add(
                    GltfSkinDef(
                        joints = joints,
                        inverseBindMatrices = ibm,
                        skeletonRoot = if (s.has("skeleton")) s.optInt("skeleton", -1).takeIf { it >= 0 } else null
                    )
                )
            }
        }

        // ---- animations ----
        val animations = mutableListOf<AnimationClip>()
        root.optJSONArray("animations")?.let { arr ->
            for (ai in 0 until arr.length()) {
                val a = arr.optJSONObject(ai) ?: continue
                val samplers = mutableListOf<Triple<FloatArray, FloatArray, String>>()
                a.optJSONArray("samplers")?.let { sa ->
                    for (si in 0 until sa.length()) {
                        val sm = sa.optJSONObject(si) ?: continue
                        val times = try { readFloats(sm.optInt("input")) } catch (_: Exception) { floatArrayOf(0f) }
                        var values = try { readFloats(sm.optInt("output")) } catch (_: Exception) { floatArrayOf() }
                        val interp = sm.optString("interpolation", "LINEAR")
                        val pathGuess = interp // values reshaped per channel below
                        samplers.add(Triple(times, values, pathGuess))
                    }
                }
                val channels = mutableListOf<AnimChannel>()
                a.optJSONArray("channels")?.let { ca ->
                    for (ci in 0 until ca.length()) {
                        val ch = ca.optJSONObject(ci) ?: continue
                        val samplerIdx = ch.optInt("sampler", -1)
                        val target = ch.optJSONObject("target") ?: continue
                        val nodeIdx = target.optInt("node", -1)
                        if (nodeIdx < 0 || samplerIdx !in samplers.indices) continue
                        val path = when (target.optString("path", "rotation").lowercase()) {
                            "translation" -> AnimPath.TRANSLATION
                            "scale" -> AnimPath.SCALE
                            else -> AnimPath.ROTATION
                        }
                        val (times, rawValues, interp) = samplers[samplerIdx]
                        val comps = if (path == AnimPath.ROTATION) 4 else 3
                        val values: FloatArray = if (interp == "CUBICSPLINE") {
                            val keys = times.size
                            val out = FloatArray(keys * comps)
                            for (k in 0 until keys) {
                                val src = k * comps * 3 + comps // middle (value) triple
                                for (c in 0 until comps) {
                                    out[k * comps + c] = if (src + c < rawValues.size) rawValues[src + c] else 0f
                                }
                            }
                            out
                        } else rawValues
                        if (times.isEmpty() || values.isEmpty()) continue
                        channels.add(AnimChannel(nodeIdx, path, times, values, interp))
                    }
                }
                if (channels.isNotEmpty()) {
                    animations.add(AnimationClip(a.optString("name", "clip_$ai"), channels))
                }
            }
        }

        // ---- scene roots ----
        var sceneRoots: List<Int> = emptyList()
        val scenes = root.optJSONArray("scenes")
        val sceneIdx = root.optInt("scene", 0)
        val sceneObj = scenes?.optJSONObject(sceneIdx) ?: scenes?.optJSONObject(0)
        sceneObj?.optJSONArray("nodes")?.let { na ->
            val list = mutableListOf<Int>()
            for (i in 0 until na.length()) list.add(na.optInt(i))
            sceneRoots = list.filter { it in nodes.indices }
        }
        if (sceneRoots.isEmpty()) {
            sceneRoots = nodes.filter { parentOf[it.index] < 0 }.map { it.index }
        }

        return GltfModel(
            sourceName = sourceName,
            nodes = nodes,
            meshes = meshes,
            skins = skins,
            materials = matTmps.map { it.def },
            animations = animations,
            sceneRoots = sceneRoots,
            parentOf = parentOf
        )
    }
}
