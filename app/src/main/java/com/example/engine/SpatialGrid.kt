package com.example.engine

import com.example.core.EntityState
import kotlin.math.floor
import kotlin.math.max

data class SpatialGridStats(
    val occupiedCells: Int,
    val totalIndexed: Int,
    val maxBucketSize: Int,
    val cellSize: Float
)

class SpatialGrid(val cellSize: Float = 96f) {
    private val buckets = HashMap<Long, MutableList<EntityState>>()
    private var totalIndexed = 0

    private fun pack(cx: Int, cy: Int): Long = (cx.toLong() shl 32) xor (cy.toLong() and 0xFFFFFFFFL)

    fun rebuild(entities: Collection<EntityState>) {
        buckets.clear()
        totalIndexed = 0
        for (e in entities) {
            val cx = floor(e.x / cellSize).toInt()
            val cy = floor(e.y / cellSize).toInt()
            val key = pack(cx, cy)
            val list = buckets.getOrPut(key) { mutableListOf() }
            list.add(e)
            totalIndexed++
        }
    }

    fun queryRadius(x: Float, y: Float, radius: Float): List<EntityState> {
        val minCx = floor((x - radius) / cellSize).toInt()
        val maxCx = floor((x + radius) / cellSize).toInt()
        val minCy = floor((y - radius) / cellSize).toInt()
        val maxCy = floor((y + radius) / cellSize).toInt()
        val rSq = radius * radius
        val out = mutableListOf<EntityState>()
        for (cy in minCy..maxCy) {
            for (cx in minCx..maxCx) {
                val bucket = buckets[pack(cx, cy)] ?: continue
                for (e in bucket) {
                    val dx = e.x - x
                    val dy = e.y - y
                    if (dx * dx + dy * dy <= rSq) {
                        out.add(e)
                    }
                }
            }
        }
        return out
    }

    fun getStats(): SpatialGridStats {
        var maxBucket = 0
        for (b in buckets.values) {
            maxBucket = max(maxBucket, b.size)
        }
        return SpatialGridStats(
            occupiedCells = buckets.size,
            totalIndexed = totalIndexed,
            maxBucketSize = maxBucket,
            cellSize = cellSize
        )
    }
}
