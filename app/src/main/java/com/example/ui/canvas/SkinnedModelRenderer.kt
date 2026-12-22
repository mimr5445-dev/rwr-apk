package com.example.ui.canvas

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.drawText
import androidx.compose.ui.unit.sp
import com.example.engine.gltf.GltfModel
import com.example.engine.gltf.PoseSnapshot
import com.example.engine.gltf.Vec3
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Software 3D renderer for posed glTF models on Compose Canvas:
 * orthographic projection, painter-sorted triangles bucketed by quantized
 * shaded color (one Path per bucket), optional wireframe, and a skeleton
 * overlay (bone lines + joint markers + labels) for the Asset Lab bench.
 */
data class ModelView3D(
    val yawDeg: Float,
    val pitchDeg: Float,
    val center: Offset,
    val scale: Float,
    /** Extra world offset of the model (physics body position). */
    val modelOffset: Vec3 = Vec3.ZERO,
    /** Extra yaw of the body itself (vehicle heading). */
    val bodyYawDeg: Float = 0f
) {
    private val yawRad: Double get() = Math.toRadians((yawDeg + bodyYawDeg).toDouble())
    private val pitchRad: Double get() = Math.toRadians(pitchDeg.toDouble())

    fun rotate(p: Vec3): Vec3 {
        val cy = cos(yawRad); val sy = sin(yawRad)
        val x1 = p.x * cy + p.z * sy
        val z1 = -p.x * sy + p.z * cy
        val cp = cos(pitchRad); val sp = sin(pitchRad)
        val y2 = p.y * cp - z1 * sp
        val z2 = p.y * sp + z1 * cp
        return Vec3(x1.toFloat(), y2.toFloat(), z2.toFloat())
    }

    /** Returns screen offset to depth (larger depth = closer to viewer = drawn later). */
    fun project(p: Vec3): Pair<Offset, Float> {
        val r = rotate(p)
        return Offset(center.x + r.x * scale, center.y - r.y * scale) to r.z
    }

    fun projectWorld(p: Vec3): Pair<Offset, Float> = project(p + modelOffset)
}

fun DrawScope.drawPosedModel(
    pose: PoseSnapshot,
    view: ModelView3D,
    wireframe: Boolean = false,
    wireColor: Color = Color(0xFF7DD3FC)
) {
    val light = Vec3(-0.35f, 0.85f, 0.45f).normalized()
    if (wireframe) {
        val path = Path()
        for (prim in pose.primitives) {
            val pts = prim.positions
            val projected = Array(pts.size / 3) { i ->
                view.projectWorld(Vec3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2])).first
            }
            val idx = prim.indices
            var t = 0
            while (t + 2 < idx.size) {
                val a = projected.getOrNull(idx[t]); val b = projected.getOrNull(idx[t + 1]); val c = projected.getOrNull(idx[t + 2])
                if (a != null && b != null && c != null) {
                    path.moveTo(a.x, a.y); path.lineTo(b.x, b.y); path.lineTo(c.x, c.y); path.close()
                }
                t += 3
            }
        }
        drawPath(path, wireColor.copy(alpha = 0.85f), style = Stroke(width = 1.1f))
        return
    }

    // Bucket triangles by quantized shaded color so we issue one drawPath per bucket.
    val buckets = HashMap<Int, Path>()
    val bucketDepth = HashMap<Int, Float>()
    val tmpColor = FloatArray(3)
    for (prim in pose.primitives) {
        val pts = prim.positions
        val cols = prim.colors
        val vCount = pts.size / 3
        if (vCount == 0) continue
        val projected = Array(vCount) { i ->
            view.projectWorld(Vec3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]))
        }
        val idx = prim.indices
        var t = 0
        while (t + 2 < idx.size) {
            val ia = idx[t]; val ib = idx[t + 1]; val ic = idx[t + 2]
            t += 3
            if (ia !in 0 until vCount || ib !in 0 until vCount || ic !in 0 until vCount) continue
            val pa = projected[ia]; val pb = projected[ib]; val pc = projected[ic]
            val depth = (pa.second + pb.second + pc.second) / 3f
            // face normal in view space for lambert shading
            val a3 = Vec3(pts[ia * 3], pts[ia * 3 + 1], pts[ia * 3 + 2])
            val b3 = Vec3(pts[ib * 3], pts[ib * 3 + 1], pts[ib * 3 + 2])
            val c3 = Vec3(pts[ic * 3], pts[ic * 3 + 1], pts[ic * 3 + 2])
            val nWorld = (b3 - a3).cross(c3 - a3)
            val nView = if (nWorld.length() > 1e-9f) view.rotate(nWorld.normalized()) else Vec3.UNIT_Z
            val shade = 0.38f + 0.62f * abs(nView.dot(light))
            // average vertex color
            var r = 0f; var g = 0f; var b = 0f
            for (vi in intArrayOf(ia, ib, ic)) {
                if (vi * 3 + 2 < cols.size) {
                    r += cols[vi * 3]; g += cols[vi * 3 + 1]; b += cols[vi * 3 + 2]
                }
            }
            tmpColor[0] = (r / 3f * shade).coerceIn(0f, 1f)
            tmpColor[1] = (g / 3f * shade).coerceIn(0f, 1f)
            tmpColor[2] = (b / 3f * shade).coerceIn(0f, 1f)
            val key = ((tmpColor[0] * 15f).roundToInt() shl 8) or
                ((tmpColor[1] * 15f).roundToInt() shl 4) or
                (tmpColor[2] * 15f).roundToInt()
            val path = buckets.getOrPut(key) { Path() }
            path.moveTo(pa.first.x, pa.first.y)
            path.lineTo(pb.first.x, pb.first.y)
            path.lineTo(pc.first.x, pc.first.y)
            path.close()
            val prev = bucketDepth[key]
            if (prev == null || depth > prev) bucketDepth[key] = depth
        }
    }
    // draw far buckets first, near buckets last
    val ordered = buckets.entries.sortedBy { bucketDepth[it.key] ?: 0f }
    for ((key, path) in ordered) {
        val r = ((key shr 8) and 0xF) / 15f
        val g = ((key shr 4) and 0xF) / 15f
        val b = (key and 0xF) / 15f
        drawPath(path, Color(r, g, b, 1f))
    }
}

