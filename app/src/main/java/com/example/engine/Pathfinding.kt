package com.example.engine

import com.example.core.Domain
import com.example.core.MapPack
import com.example.core.Point
import java.util.PriorityQueue
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

const val LAB_GRID_COLS = 28
const val LAB_GRID_ROWS = 18

data class GridCell(val x: Int, val y: Int)

data class GridPathSearchResult(
    val algorithm: String, // "unidirectional" | "bidirectional"
    val found: Boolean,
    val path: List<GridCell>,
    val exploredForward: List<GridCell>,
    val exploredBackward: List<GridCell>,
    val expandedNodes: Int,
    val pathCost: Float,
    val meetingCell: GridCell? = null,
    val durationMs: Float = 0f
)

data class LabGridPreset(
    val id: String,
    val name: String,
    val start: GridCell,
    val goal: GridCell,
    val walls: Set<Int>
)

object Pathfinding {

    private val componentCache = HashMap<String, IntArray>()

    private fun navIndex(map: MapPack, gx: Int, gy: Int): Int = gy * map.cols + gx

    fun isCellWalkable(map: MapPack, gx: Int, gy: Int, domain: Domain): Boolean {
        if (gx < 0 || gy < 0 || gx >= map.cols || gy >= map.rows) return false
        if (domain == Domain.AIR) return true
        val cell = map.navGrid[navIndex(map, gx, gy)]
        return when (domain) {
            Domain.LAND -> cell == 0 || cell == 3
            Domain.SEA -> cell == 1 || cell == 3
            Domain.AIR -> true
        }
    }

    fun isWalkable(map: MapPack, pt: Point, domain: Domain): Boolean {
        val gx = floor(pt.x / map.cellSize).toInt()
        val gy = floor(pt.y / map.cellSize).toInt()
        return isCellWalkable(map, gx, gy, domain)
    }

    private fun cellToWorld(map: MapPack, gx: Int, gy: Int): Point =
        Point((gx + 0.5f) * map.cellSize, (gy + 0.5f) * map.cellSize)

    private fun getConnectedComponents(map: MapPack, domain: Domain): IntArray {
        val key = "${map.id}:${domain.name}"
        componentCache[key]?.let { return it }
        val total = map.cols * map.rows
        val comp = IntArray(total) { -1 }
        var nextComp = 0
        val queue = IntArray(total)
        val dx = intArrayOf(1, -1, 0, 0)
        val dy = intArrayOf(0, 0, 1, -1)

        for (y in 0 until map.rows) {
            for (x in 0 until map.cols) {
                val idx = y * map.cols + x
                if (comp[idx] != -1 || !isCellWalkable(map, x, y, domain)) continue
                var head = 0
                var tail = 0
                comp[idx] = nextComp
                queue[tail++] = idx
                while (head < tail) {
                    val cur = queue[head++]
                    val cx = cur % map.cols
                    val cy = cur / map.cols
                    for (d in 0..3) {
                        val nx = cx + dx[d]
                        val ny = cy + dy[d]
                        if (nx !in 0 until map.cols || ny !in 0 until map.rows) continue
                        val nIdx = ny * map.cols + nx
                        if (comp[nIdx] == -1 && isCellWalkable(map, nx, ny, domain)) {
                            comp[nIdx] = nextComp
                            queue[tail++] = nIdx
                        }
                    }
                }
                nextComp++
            }
        }
        componentCache[key] = comp
        return comp
    }

    fun findNearestWalkable(map: MapPack, pt: Point, domain: Domain, maxRadiusCells: Int = 18): Point? {
        if (domain == Domain.AIR) {
            return Point(pt.x.coerceIn(0f, map.width), pt.y.coerceIn(0f, map.height))
        }
        val sx = floor(pt.x / map.cellSize).toInt().coerceIn(0, map.cols - 1)
        val sy = floor(pt.y / map.cellSize).toInt().coerceIn(0, map.rows - 1)
        if (isCellWalkable(map, sx, sy, domain)) return cellToWorld(map, sx, sy)

        var best: Point? = null
        var bestDist = Float.MAX_VALUE
        for (r in 1..maxRadiusCells) {
            for (dy in -r..r) {
                for (dx in -r..r) {
                    if (abs(dx) != r && abs(dy) != r) continue
                    val nx = sx + dx
                    val ny = sy + dy
                    if (isCellWalkable(map, nx, ny, domain)) {
                        val d = hypot(dx.toFloat(), dy.toFloat())
                        if (d < bestDist) {
                            bestDist = d
                            best = cellToWorld(map, nx, ny)
                        }
                    }
                }
            }
            if (best != null) return best
        }
        return null
    }

