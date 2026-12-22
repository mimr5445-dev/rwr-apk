package com.example.engine

import com.example.engine.gltf.Vec3
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.sin

/**
 * Small rigid-body + ballistic physics used by the Asset Lab test bench
 * and by vehicle sound/pitch coupling. Units are metres & seconds; model
 * space is normalized so 1 unit ≈ 1 m for characters (scaled per asset).
 * Semi-implicit Euler at fixed substeps (stable for stiff ground contact).
 */
class RigidBodyState(
    var massKg: Float = 80f,
    var gravityScale: Float = 1f,
    var restitution: Float = 0.35f,
    var groundFriction: Float = 0.6f,
    var linearDamping: Float = 0.05f,
    var angularDamping: Float = 0.4f,
    /** Half-height of the bounding box (distance from origin to lowest point). */
    var halfHeight: Float = 0.9f
) {
    var pos: Vec3 = Vec3.ZERO
    var vel: Vec3 = Vec3.ZERO
    var yawDeg: Float = 0f
    var pitchDeg: Float = 0f
    var rollDeg: Float = 0f
    var yawVel: Float = 0f       // deg/s
    var pitchVel: Float = 0f
    var rollVel: Float = 0f
    var grounded: Boolean = false
    var groundNormalY: Float = 1f
    /** Last impact speed (m/s, vertical) recorded on landing — drives impact sound. */
    var lastImpactSpeed: Float = 0f
    var impactCount: Int = 0

    fun reset(posIn: Vec3) {
        pos = posIn
        vel = Vec3.ZERO
        yawVel = 0f; pitchVel = 0f; rollVel = 0f
        pitchDeg = 0f; rollDeg = 0f
        grounded = false
        lastImpactSpeed = 0f
    }

    fun kineticEnergy(): Float {
        val v2 = vel.dot(vel)
        return 0.5f * massKg * v2
    }

    fun speedHorizontal(): Float = kotlin.math.sqrt(vel.x * vel.x + vel.z * vel.z)

    /**
     * Advance the body. [groundHeight] gives terrain height at (x,z) so ramps/bumps work.
     * [throttle] -1..1 along current yaw (vehicle drive), [steering] -1..1 yaw torque.
     * Returns true if a landing impact happened this step (speed stored in [lastImpactSpeed]).
     */
    fun step(
        dtIn: Float,
        groundHeight: (Float, Float) -> Float,
        throttle: Float = 0f,
        steering: Float = 0f,
        engineAccel: Float = 14f,
        turnAccel: Float = 160f
    ): Boolean {
        if (dtIn <= 0f) return false
        val steps = 4
        val dt = dtIn / steps
        var impacted = false
        val yawRad = Math.toRadians(yawDeg.toDouble()).toFloat()
        val fwd = Vec3(sin(yawRad), 0f, kotlin.math.cos(yawRad)).normalized()
        for (s in steps.indices) {
            vel += fwd * (engineAccel * throttle * dt)
            yawVel += turnAccel * steering * dt * (if (vel.length() > 0.01f || abs(throttle) > 0.01f) 1f else 0.35f)
            // gravity
            vel = Vec3(vel.x, vel.y - 9.81f * gravityScale * dt, vel.z)
            // damping (exp form is unconditionally stable)
            val damp = exp(-linearDamping * dt)
            vel *= damp
            yawVel *= exp(-angularDamping * dt)
            pitchVel *= exp(-angularDamping * dt)
            rollVel *= exp(-angularDamping * dt)
            pos += vel * dt
            yawDeg += yawVel * dt
            pitchDeg += pitchVel * dt
            rollDeg += rollVel * dt
            // soft-clamp tumble when grounded
            val gy = groundHeight(pos.x, pos.z)
            val floorY = gy + halfHeight
            if (pos.y <= floorY) {
                if (!grounded && vel.y < -0.8f) {
                    lastImpactSpeed = abs(vel.y)
                    impactCount++
                    impacted = true
                }
                pos = Vec3(pos.x, floorY, pos.z)
                grounded = true
                groundNormalY = 1f
                if (vel.y < 0f) {
                    vel = if (abs(vel.y) > 1.2f && restitution > 0f) {
                        Vec3(vel.x, -vel.y * restitution, vel.z)
                    } else Vec3(vel.x, 0f, vel.z)
                }
                // ground friction (Coulomb-ish, per-second rate)
                val fr = exp(-groundFriction * 6f * dt)
                vel = Vec3(vel.x * fr, vel.y, vel.z * fr)
                // level the body out on the ground (suspension settle)
                pitchDeg += (0f - pitchDeg) * minOf(1f, dt * 6f)
                rollDeg += (0f - rollDeg) * minOf(1f, dt * 6f)
                if (abs(throttle) < 0.01f && speedHorizontal() < 0.05f) vel = Vec3(0f, vel.y, 0f)
            } else {
                grounded = false
            }
        }
        return impacted
    }
}

/** Terrain helpers for the test bench ground. */
object Terrain {
    fun flat(x: Float, z: Float) = 0f
    fun ramp(x: Float, z: Float): Float = (x * 0.18f).coerceIn(-1.5f, 2.5f)
    fun bumps(x: Float, z: Float): Float = sin(x * 1.7f) * 0.18f + sin(z * 2.3f) * 0.12f
}

/** Ballistic projectile: gravity + quadratic-ish drag, ground impact callback data. */
class BallisticProjectile(
    var pos: Vec3,
    var vel: Vec3,
    val gravityScale: Float = 1f,
    val dragPerSec: Float = 0.06f,
    val damage: Float = 100f,
    val label: String = "صاروخ"
) {
    var alive: Boolean = true
    var ageSec: Float = 0f
    var impactPos: Vec3? = null
    var impactSpeed: Float = 0f
    val trail = mutableListOf<Vec3>()

    fun step(dt: Float, groundHeight: (Float, Float) -> Float): Boolean {
        if (!alive) return false
        ageSec += dt
        vel = Vec3(vel.x, vel.y - 9.81f * gravityScale * dt, vel.z)
        vel *= exp(-dragPerSec * dt)
        pos += vel * dt
        trail.add(pos)
        if (trail.size > 240) trail.removeAt(0)
        val gy = groundHeight(pos.x, pos.z)
        if (pos.y <= gy) {
            pos = Vec3(pos.x, gy, pos.z)
            impactPos = pos
            impactSpeed = vel.length()
            alive = false
            return true
        }
        if (ageSec > 20f) {
            alive = false
            impactPos = pos
            impactSpeed = vel.length()
            return true
        }
        return false
    }
}