/** Skeleton overlay: bone segments between skin joints, joint dots, optional labels. */
fun DrawScope.drawSkeletonOverlay(
    model: GltfModel,
    pose: PoseSnapshot,
    view: ModelView3D,
    selectedNode: Int? = null,
    showLabels: Boolean = false,
    textMeasurer: androidx.compose.ui.text.TextMeasurer? = null,
    lineColor: Color = Color(0xFF22D3EE),
    selectedColor: Color = Color(0xFFF59E0B)
) {
    val jointSet = model.jointNodes.toSet()
    if (jointSet.isEmpty()) return
    val projected = HashMap<Int, Pair<Offset, Float>>()
    for (j in jointSet) {
        val p = pose.jointWorldPositions.getOrNull(j) ?: continue
        projected[j] = view.projectWorld(p)
    }
    for (j in jointSet) {
        val parent = model.parentOf.getOrElse(j) { -1 }
        if (parent in jointSet) {
            val a = projected[j] ?: continue
            val b = projected[parent] ?: continue
            val isSel = selectedNode == j || selectedNode == parent
            drawLine(
                color = (if (isSel) selectedColor else lineColor).copy(alpha = 0.9f),
                start = b.first, end = a.first,
                strokeWidth = if (isSel) 3f else 1.8f
            )
        }
    }
    for ((j, proj) in projected) {
        val isSel = selectedNode == j
        val r = if (isSel) 5.5f else 3f
        drawCircle((if (isSel) selectedColor else lineColor).copy(alpha = 0.95f), radius = r, center = proj.first)
        if (isSel) drawCircle(Color.White.copy(alpha = 0.9f), radius = r + 2.2f, center = proj.first, style = Stroke(1.2f))
    }
    if (showLabels && textMeasurer != null) {
        val labelStyle = androidx.compose.ui.text.TextStyle(
            color = Color(0xFFA5F3FC),
            fontSize = 10.sp,
            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace
        )
        for ((j, proj) in projected) {
            val label = model.nodeName(j)
            val layout = textMeasurer.measure(androidx.compose.ui.text.AnnotatedString(label), labelStyle)
            drawText(
                layout,
                topLeft = Offset(proj.first.x + 6f, proj.first.y - layout.size.height - 4f)
            )
        }
    }
    // selected node halo ring even if not a skin joint
    if (selectedNode != null && selectedNode !in jointSet) {
        val p = pose.jointWorldPositions.getOrNull(selectedNode)
        if (p != null) {
            val proj = view.projectWorld(p)
            drawCircle(selectedColor.copy(alpha = 0.95f), radius = 6f, center = proj.first)
            drawCircle(Color.White.copy(alpha = 0.9f), radius = 8.5f, center = proj.first, style = Stroke(1.2f))
        }
    }
}

/** Ground grid (world XZ plane at y=0 in physics space) for the test bench. */
fun DrawScope.drawGroundGrid(
    view: ModelView3D,
    extent: Float = 3.2f,
    step: Float = 0.8f,
    axisColor: Color = Color(0xFF22D3EE),
    gridColor: Color = Color(0xFF334155)
) {
    var v = -extent
    while (v <= extent + 1e-4f) {
        val isAxis = abs(v) < 1e-4f
        val a1 = view.project(Vec3(v, 0f, -extent)); val b1 = view.project(Vec3(v, 0f, extent))
        drawLine((if (isAxis) axisColor else gridColor).copy(alpha = if (isAxis) 0.8f else 0.55f), a1.first, b1.first, strokeWidth = if (isAxis) 1.6f else 1f)
        val a2 = view.project(Vec3(-extent, 0f, v)); val b2 = view.project(Vec3(extent, 0f, v))
        drawLine((if (isAxis) axisColor else gridColor).copy(alpha = if (isAxis) 0.8f else 0.55f), a2.first, b2.first, strokeWidth = if (isAxis) 1.6f else 1f)
        v += step
    }
}

/** Scale that fits a bounds size into a canvas with margins (keeping model proportions). */
fun fitScaleForBounds(boundsSize: Vec3, canvasWidth: Float, canvasHeight: Float, marginFraction: Float = 0.82f): Float {
    val maxDim = maxOf(boundsSize.x, boundsSize.y, boundsSize.z)
    if (maxDim <= 1e-5f) return 1f
    val fitPx = minOf(canvasWidth, canvasHeight) * marginFraction
    return (fitPx / maxDim).coerceAtLeast(1f) * sqrt(1f)
}