    fun hasLineOfSight(map: MapPack, a: Point, b: Point, domain: Domain): Boolean {
        if (domain == Domain.AIR) return true
        val dist = hypot(b.x - a.x, b.y - a.y)
        val steps = max(1, (dist / (map.cellSize * 0.45f)).toInt())
        for (i in 0..steps) {
            val t = i.toFloat() / steps
            val x = a.x + (b.x - a.x) * t
            val y = a.y + (b.y - a.y) * t
            if (!isWalkable(map, Point(x, y), domain)) return false
        }
        return true
    }

    private fun smoothPath(map: MapPack, raw: List<Point>, domain: Domain): List<Point> {
        if (raw.size <= 2) return raw
        val result = mutableListOf(raw.first())
        var idx = 0
        while (idx < raw.size - 1) {
            var next = raw.size - 1
            while (next > idx + 1) {
                if (hasLineOfSight(map, raw[idx], raw[next], domain)) break
                next--
            }
            result.add(raw[next])
            idx = next
        }
        return result
    }

    private fun octileHeuristic(x0: Int, y0: Int, x1: Int, y1: Int): Float {
        val dx = abs(x1 - x0).toFloat()
        val dy = abs(y1 - y0).toFloat()
        val sq2 = 1.4142135f
        return (dx + dy) + (sq2 - 2f) * min(dx, dy)
    }

    private fun seaCoastPenalty(map: MapPack, gx: Int, gy: Int): Float {
        var landNeighbors = 0
        for (dy in -1..1) {
            for (dx in -1..1) {
                if (dx == 0 && dy == 0) continue
                val nx = gx + dx
                val ny = gy + dy
                if (nx in 0 until map.cols && ny in 0 until map.rows) {
                    val cell = map.navGrid[ny * map.cols + nx]
                    if (cell == 0 || cell == 2) landNeighbors++
                }
            }
        }
        return landNeighbors * 0.25f
    }

