package com.example.engine

import com.example.core.EntityState
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

data class PipelineStepInfo(
    val number: Int,
    val title: String,
    val detail: String,
    val tag: String
)

data class TechEquationEntry(
    val id: String,
    val title: String,
    val formula: String,
    val description: String,
    val category: String
)

data class EvidenceMatrixRow(
    val module: String,
    val pattern: String,
    val status: String,
    val metric: String
)

val TECH_PIPELINE_STEPS_14 = listOf(
    PipelineStepInfo(1, "حاجز التزامن Lockstep", "التحقق من استلام أوامر الفرق قبل تقديم النبضة T.", "NET"),
    PipelineStepInfo(2, "تصريف الأوامر T+Q", "تنفيذ الأوامر المجدولة على الترتيب الحتمي عند حلول executeTick.", "BUS"),
    PipelineStepInfo(3, "تحديث المؤقتات والسيناريو", "تفعيل خطوات at/after ومراقبة أحداث arrived و built.", "YAML"),
    PipelineStepInfo(4, "إعادة بناء الشبكة المكانية", "توزيع جميع الوحدات داخل خلايا SpatialGrid بحجم 96px.", "GRID"),
    PipelineStepInfo(5, "فحص المشغّلات الذاتية AST", "تقييم تعابير LogicBoolean لتوجيه القرارات التكتيكية.", "AST"),
    PipelineStepInfo(6, "حفظ اللقطة السابقة (Double Buffer)", "نسخ prevX/prevY/prevAngle للاستيفاء السلس بين الإطارات.", "ANIM"),
    PipelineStepInfo(7, "المسح والتحديث الحركي", "دمج السرعة والتسارع والميلان والارتفاع لكل وحدة.", "KIN"),
    PipelineStepInfo(8, "توجيه الدوران والزوايا", "تدوير الوحدة بأقصر فرق زاوي مع turnRate.", "ROT"),
    PipelineStepInfo(9, "البناء والتشييد", "زيادة buildProgress وإطلاق حدث built عند الاكتمال.", "BUILD"),
    PipelineStepInfo(10, "تنفيذ الهجمات المعلقة", "إطلاق الطلعات الجوية والانقضاض والرشقات عند الوصول للمدى.", "ATK"),
    PipelineStepInfo(11, "محاكاة المقذوفات", "تحديث الأقواس الباليستية ومسارات الصواريخ والاعتراض.", "PROJ"),
    PipelineStepInfo(12, "وميض الفوهة والانفجارات", "تحديث حلقات الصدمة والشظايا والحفر التكتيكية.", "FX"),
    PipelineStepInfo(13, "الأسهم والمناطق والنبضات", "تحريك طبقة الرسوم التكتيكية واللافتات التوضيحية.", "OVL"),
    PipelineStepInfo(14, "حساب البصمة FNV-1a", "توليد checksum 32-بت للتحقق من الحتمية المطلقة.", "HASH")
)

val TECH_EQUATIONS_CATALOG = listOf(
    TechEquationEntry("double_buf", "الاستيفاء المزدوج (Double Buffer)", "renderPos = prevPos + (currPos - prevPos) * alpha", "يزيل التقطع بين منطق 60 TPS ومعدل الشاشة 60/120 Hz.", "الرسوم"),
    TechEquationEntry("lockstep", "جدولة الأوامر الحتمية", "executeTick = currentTick + Q", "يضمن تنفيذ الأوامر بنفس الترتيب عبر جميع المحاكيات.", "التزامن"),
    TechEquationEntry("octile", "دالة المسافة الثمانية A*", "h = (dx + dy) + (√2 - 2) * min(dx, dy)", "دقة عالية للحركة في 8 اتجاهات مع تفادي العوائق.", "الملاحة"),
    TechEquationEntry("fnv1a", "بصمة التحقق FNV-1a 32-bit", "hash = (hash ⊕ byte) * 16777619", "كشف فوري لأي انحراف في حالة الوحدات والمواقع.", "التحقق"),
    TechEquationEntry("team_shader", "مظلّل لون الفصيل HSL", "C_out = HSL(hue_team, sat_src * k, lum_src)", "إعادة تلوين أجزاء الوحدة دون فقدان التظليل المعدني.", "الرسوم"),
    TechEquationEntry("spatial_hash", "الشبكة المكانية O(1)", "bucket = pack(floor(x / s), floor(y / s))", "تسريع استعلامات المدى والتصادم عبر آلاف الوحدات.", "الأداء"),
    TechEquationEntry("ease_out_cubic", "تلاشي الحركة التكعيبي", "f(t) = 1 - (1 - t)^3", "انتقالات كاميرا سينمائية وموجات انفجار طبيعية.", "الكاميرا")
)

