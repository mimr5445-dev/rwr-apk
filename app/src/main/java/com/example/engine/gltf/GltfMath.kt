package com.example.engine.gltf

import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** Small 3D math layer for glTF skeletal animation (column-major Mat4, like glTF). */

data class Vec3(val x: Float, val y: Float, val z: Float) {
    operator fun plus(o: Vec3) = Vec3(x + o.x, y + o.y, z + o.z)
    operator fun minus(o: Vec3) = Vec3(x - o.x, y - o.y, z - o.z)
    operator fun times(s: Float) = Vec3(x * s, y * s, z * s)
    operator fun unaryMinus() = Vec3(-x, -y, -z)
    fun dot(o: Vec3) = x * o.x + y * o.y + z * o.z
    fun cross(o: Vec3) = Vec3(y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x)
    fun length() = sqrt(dot(this))
    fun normalized(): Vec3 {
        val l = length()
        return if (l < 1e-8f) Vec3(0f, 0f, 0f) else this * (1f / l)
    }

    companion object {
        val ZERO = Vec3(0f, 0f, 0f)
        val ONE = Vec3(1f, 1f, 1f)
        val UNIT_X = Vec3(1f, 0f, 0f)
        val UNIT_Y = Vec3(0f, 1f, 0f)
        val UNIT_Z = Vec3(0f, 0f, 1f)
    }
}

fun lerpVec3(a: Vec3, b: Vec3, t: Float) = Vec3(
    a.x + (b.x - a.x) * t,
    a.y + (b.y - a.y) * t,
    a.z + (b.z - a.z) * t
)

data class Quat(val x: Float, val y: Float, val z: Float, val w: Float) {
    fun length() = sqrt(x * x + y * y + z * z + w * w)
    fun normalized(): Quat {
        val l = length()
        return if (l < 1e-8f) IDENTITY else Quat(x / l, y / l, z / l, w / l)
    }

    /** this * o (apply o first, then this), glTF column-major convention. */
    operator fun times(o: Quat) = Quat(
        w * o.x + x * o.w + y * o.z - z * o.y,
        w * o.y - x * o.z + y * o.w + z * o.x,
        w * o.z + x * o.y - y * o.x + z * o.w,
        w * o.w - x * o.x - y * o.y - z * o.z
    )

    fun dot(o: Quat) = x * o.x + y * o.y + z * o.z + w * o.w
    fun conjugate() = Quat(-x, -y, -z, w)

    companion object {
        val IDENTITY = Quat(0f, 0f, 0f, 1f)

        fun axisAngle(axis: Vec3, degrees: Float): Quat {
            val half = Math.toRadians(degrees.toDouble()) * 0.5
            val s = sin(half).toFloat()
            val a = axis.normalized()
            return Quat(a.x * s, a.y * s, a.z * s, cos(half).toFloat()).normalized()
        }

        fun fromEulerDegrees(rx: Float, ry: Float, rz: Float): Quat =
            (axisAngle(Vec3.UNIT_X, rx) * axisAngle(Vec3.UNIT_Y, ry) * axisAngle(Vec3.UNIT_Z, rz)).normalized()

        fun slerp(aIn: Quat, bIn: Quat, t: Float): Quat {
            var a = aIn.normalized()
            var b = bIn.normalized()
            var d = a.dot(b)
            if (d < 0f) {
                b = Quat(-b.x, -b.y, -b.z, -b.w)
                d = -d
            }
            if (d > 0.9995f) {
                return Quat(
                    a.x + (b.x - a.x) * t,
                    a.y + (b.y - a.y) * t,
                    a.z + (b.z - a.z) * t,
                    a.w + (b.w - a.w) * t
                ).normalized()
            }
            val theta = Math.acos(d.coerceIn(-1f, 1f).toDouble()).toFloat()
            val sinTheta = sin(theta.toDouble()).toFloat()
            if (absSmall(sinTheta)) return a
            val wa = sin(((1f - t) * theta).toDouble()).toFloat() / sinTheta
            val wb = sin((t * theta).toDouble()).toFloat() / sinTheta
            return Quat(
                a.x * wa + b.x * wb,
                a.y * wa + b.y * wb,
                a.z * wa + b.z * wb,
                a.w * wa + b.w * wb
            ).normalized()
        }

        private fun absSmall(v: Float) = v < 1e-6f
    }
}

/** Column-major 4x4 matrix, glTF layout: m[column*4+row]. */
class Mat4(val m: FloatArray) {
    init {
        require(m.size == 16)
    }

    companion object {
        fun identity() = Mat4(
            floatArrayOf(
                1f, 0f, 0f, 0f,
                0f, 1f, 0f, 0f,
                0f, 0f, 1f, 0f,
                0f, 0f, 0f, 1f
            )
        )

        fun fromTRS(t: Vec3, r: Quat, s: Vec3): Mat4 {
            val q = r.normalized()
            val x2 = q.x + q.x; val y2 = q.y + q.y; val z2 = q.z + q.z
            val xx = q.x * x2; val xy = q.x * y2; val xz = q.x * z2
            val yy = q.y * y2; val yz = q.y * z2; val zz = q.z * z2
            val wx = q.w * x2; val wy = q.w * y2; val wz = q.w * z2
            // rotation columns, scaled
            val c0 = Vec3((1f - (yy + zz)) * s.x, (xy + wz) * s.x, (xz - wy) * s.x)
            val c1 = Vec3((xy - wz) * s.y, (1f - (xx + zz)) * s.y, (yz + wx) * s.y)
            val c2 = Vec3((xz + wy) * s.z, (yz - wx) * s.z, (1f - (xx + yy)) * s.z)
            return Mat4(
                floatArrayOf(
                    c0.x, c0.y, c0.z, 0f,
                    c1.x, c1.y, c1.z, 0f,
                    c2.x, c2.y, c2.z, 0f,
                    t.x, t.y, t.z, 1f
                )
            )
        }

        fun fromGlTFArray(a: FloatArray): Mat4 {
            require(a.size == 16)
            return Mat4(a.copyOf())
        }
    }

    /** this * o_column — result applies o first, then this. */
    operator fun times(o: Mat4): Mat4 {
        val a = m; val b = o.m
        val out = FloatArray(16)
        for (col in 0..3) {
            for (row in 0..3) {
                var sum = 0f
                for (k in 0..3) sum += a[k * 4 + row] * b[col * 4 + k]
                out[col * 4 + row] = sum
            }
        }
        return Mat4(out)
    }

    fun transformPoint(p: Vec3): Vec3 {
        val x = m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12]
        val y = m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13]
        val z = m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14]
        val w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15]
        return if (absSmall(w) || kotlin.math.abs(w - 1f) < 1e-6f) Vec3(x, y, z)
        else Vec3(x / w, y / w, z / w)
    }

    fun transformDirection(p: Vec3): Vec3 {
        val x = m[0] * p.x + m[4] * p.y + m[8] * p.z
        val y = m[1] * p.x + m[5] * p.y + m[9] * p.z
        val z = m[2] * p.x + m[6] * p.y + m[10] * p.z
        return Vec3(x, y, z).normalized()
    }

    fun translation(): Vec3 = Vec3(m[12], m[13], m[14])

    private fun absSmall(v: Float) = v == 0f
}