    fun findPath(map: MapPack, startWorld: Point, goalWorld: Point, domain: Domain): List<Point> {
        if (domain == Domain.AIR) {
            return listOf(Point(goalWorld.x.coerceIn(0f, map.width), goalWorld.y.coerceIn(0f, map.height)))
        }
        val startSafe = findNearestWalkable(map, startWorld, domain) ?: return emptyList()
        val goalSafe = findNearestWalkable(map, goalWorld, domain) ?: return emptyList()
        val sx = floor(startSafe.x / map.cellSize).toInt().coerceIn(0, map.cols - 1)
        val sy = floor(startSafe.y / map.cellSize).toInt().coerceIn(0, map.rows - 1)
        val gx = floor(goalSafe.x / map.cellSize).toInt().coerceIn(0, map.cols - 1)
        val gy = floor(goalSafe.y / map.cellSize).toInt().coerceIn(0, map.rows - 1)

        if (sx == gx && sy == gy) return listOf(goalSafe)

        val comps = getConnectedComponents(map, domain)
        val sIdx = sy * map.cols + sx
        val gIdx = gy * map.cols + gx
        if (comps[sIdx] == -1 || comps[sIdx] != comps[gIdx]) return emptyList()

        if (hasLineOfSight(map, startSafe, goalSafe, domain)) {
            return listOf(goalSafe)
        }

        // Bidirectional A* on navGrid
        val total = map.cols * map.rows
        val gF = FloatArray(total) { Float.POSITIVE_INFINITY }
        val gB = FloatArray(total) { Float.POSITIVE_INFINITY }
        val pF = IntArray(total) { -1 }
        val pB = IntArray(total) { -1 }
        val cF = BooleanArray(total)
        val cB = BooleanArray(total)

        data class Node(val idx: Int, val f: Float)
        val openF = PriorityQueue<Node>(compareBy { it.f })
        val openB = PriorityQueue<Node>(compareBy { it.f })

        gF[sIdx] = 0f
        gB[gIdx] = 0f
        openF.add(Node(sIdx, octileHeuristic(sx, sy, gx, gy)))
        openB.add(Node(gIdx, octileHeuristic(gx, gy, sx, sy)))

        var bestCost = Float.POSITIVE_INFINITY
        var meetIdx = -1

        val dxs = intArrayOf(1, -1, 0, 0, 1, 1, -1, -1)
        val dys = intArrayOf(0, 0, 1, -1, 1, -1, 1, -1)
        val dcs = floatArrayOf(1f, 1f, 1f, 1f, 1.4142135f, 1.4142135f, 1.4142135f, 1.4142135f)

        var iterations = 0
        while (openF.isNotEmpty() && openB.isNotEmpty() && iterations++ < total * 2) {
            val minF = openF.peek()?.f ?: Float.POSITIVE_INFINITY
            val minB = openB.peek()?.f ?: Float.POSITIVE_INFINITY
            if (minF + minB >= bestCost * 2f && meetIdx != -1) break

            val expandFwd = minF <= minB
            if (expandFwd) {
                val cur = openF.poll() ?: break
                if (cF[cur.idx]) continue
                cF[cur.idx] = true
                if (cB[cur.idx]) {
                    val cost = gF[cur.idx] + gB[cur.idx]
                    if (cost < bestCost) {
                        bestCost = cost
                        meetIdx = cur.idx
                    }
                    break
                }
                val cx = cur.idx % map.cols
                val cy = cur.idx / map.cols
                for (d in 0..7) {
                    val nx = cx + dxs[d]
                    val ny = cy + dys[d]
                    if (!isCellWalkable(map, nx, ny, domain)) continue
                    if (d >= 4) {
                        if (!isCellWalkable(map, cx + dxs[d], cy, domain) ||
                            !isCellWalkable(map, cx, cy + dys[d], domain)
                        ) continue
                    }
                    val nIdx = ny * map.cols + nx
                    val penalty = if (domain == Domain.SEA) seaCoastPenalty(map, nx, ny) else 0f
                    val tentative = gF[cur.idx] + dcs[d] + penalty
                    if (tentative < gF[nIdx]) {
                        gF[nIdx] = tentative
                        pF[nIdx] = cur.idx
                        openF.add(Node(nIdx, tentative + octileHeuristic(nx, ny, gx, gy)))
                        if (gB[nIdx] < Float.POSITIVE_INFINITY) {
                            val totalC = tentative + gB[nIdx]
                            if (totalC < bestCost) {
                                bestCost = totalC
                                meetIdx = nIdx
                            }
                        }
                    }
                }
            } else {
                val cur = openB.poll() ?: break
                if (cB[cur.idx]) continue
                cB[cur.idx] = true
                if (cF[cur.idx]) {
                    val cost = gF[cur.idx] + gB[cur.idx]
                    if (cost < bestCost) {
                        bestCost = cost
                        meetIdx = cur.idx
                    }
                    break
                }
                val cx = cur.idx % map.cols
                val cy = cur.idx / map.cols
                for (d in 0..7) {
                    val nx = cx + dxs[d]
                    val ny = cy + dys[d]
                    if (!isCellWalkable(map, nx, ny, domain)) continue
                    if (d >= 4) {
                        if (!isCellWalkable(map, cx + dxs[d], cy, domain) ||
                            !isCellWalkable(map, cx, cy + dys[d], domain)
                        ) continue
                    }
                    val nIdx = ny * map.cols + nx
                    val penalty = if (domain == Domain.SEA) seaCoastPenalty(map, nx, ny) else 0f
                    val tentative = gB[cur.idx] + dcs[d] + penalty
                    if (tentative < gB[nIdx]) {
                        gB[nIdx] = tentative
                        pB[nIdx] = cur.idx
                        openB.add(Node(nIdx, tentative + octileHeuristic(nx, ny, sx, sy)))
                        if (gF[nIdx] < Float.POSITIVE_INFINITY) {
                            val totalC = gF[nIdx] + tentative
                            if (totalC < bestCost) {
                                bestCost = totalC
                                meetIdx = nIdx
                            }
                        }
                    }
                }
            }
        }

        if (meetIdx == -1) return emptyList()

        val rawPath = mutableListOf<Point>()
        var cur = meetIdx
        val fwd = mutableListOf<Int>()
        while (cur != -1) {
            fwd.add(cur)
            cur = pF[cur]
        }
        fwd.reverse()
        for (idx in fwd) rawPath.add(cellToWorld(map, idx % map.cols, idx / map.cols))
        cur = pB[meetIdx]
        while (cur != -1) {
            rawPath.add(cellToWorld(map, cur % map.cols, cur / map.cols))
            cur = pB[cur]
        }
        if (rawPath.isNotEmpty()) {
            rawPath[0] = startSafe
            rawPath[rawPath.lastIndex] = goalSafe
        }
        val smoothed = smoothPath(map, rawPath, domain)
        return if (smoothed.size > 1) smoothed.drop(1) else smoothed
    }

