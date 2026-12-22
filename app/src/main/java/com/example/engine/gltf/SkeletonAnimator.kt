package com.example.engine.gltf

import kotlin.math.abs

/**
 * Forward-kinematics posing + CPU linear-blend skinning for [GltfModel].
 *
 * Pipeline per pose:
 *  1. sample one animation clip at time t (translation/rotation/scale channels),
 *  2. apply manual per-bone rotations (director FK sliders / secondary bone sway),
 *  3. walk the node hierarchy computing world matrices,
 *  4. skin vertices: sum(weight_j * (worldJoint_j * inverseBind_j) * v),
 *     rigid meshes are transformed by their node's world matrix.
 */
object SkeletonAnimator {

    /** Parsed bind-pose bounds, computed once per model (stable camera fit). */
    fun bindBounds(model: GltfModel): Pair<Vec3, Vec3> {
        val pose = pose(model, clip = null, timeSec = 0f)
        var minX = Float.POSITIVE_INFINITY; var minY = Float.POSITIVE_INFINITY; var minZ = Float.POSITIVE_INFINITY
        var maxX = Float.NEGATIVE_INFINITY; var maxY = Float.NEGATIVE_INFINITY; var maxZ = Float.NEGATIVE_INFINITY
        var any = false
        for (prim in pose.primitives) {
            val p = prim.positions
            var i = 0
            while (i + 2 < p.size) {
                val x = p[i]; val y = p[i + 1]; val z = p[i + 2]
                if (x < minX) minX = x; if (x > maxX) maxX = x
                if (y < minY) minY = y; if (y > maxY) maxY = y
                if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
                any = true
                i += 3
            }
        }
        if (!any) return Vec3.ZERO to Vec3.ONE
        val center = Vec3((minX + maxX) / 2f, (minY + maxY) / 2f, (minZ + maxZ) / 2f)
        val size = Vec3(
            (maxX - minX).coerceAtLeast(1e-4f),
            (maxY - minY).coerceAtLeast(1e-4f),
            (maxZ - minZ).coerceAtLeast(1e-4f)
        )
        return center to size
    }

    /**
     * Sample a clip at [timeSec] (wrapped into [0, duration]).
     * Returns nodeIndex -> partial TRS override (null fields keep bind values).
     */
    fun sampleClip(clip: AnimationClip, timeSec: Float): Map<Int, NodeOverride> {
        if (clip.channels.isEmpty()) return emptyMap()
        val dur = clip.duration
        var t = timeSec
        if (dur > 0f) {
            t %= dur
            if (t < 0f) t += dur
        }
        val out = HashMap<Int, MutableOverrides>()
        for (ch in clip.channels) {
            val times = ch.times
            val comps = if (ch.path == AnimPath.ROTATION) 4 else 3
            if (times.isEmpty() || ch.values.size < comps) continue
            // locate segment
            var seg = 0
            while (seg < times.size - 2 && t > times[seg + 1]) seg++
            val t0 = times[seg]
            val t1 = if (seg + 1 < times.size) times[seg + 1] else t0
            val alpha = if (t1 > t0) ((t - t0) / (t1 - t0)).coerceIn(0f, 1f) else 0f
            fun comp(keyIdx: Int, c: Int): Float {
                val idx = keyIdx * comps + c
                return if (idx < ch.values.size) ch.values[idx] else 0f
            }
            val stepped = ch.interpolation == "STEP"
            val a = alpha.let { if (stepped) 0f else it }
            val ov = out.getOrPut(ch.nodeIndex) { MutableOverrides() }
            when (ch.path) {
                AnimPath.TRANSLATION -> ov.translation = lerpVec3(
                    Vec3(comp(seg, 0), comp(seg, 1), comp(seg, 2)),
                    Vec3(comp(seg + 1, 0), comp(seg + 1, 1), comp(seg + 1, 2)),
                    a
                )
                AnimPath.SCALE -> ov.scale = lerpVec3(
                    Vec3(comp(seg, 0), comp(seg, 1), comp(seg, 2)),
                    Vec3(comp(seg + 1, 0), comp(seg + 1, 1), comp(seg + 1, 2)),
                    a
                )
                AnimPath.ROTATION -> ov.rotation = Quat.slerp(
                    Quat(comp(seg, 0), comp(seg, 1), comp(seg, 2), comp(seg, 3)),
                    Quat(comp(seg + 1, 0), comp(seg + 1, 1), comp(seg + 1, 2), comp(seg + 1, 3)),
                    a
                )
            }
        }
        return out.mapValues { (_, m) -> NodeOverride(m.translation, m.rotation, m.scale) }
    }

    private class MutableOverrides(
        var translation: Vec3? = null,
        var rotation: Quat? = null,
        var scale: Vec3? = null
    )