val ARCHITECTURAL_EVIDENCE_MATRIX = listOf(
    EvidenceMatrixRow("StudioEngine", "60 TPS Fixed Timestep + Double Buffer", "نشط", "DT=16.67ms"),
    EvidenceMatrixRow("CommandBus", "T+Q Deterministic Queue & Lockstep", "نشط", "FNV-1a 32b"),
    EvidenceMatrixRow("Pathfinding", "Bidirectional A* + LOS Smoothing", "نشط", "8-way Octile"),
    EvidenceMatrixRow("SpatialGrid", "Hash Bucket Broadphase", "نشط", "96px cell"),
    EvidenceMatrixRow("LogicBooleanAst", "Recursive Descent Tokenizer/AST", "نشط", "Trace Tree"),
    EvidenceMatrixRow("ScenarioParser", "YAML DSL v0.2 Parser & Validator", "نشط", "at/after"),
    EvidenceMatrixRow("TacticalMapCanvas", "Compose Hardware Canvas + Gestures", "نشط", "60/120 Hz")
)

fun applyEasing(t: Float, easing: String): Float {
    val x = t.coerceIn(0f, 1f)
    return when (easing) {
        "linear" -> x
        "easeInQuad" -> x * x
        "easeOutQuad" -> 1f - (1f - x) * (1f - x)
        "easeOutCubic" -> 1f - (1f - x).pow(3)
        "easeInOutCubic" -> if (x < 0.5f) 4f * x * x * x else 1f - (-2f * x + 2f).pow(3) / 2f
        "easeOutElastic" -> {
            if (x == 0f || x == 1f) x
            else (2f.pow(-10f * x) * sin((x * 10f - 0.75f) * (2f * PI.toFloat() / 3f)) + 1f).coerceIn(0f, 1.3f)
        }
        else -> x
    }
}

fun computeEngineChecksum(tick: Int, entities: Collection<EntityState>): Long {
    var hash = 0x811C9DC5L
    fun mixInt(v: Int) {
        hash = (hash xor (v.toLong() and 0xFFFFFFFFL)) and 0xFFFFFFFFL
        hash = (hash * 0x01000193L) and 0xFFFFFFFFL
    }
    mixInt(tick)
    mixInt(entities.size)
    val sorted = entities.sortedBy { it.id }
    for (e in sorted) {
        for (ch in e.id) mixInt(ch.code)
        mixInt((e.x * 10f).roundToInt())
        mixInt((e.y * 10f).roundToInt())
        mixInt((e.angle * 100f).roundToInt())
        mixInt((e.hp * 10f).roundToInt())
        mixInt((e.buildProgress * 100f).roundToInt())
    }
    return hash
}

fun formatChecksumHex(checksum: Long): String =
    "0x" + (checksum and 0xFFFFFFFFL).toString(16).uppercase().padStart(8, '0')

data class HslColor(val h: Float, val s: Float, val l: Float)
data class RgbColor(val r: Int, val g: Int, val b: Int)