    // --- Interactive Bidirectional A* Lab ---

    fun labCellKey(x: Int, y: Int): Int = y * LAB_GRID_COLS + x

    fun buildLabGridPreset(id: String): LabGridPreset {
        val walls = mutableSetOf<Int>()
        when (id) {
            "corridor" -> {
                for (y in 0 until LAB_GRID_ROWS) {
                    if (y != 3 && y != 14) walls.add(labCellKey(9, y))
                    if (y != 9) walls.add(labCellKey(18, y))
                }
                return LabGridPreset("corridor", "ممر العبور المزدوج", GridCell(2, 9), GridCell(25, 9), walls)
            }
            "u_trap" -> {
                for (y in 3..14) walls.add(labCellKey(15, y))
                for (x in 8..15) {
                    walls.add(labCellKey(x, 3))
                    walls.add(labCellKey(x, 14))
                }
                return LabGridPreset("u_trap", "فخ الجدار U-Shape", GridCell(3, 9), GridCell(24, 9), walls)
            }
            "open_field" -> {
                walls.add(labCellKey(12, 7))
                walls.add(labCellKey(12, 8))
                walls.add(labCellKey(12, 9))
                walls.add(labCellKey(15, 10))
                walls.add(labCellKey(15, 11))
                return LabGridPreset("open_field", "ميدان مفتوح", GridCell(2, 9), GridCell(25, 9), walls)
            }
            else -> {
                for (y in 1..13) walls.add(labCellKey(7, y))
                for (y in 4..16) walls.add(labCellKey(13, y))
                for (y in 1..12) walls.add(labCellKey(20, y))
                return LabGridPreset("slalom", "تضاريس متعرجة", GridCell(2, 9), GridCell(25, 8), walls)
            }
        }
    }