    /**
     * Pose the model. [manualRotations] are extra local rotations (quaternion,
     * applied as manual * animated) used for FK posing and secondary bone sway.
     * Output vertices are centered on [centerOverride] (or the bind bounds center).
     */
    fun pose(
        model: GltfModel,
        clip: AnimationClip?,
        timeSec: Float,
        manualRotations: Map<Int, Quat> = emptyMap(),
        centerOverride: Vec3? = null,
        precomputedCenter: Vec3? = null
    ): PoseSnapshot {
        val animOverrides = if (clip != null) sampleClip(clip, timeSec) else emptyMap()

        // world matrices via DFS from scene roots (fall back to parentless nodes)
        val world = Array(model.nodes.size) { Mat4.identity() }
        val visited = BooleanArray(model.nodes.size)
        fun localMatrix(node: GltfNodeDef): Mat4 {
            node.matrix?.let { base ->
                // manual rotation still applies on top of a matrix node
                val man = manualRotations[node.index] ?: return base
                val rotM = Mat4.fromTRS(Vec3.ZERO, man, Vec3.ONE)
                val pivot = Mat4.fromTRS(base.translation(), Quat.IDENTITY, Vec3.ONE)
                return pivot * rotM * Mat4.fromTRS(-base.translation(), Quat.IDENTITY, Vec3.ONE) * base
            }
            val ov = animOverrides[node.index]
            var rot = ov?.rotation ?: node.rotation
            manualRotations[node.index]?.let { man -> rot = (man * rot).normalized() }
            return Mat4.fromTRS(
                ov?.translation ?: node.translation,
                rot,
                ov?.scale ?: node.scale
            )
        }
        fun visit(index: Int, parentWorld: Mat4) {
            if (index !in model.nodes.indices || visited[index]) return
            visited[index] = true
            val w = parentWorld * localMatrix(model.nodes[index])
            world[index] = w
            model.nodes[index].children.forEach { visit(it, w) }
        }
        model.sceneRoots.forEach { visit(it, Mat4.identity()) }
        // anything not reached (orphan joints etc.) — pose from identity parent
        for (n in model.nodes) if (!visited[n.index]) visit(n.index, Mat4.identity())

        val center = centerOverride ?: precomputedCenter ?: Vec3.ZERO
        val posed = mutableListOf<PosedPrimitive>()
        val jointsWorldPos = model.nodes.indices.map { world[it].translation() - center }

        for (node in model.nodes) {
            val meshIndex = node.meshIndex ?: continue
            val mesh = model.meshes.getOrNull(meshIndex) ?: continue
            val skin = node.skinIndex?.let { model.skins.getOrNull(it) }
                ?: model.skins.firstOrNull { it.joints.isNotEmpty() }
            val nodeWorld = world[node.index]
            // joint matrices for this skin: worldJoint * inverseBind, shared by primitives
            val jointMats: List<Mat4> = if (skin == null) emptyList() else skin.joints.mapIndexed { idx, jointNode ->
                val ibmArr = skin.inverseBindMatrices
                val base = idx * 16
                val ibm = if (base + 15 < ibmArr.size) {
                    val copy = FloatArray(16)
                    System.arraycopy(ibmArr, base, copy, 0, 16)
                    Mat4.fromGlTFArray(copy)
                } else Mat4.identity()
                world[jointNode] * ibm
            }
            fun skinJoint(j: Int): Mat4 = jointMats[j]
            for (prim in mesh.primitives) {
                val vCount = prim.positions.size / 3
                val outPos = FloatArray(prim.positions.size)
                val outNorm = prim.normals?.let { FloatArray(it.size) }
                val skinned = skin != null && prim.jointIndices != null && prim.jointWeights != null && skin.joints.isNotEmpty()
                for (v in 0 until vCount) {
                    val p = Vec3(prim.positions[v * 3], prim.positions[v * 3 + 1], prim.positions[v * 3 + 2])
                    val nrm = prim.normals?.let { Vec3(it[v * 3], it[v * 3 + 1], it[v * 3 + 2]) }
                    if (skinned) {
                        var acc = Vec3.ZERO
                        var accN = Vec3.ZERO
                        var wSum = 0f
                        for (k in 0..3) {
                            val w = prim.jointWeights[v * 4 + k]
                            if (abs(w) < 1e-6f) continue
                            val j = prim.jointIndices[v * 4 + k]
                            if (j !in skin.joints.indices) continue
                            val jm = skinJoint(j)
                            acc += jm.transformPoint(p) * w
                            if (nrm != null) accN += jm.transformDirection(nrm) * w
                            wSum += w
                        }
                        if (wSum <= 1e-6f) acc = nodeWorld.transformPoint(p)
                        outPos[v * 3] = acc.x - center.x
                        outPos[v * 3 + 1] = acc.y - center.y
                        outPos[v * 3 + 2] = acc.z - center.z
                        if (outNorm != null && nrm != null) {
                            val nn = if (wSum > 1e-6f) accN else nodeWorld.transformDirection(nrm)
                            outNorm[v * 3] = nn.x; outNorm[v * 3 + 1] = nn.y; outNorm[v * 3 + 2] = nn.z
                        }
                    } else {
                        val tp = nodeWorld.transformPoint(p) - center
                        outPos[v * 3] = tp.x; outPos[v * 3 + 1] = tp.y; outPos[v * 3 + 2] = tp.z
                        if (outNorm != null && nrm != null) {
                            val tn = nodeWorld.transformDirection(nrm)
                            outNorm[v * 3] = tn.x; outNorm[v * 3 + 1] = tn.y; outNorm[v * 3 + 2] = tn.z
                        }
                    }
                }
                posed.add(PosedPrimitive(outPos, outNorm, prim.vertexColors, prim.indices, prim.materialIndex))
            }
        }
        return PoseSnapshot(
            primitives = posed,
            jointWorldPositions = jointsWorldPos,
            worldMatrices = world.toList(),
            boundsCenter = center,
            boundsSize = Vec3.ONE
        )
    }
}
