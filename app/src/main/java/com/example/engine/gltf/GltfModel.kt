package com.example.engine.gltf

/**
 * In-memory glTF 2.0 model: node hierarchy, skins (real bone joints),
 * skinned meshes, materials and animation clips. Parsed from .glb / .gltf.
 */

data class GltfNodeDef(
    val index: Int,
    val name: String,
    val children: List<Int> = emptyList(),
    val meshIndex: Int? = null,
    val skinIndex: Int? = null,
    val translation: Vec3 = Vec3.ZERO,
    val rotation: Quat = Quat.IDENTITY,
    val scale: Vec3 = Vec3.ONE,
    /** Present when the source node uses a matrix instead of TRS. */
    val matrix: Mat4? = null
)

data class GltfSkinDef(
    val joints: List<Int>,
    /** 16 floats per joint, column-major inverse bind matrix. */
    val inverseBindMatrices: FloatArray,
    val skeletonRoot: Int? = null
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is GltfSkinDef) return false
        return joints == other.joints && skeletonRoot == other.skeletonRoot &&
            inverseBindMatrices.contentEquals(other.inverseBindMatrices)
    }

    override fun hashCode(): Int {
        var r = joints.hashCode()
        r = 31 * r + inverseBindMatrices.contentHashCode()
        return 31 * r + (skeletonRoot ?: -1)
    }
}

data class GltfMaterialDef(
    val name: String,
    /** Linear-ish RGBA base color factor (0..1 per channel). */
    val baseColor: FloatArray = floatArrayOf(1f, 1f, 1f, 1f),
    val metallicFactor: Float = 0f,
    val roughnessFactor: Float = 1f
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is GltfMaterialDef) return false
        return name == other.name && baseColor.contentEquals(other.baseColor) &&
            metallicFactor == other.metallicFactor && roughnessFactor == other.roughnessFactor
    }

    override fun hashCode(): Int {
        var r = name.hashCode()
        r = 31 * r + baseColor.contentHashCode()
        r = 31 * r + metallicFactor.hashCode()
        return 31 * r + roughnessFactor.hashCode()
    }
}

class GltfPrimitiveDef(
    val positions: FloatArray,              // xyz per vertex (bind space)
    val normals: FloatArray?,               // xyz per vertex, may be null
    /** Per-vertex RGB (0..1): texture sample * baseColor * COLOR_0, precomputed at parse time. */
    val vertexColors: FloatArray,           // rgb per vertex
    val jointIndices: IntArray?,            // 4 per vertex, indices into skin.joints
    val jointWeights: FloatArray?,          // 4 per vertex
    val indices: IntArray,                  // triangle indices
    val materialIndex: Int?
)

data class GltfMeshDef(
    val name: String,
    val primitives: List<GltfPrimitiveDef>
)

enum class AnimPath { TRANSLATION, ROTATION, SCALE }

data class AnimChannel(
    val nodeIndex: Int,
    val path: AnimPath,
    val times: FloatArray,
    /** Components per key: 3 for translation/scale, 4 for rotation (xyz w).
     *  For CUBICSPLINE sources only the value triple/quad per key is kept. */
    val values: FloatArray,
    val interpolation: String = "LINEAR"
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is AnimChannel) return false
        return nodeIndex == other.nodeIndex && path == other.path && interpolation == other.interpolation &&
            times.contentEquals(other.times) && values.contentEquals(other.values)
    }

    override fun hashCode(): Int {
        var r = nodeIndex
        r = 31 * r + path.hashCode()
        r = 31 * r + times.contentHashCode()
        return 31 * r + values.contentHashCode()
    }
}

data class AnimationClip(
    val name: String,
    val channels: List<AnimChannel>
) {
    val duration: Float
        get() = channels.maxOfOrNull { it.times.lastOrNull() ?: 0f } ?: 0f
}

class GltfModel(
    val sourceName: String,
    val nodes: List<GltfNodeDef>,
    val meshes: List<GltfMeshDef>,
    val skins: List<GltfSkinDef>,
    val materials: List<GltfMaterialDef>,
    val animations: List<AnimationClip>,
    /** Node indices of the default scene roots. */
    val sceneRoots: List<Int>,
    /** parent[node] = parent node index or -1 */
    val parentOf: IntArray
) {
    val totalTriangles: Int by lazy {
        meshes.sumOf { mesh -> mesh.primitives.sumOf { it.indices.size / 3 } }
    }
    val totalVertices: Int by lazy {
        meshes.sumOf { mesh -> mesh.primitives.sumOf { it.positions.size / 3 } }
    }
    val totalJoints: Int by lazy {
        skins.sumOf { it.joints.size }
    }

    /** All skin-joint node indices (union, stable order). */
    val jointNodes: List<Int> by lazy {
        val seen = LinkedHashSet<Int>()
        skins.forEach { skin -> seen.addAll(skin.joints) }
        seen.toList()
    }

    fun nodeName(index: Int): String = nodes.getOrNull(index)?.name?.takeIf { it.isNotBlank() } ?: "node_$index"

    fun jointNodeByNameSubstring(token: String): Int? {
        val t = token.lowercase()
        return jointNodes.firstOrNull { nodeName(it).lowercase().contains(t) }
    }

    /** Depth of a node in the hierarchy (0 = root). */
    fun depthOf(index: Int): Int {
        var d = 0
        var cur = index
        val guard = nodes.size + 1
        var steps = 0
        while (cur >= 0 && steps < guard) {
            cur = parentOf.getOrElse(cur) { -1 }
            if (cur >= 0) d++
            steps++
        }
        return d
    }
}

/** Partial node transform override produced by animation sampling / manual posing. */
data class NodeOverride(
    val translation: Vec3? = null,
    val rotation: Quat? = null,
    val scale: Vec3? = null
)

/** A primitive made ready to draw for one frame: posed vertices + normals + colors. */
class PosedPrimitive(
    val positions: FloatArray,
    val normals: FloatArray?,
    val colors: FloatArray,
    val indices: IntArray,
    val materialIndex: Int?
)

/** Result of posing a model at one instant. Positions are centered on the bind-pose bounds center. */
class PoseSnapshot(
    val primitives: List<PosedPrimitive>,
    /** World translation per node index. */
    val jointWorldPositions: List<Vec3>,
    val worldMatrices: List<Mat4>,
    val boundsCenter: Vec3,
    val boundsSize: Vec3
)