    fun solveUnidirectionalGridAStar(
        start: GridCell,
        goal: GridCell,
        walls: Set<Int>
    ): GridPathSearchResult {
        val t0 = System.nanoTime()
        val total = LAB_GRID_COLS * LAB_GRID_ROWS
        val sIdx = labCellKey(start.x, start.y)
        val gIdx = labCellKey(goal.x, goal.y)
        val g = FloatArray(total) { Float.POSITIVE_INFINITY }
        val parent = IntArray(total) { -1 }
        val closed = BooleanArray(total)
        val explored = mutableListOf<GridCell>()

        data class Node(val idx: Int, val f: Float)
        val open = PriorityQueue<Node>(compareBy { it.f })
        g[sIdx] = 0f
        open.add(Node(sIdx, octileHeuristic(start.x, start.y, goal.x, goal.y)))

        val dxs = intArrayOf(1, -1, 0, 0, 1, 1, -1, -1)
        val dys = intArrayOf(0, 0, 1, -1, 1, -1, 1, -1)
        val dcs = floatArrayOf(1f, 1f, 1f, 1f, sqrt(2f), sqrt(2f), sqrt(2f), sqrt(2f))
        var found = false

        while (open.isNotEmpty()) {
            val cur = open.poll() ?: break
            if (closed[cur.idx]) continue
            closed[cur.idx] = true
            val cx = cur.idx % LAB_GRID_COLS
            val cy = cur.idx / LAB_GRID_COLS
            explored.add(GridCell(cx, cy))
            if (cur.idx == gIdx) {
                found = true
                break
            }
            for (d in 0..7) {
                val nx = cx + dxs[d]
                val ny = cy + dys[d]
                if (nx !in 0 until LAB_GRID_COLS || ny !in 0 until LAB_GRID_ROWS) continue
                val nIdx = labCellKey(nx, ny)
                if (walls.contains(nIdx)) continue
                if (d >= 4 && (walls.contains(labCellKey(cx + dxs[d], cy)) || walls.contains(labCellKey(cx, cy + dys[d])))) continue
                val ng = g[cur.idx] + dcs[d]
                if (ng < g[nIdx]) {
                    g[nIdx] = ng
                    parent[nIdx] = cur.idx
                    open.add(Node(nIdx, ng + octileHeuristic(nx, ny, goal.x, goal.y)))
                }
            }
        }
        val path = mutableListOf<GridCell>()
        if (found) {
            var cur = gIdx
            while (cur != -1) {
                path.add(GridCell(cur % LAB_GRID_COLS, cur / LAB_GRID_COLS))
                cur = parent[cur]
            }
            path.reverse()
        }
        val ms = (System.nanoTime() - t0) / 1_000_000f
        return GridPathSearchResult(
            algorithm = "unidirectional",
            found = found,
            path = path,
            exploredForward = explored,
            exploredBackward = emptyList(),
            expandedNodes = explored.size,
            pathCost = if (found) g[gIdx] else 0f,
            durationMs = ms
        )
    }