fun rgbToHsl(r: Int, g: Int, b: Int): HslColor {
    val rf = r / 255f
    val gf = g / 255f
    val bf = b / 255f
    val maxC = max(rf, max(gf, bf))
    val minC = min(rf, min(gf, bf))
    val l = (maxC + minC) / 2f
    if (maxC == minC) return HslColor(0f, 0f, l)
    val d = maxC - minC
    val s = if (l > 0.5f) d / (2f - maxC - minC) else d / (maxC + minC)
    val h = when (maxC) {
        rf -> ((gf - bf) / d + (if (gf < bf) 6f else 0f)) / 6f
        gf -> ((bf - rf) / d + 2f) / 6f
        else -> ((rf - gf) / d + 4f) / 6f
    }
    return HslColor(h * 360f, s, l)
}

fun hslToRgb(h: Float, s: Float, l: Float): RgbColor {
    val hn = ((h % 360f) + 360f) % 360f / 360f
    if (s == 0f) {
        val v = (l * 255f).roundToInt().coerceIn(0, 255)
        return RgbColor(v, v, v)
    }
    fun hue2rgb(p: Float, q: Float, tRaw: Float): Float {
        var t = tRaw
        if (t < 0f) t += 1f
        if (t > 1f) t -= 1f
        return when {
            t < 1f / 6f -> p + (q - p) * 6f * t
            t < 1f / 2f -> q
            t < 2f / 3f -> p + (q - p) * (2f / 3f - t) * 6f
            else -> p
        }
    }
    val q = if (l < 0.5f) l * (1f + s) else l + s - l * s
    val p = 2f * l - q
    return RgbColor(
        (hue2rgb(p, q, hn + 1f / 3f) * 255f).roundToInt().coerceIn(0, 255),
        (hue2rgb(p, q, hn) * 255f).roundToInt().coerceIn(0, 255),
        (hue2rgb(p, q, hn - 1f / 3f) * 255f).roundToInt().coerceIn(0, 255)
    )
}

fun applyTeamColorToRgba(src: RgbColor, team: RgbColor, blendMask: Float = 0.85f): RgbColor {
    val srcHsl = rgbToHsl(src.r, src.g, src.b)
    val teamHsl = rgbToHsl(team.r, team.g, team.b)
    val tinted = hslToRgb(
        h = teamHsl.h,
        s = (srcHsl.s * 0.4f + teamHsl.s * 0.6f).coerceIn(0f, 1f),
        l = (srcHsl.l * 0.82f + teamHsl.l * 0.18f).coerceIn(0f, 1f)
    )
    return RgbColor(
        (src.r * (1f - blendMask) + tinted.r * blendMask).roundToInt().coerceIn(0, 255),
        (src.g * (1f - blendMask) + tinted.g * blendMask).roundToInt().coerceIn(0, 255),
        (src.b * (1f - blendMask) + tinted.b * blendMask).roundToInt().coerceIn(0, 255)
    )
}

fun normalizeAngleRad(rad: Float): Float {
    var a = rad
    val twoPi = (PI * 2.0).toFloat()
    while (a > PI) a -= twoPi
    while (a < -PI) a += twoPi
    return a
}

fun angleDiffRad(target: Float, current: Float): Float = normalizeAngleRad(target - current)

fun lerpAngleRad(from: Float, to: Float, alpha: Float): Float =
    from + angleDiffRad(to, from) * alpha

fun smoothStep(edge0: Float, edge1: Float, x: Float): Float {
    val t = ((x - edge0) / (edge1 - edge0).coerceAtLeast(1e-5f)).coerceIn(0f, 1f)
    return t * t * (3f - 2f * t)
}

fun clampAbs(v: Float, maxAbs: Float): Float = if (abs(v) > maxAbs) kotlin.math.sign(v) * maxAbs else v
fun mixFloat(a: Float, b: Float, t: Float): Float = a + (b - a) * t
fun degToRad(deg: Float): Float = deg * (PI.toFloat() / 180f)
fun cosDeg(deg: Float): Float = cos(degToRad(deg))