    fun solveBidirectionalGridAStar(
        start: GridCell,
        goal: GridCell,
        walls: Set<Int>
    ): GridPathSearchResult {
        val t0 = System.nanoTime()
        val total = LAB_GRID_COLS * LAB_GRID_ROWS
        val sIdx = labCellKey(start.x, start.y)
        val gIdx = labCellKey(goal.x, goal.y)
        val gF = FloatArray(total) { Float.POSITIVE_INFINITY }
        val gB = FloatArray(total) { Float.POSITIVE_INFINITY }
        val pF = IntArray(total) { -1 }
        val pB = IntArray(total) { -1 }
        val cF = BooleanArray(total)
        val cB = BooleanArray(total)
        val expF = mutableListOf<GridCell>()
        val expB = mutableListOf<GridCell>()

        data class Node(val idx: Int, val f: Float)
        val openF = PriorityQueue<Node>(compareBy { it.f })
        val openB = PriorityQueue<Node>(compareBy { it.f })
        gF[sIdx] = 0f
        gB[gIdx] = 0f
        openF.add(Node(sIdx, octileHeuristic(start.x, start.y, goal.x, goal.y)))
        openB.add(Node(gIdx, octileHeuristic(goal.x, goal.y, start.x, start.y)))

        val dxs = intArrayOf(1, -1, 0, 0, 1, 1, -1, -1)
        val dys = intArrayOf(0, 0, 1, -1, 1, -1, 1, -1)
        val dcs = floatArrayOf(1f, 1f, 1f, 1f, sqrt(2f), sqrt(2f), sqrt(2f), sqrt(2f))
        var bestCost = Float.POSITIVE_INFINITY
        var meetIdx = -1

        while (openF.isNotEmpty() && openB.isNotEmpty()) {
            val fMin = openF.peek()?.f ?: Float.POSITIVE_INFINITY
            val bMin = openB.peek()?.f ?: Float.POSITIVE_INFINITY
            if (meetIdx != -1 && min(fMin, bMin) >= bestCost) break

            if (fMin <= bMin) {
                val cur = openF.poll() ?: break
                if (cF[cur.idx]) continue
                cF[cur.idx] = true
                val cx = cur.idx % LAB_GRID_COLS
                val cy = cur.idx / LAB_GRID_COLS
                expF.add(GridCell(cx, cy))
                if (cB[cur.idx]) {
                    val sum = gF[cur.idx] + gB[cur.idx]
                    if (sum < bestCost) {
                        bestCost = sum
                        meetIdx = cur.idx
                    }
                    break
                }
                for (d in 0..7) {
                    val nx = cx + dxs[d]
                    val ny = cy + dys[d]
                    if (nx !in 0 until LAB_GRID_COLS || ny !in 0 until LAB_GRID_ROWS) continue
                    val nIdx = labCellKey(nx, ny)
                    if (walls.contains(nIdx)) continue
                    if (d >= 4 && (walls.contains(labCellKey(cx + dxs[d], cy)) || walls.contains(labCellKey(cx, cy + dys[d])))) continue
                    val ng = gF[cur.idx] + dcs[d]
                    if (ng < gF[nIdx]) {
                        gF[nIdx] = ng
                        pF[nIdx] = cur.idx
                        openF.add(Node(nIdx, ng + octileHeuristic(nx, ny, goal.x, goal.y)))
                        if (gB[nIdx] < Float.POSITIVE_INFINITY && ng + gB[nIdx] < bestCost) {
                            bestCost = ng + gB[nIdx]
                            meetIdx = nIdx
                        }
                    }
                }
            } else {
                val cur = openB.poll() ?: break
                if (cB[cur.idx]) continue
                cB[cur.idx] = true
                val cx = cur.idx % LAB_GRID_COLS
                val cy = cur.idx / LAB_GRID_COLS
                expB.add(GridCell(cx, cy))
                if (cF[cur.idx]) {
                    val sum = gF[cur.idx] + gB[cur.idx]
                    if (sum < bestCost) {
                        bestCost = sum
                        meetIdx = cur.idx
                    }
                    break
                }
                for (d in 0..7) {
                    val nx = cx + dxs[d]
                    val ny = cy + dys[d]
                    if (nx !in 0 until LAB_GRID_COLS || ny !in 0 until LAB_GRID_ROWS) continue
                    val nIdx = labCellKey(nx, ny)
                    if (walls.contains(nIdx)) continue
                    if (d >= 4 && (walls.contains(labCellKey(cx + dxs[d], cy)) || walls.contains(labCellKey(cx, cy + dys[d])))) continue
                    val ng = gB[cur.idx] + dcs[d]
                    if (ng < gB[nIdx]) {
                        gB[nIdx] = ng
                        pB[nIdx] = cur.idx
                        openB.add(Node(nIdx, ng + octileHeuristic(nx, ny, start.x, start.y)))
                        if (gF[nIdx] < Float.POSITIVE_INFINITY && gF[nIdx] + ng < bestCost) {
                            bestCost = gF[nIdx] + ng
                            meetIdx = nIdx
                        }
                    }
                }
            }
        }

        val path = mutableListOf<GridCell>()
        if (meetIdx != -1) {
            val fwd = mutableListOf<GridCell>()
            var cur = meetIdx
            while (cur != -1) {
                fwd.add(GridCell(cur % LAB_GRID_COLS, cur / LAB_GRID_COLS))
                cur = pF[cur]
            }
            fwd.reverse()
            path.addAll(fwd)
            cur = pB[meetIdx]
            while (cur != -1) {
                path.add(GridCell(cur % LAB_GRID_COLS, cur / LAB_GRID_COLS))
                cur = pB[cur]
            }
        }
        val ms = (System.nanoTime() - t0) / 1_000_000f
        return GridPathSearchResult(
            algorithm = "bidirectional",
            found = meetIdx != -1,
            path = path,
            exploredForward = expF,
            exploredBackward = expB,
            expandedNodes = expF.size + expB.size,
            pathCost = if (meetIdx != -1) bestCost else 0f,
            meetingCell = if (meetIdx != -1) GridCell(meetIdx % LAB_GRID_COLS, meetIdx / LAB_GRID_COLS) else null,
            durationMs = ms
        )
    }
}
