package com.example.ui.canvas

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import com.example.core.Faction
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

data class UnitRenderStyle(
    val bodyTint: Color? = null,
    val accentOverride: Color? = null,
    val exploded: Float = 0f,
    val recoil: Float = 0f,
    val animPhase: Float = 0f,
    val isShowcase: Boolean = false
)

fun DrawScope.drawMilitaryUnit(
    actorId: String,
    faction: Faction,
    sizePx: Float,
    style: UnitRenderStyle = UnitRenderStyle()
) {
    val half = sizePx * 0.5f
    val fc = style.accentOverride ?: faction.color
    val desert = style.bodyTint ?: Color(0xFFD6B98C)
    val desertDark = blendColor(desert, Color.Black, 0.30f)
    val slateHull = style.bodyTint ?: Color(0xFF475569)
    val steelDark = Color(0xFF1E293B)
    val outline = Color(0xFF0B1218)
    val exp = style.exploded * half * 0.38f
    val rec = style.recoil * half * 0.14f

    when (actorId) {
        "nimitz_carrier" -> {
            val hullPath = Path().apply {
                moveTo(half * 0.96f, 0f)
                lineTo(half * 0.72f, -half * 0.30f)
                lineTo(-half * 0.72f, -half * 0.33f)
                lineTo(-half * 0.95f, -half * 0.22f)
                lineTo(-half * 0.95f, half * 0.22f)
                lineTo(-half * 0.72f, half * 0.33f)
                lineTo(half * 0.72f, half * 0.30f)
                close()
            }
            // Hull water edge
            drawPath(hullPath, Color(0xFF0F172A))
            drawPath(hullPath, fc.copy(alpha = 0.6f), style = Stroke(width = sizePx * 0.028f))

            // Flight deck
            translate(0f, -exp * 0.4f) {
                val deckPath = Path().apply {
                    moveTo(half * 0.90f, -half * 0.06f)
                    lineTo(half * 0.64f, -half * 0.26f)
                    lineTo(-half * 0.86f, -half * 0.26f)
                    lineTo(-half * 0.88f, half * 0.12f)
                    lineTo(-half * 0.42f, half * 0.30f)
                    lineTo(half * 0.32f, half * 0.28f)
                    lineTo(half * 0.88f, half * 0.14f)
                    close()
                }
                drawPath(deckPath, blendColor(slateHull, Color(0xFF1F2937), 0.35f))
                drawPath(deckPath, Color(0xFF94A3B8).copy(alpha = 0.55f), style = Stroke(width = sizePx * 0.015f))

                // Angled runway markings
                drawLine(Color(0xFFFDE047), Offset(-half * 0.78f, half * 0.08f), Offset(half * 0.24f, -half * 0.16f), strokeWidth = sizePx * 0.022f)
                drawLine(Color.White.copy(alpha = 0.8f), Offset(-half * 0.76f, half * 0.02f), Offset(half * 0.22f, -half * 0.20f), strokeWidth = sizePx * 0.012f)
                // Bow catapult tracks
                drawLine(Color(0xFFFBBF24), Offset(half * 0.22f, -half * 0.06f), Offset(half * 0.82f, -half * 0.04f), strokeWidth = sizePx * 0.016f)
                drawLine(Color(0xFFFBBF24), Offset(half * 0.22f, half * 0.08f), Offset(half * 0.80f, half * 0.08f), strokeWidth = sizePx * 0.016f)
            }

            // Island superstructure
            translate(exp * 0.25f, exp * 0.7f) {
                drawRoundRect(
                    color = blendColor(slateHull, Color(0xFFCBD5E1), 0.32f),
                    topLeft = Offset(-half * 0.14f, half * 0.14f),
                    size = Size(half * 0.38f, half * 0.18f),
                    cornerRadius = CornerRadius(sizePx * 0.02f)
                )
                drawRect(fc, topLeft = Offset(-half * 0.08f, half * 0.16f), size = Size(half * 0.10f, half * 0.14f))
                // Rotating radar bar
                rotate(style.animPhase * 90f, pivot = Offset(half * 0.08f, half * 0.22f)) {
                    drawLine(Color(0xFFE0F2FE), Offset(half * 0.01f, half * 0.22f), Offset(half * 0.15f, half * 0.22f), strokeWidth = sizePx * 0.02f)
                }
            }

            // Parked F/A-18 silhouettes
            for ((px, py) in listOf(0.45f to -0.17f, -0.45f to -0.16f)) {
                drawMiniJet(Offset(half * px, half * py), sizePx * 0.13f, Color(0xFFCBD5E1), fc)
            }
        }

        "vulcan_drone" -> {
            // Rear propeller arc
            translate(-exp * 0.8f, 0f) {
                val spin = sin(style.animPhase * 18f) * half * 0.16f
                drawLine(Color(0xFFBAE6FD), Offset(-half * 0.72f, -spin), Offset(-half * 0.72f, spin), strokeWidth = sizePx * 0.045f, cap = StrokeCap.Round)
            }
            // High swept wings
            translate(0f, -exp * 0.15f) {
                val wing = Path().apply {
                    moveTo(half * 0.12f, 0f)
                    lineTo(-half * 0.26f, -half * 0.90f)
                    lineTo(-half * 0.48f, -half * 0.84f)
                    lineTo(-half * 0.30f, 0f)
                    lineTo(-half * 0.48f, half * 0.84f)
                    lineTo(-half * 0.26f, half * 0.90f)
                    close()
                }
                drawPath(wing, slateHull)
                drawPath(wing, outline, style = Stroke(sizePx * 0.03f, join = StrokeJoin.Round))
                drawLine(fc, Offset(-half * 0.28f, -half * 0.72f), Offset(-half * 0.38f, -half * 0.50f), strokeWidth = sizePx * 0.04f)
                drawLine(fc, Offset(-half * 0.28f, half * 0.72f), Offset(-half * 0.38f, half * 0.50f), strokeWidth = sizePx * 0.04f)
            }
            // V-tail stabilizers
            translate(-exp * 0.5f, 0f) {
                val tail = Path().apply {
                    moveTo(-half * 0.44f, 0f)
                    lineTo(-half * 0.82f, -half * 0.36f)
                    lineTo(-half * 0.64f, 0f)
                    lineTo(-half * 0.82f, half * 0.36f)
                    close()
                }
                drawPath(tail, blendColor(slateHull, Color.Black, 0.22f))
                drawPath(tail, fc.copy(alpha = 0.75f), style = Stroke(sizePx * 0.024f))
            }
            // Fuselage pod + EO nose dome
            val fuse = Path().apply {
                moveTo(half * 0.86f, 0f)
                quadraticTo(half * 0.50f, -half * 0.22f, -half * 0.68f, -half * 0.14f)
                lineTo(-half * 0.74f, 0f)
                lineTo(-half * 0.68f, half * 0.14f)
                quadraticTo(half * 0.50f, half * 0.22f, half * 0.86f, 0f)
                close()
            }
            drawPath(fuse, blendColor(slateHull, Color(0xFF94A3B8), 0.25f))
            drawPath(fuse, outline, style = Stroke(sizePx * 0.03f))
            drawCircle(Color(0xFFF97316), radius = half * 0.11f, center = Offset(half * 0.58f + exp * 0.6f, 0f))
            drawCircle(Color(0xFFFEF08A), radius = half * 0.05f, center = Offset(half * 0.60f + exp * 0.6f, 0f))
        }

        "yemeni_combatant" -> {
            // Shoulders & traditional tunic
            drawOval(
                color = style.bodyTint ?: Color(0xFF8B7355),
                topLeft = Offset(-half * 0.36f, -half * 0.52f),
                size = Size(half * 0.62f, half * 1.04f)
            )
            // Chest rig / vest
            translate(0f, -exp * 0.2f) {
                drawRoundRect(
                    color = fc.copy(alpha = 0.9f),
                    topLeft = Offset(-half * 0.22f, -half * 0.34f),
                    size = Size(half * 0.38f, half * 0.68f),
                    cornerRadius = CornerRadius(sizePx * 0.04f)
                )
            }
            // Traditional jambiya belt accent
            drawLine(Color(0xFFF59E0B), Offset(-half * 0.06f, -half * 0.28f), Offset(-half * 0.06f, half * 0.28f), strokeWidth = sizePx * 0.04f)
            // Turbaned head
            translate(-exp * 0.25f, 0f) {
                drawCircle(Color(0xFFE5C4A1), radius = half * 0.24f, center = Offset(0f, 0f))
                drawCircle(Color(0xFF1F2937), radius = half * 0.26f, center = Offset(-half * 0.04f, 0f))
                drawCircle(fc.copy(alpha = 0.6f), radius = half * 0.26f, center = Offset(-half * 0.04f, 0f), style = Stroke(sizePx * 0.03f))
            }
            // AK-47 assault rifle extending forward
            translate(-rec + exp * 0.7f, 0f) {
                drawLine(Color(0xFF78350F), Offset(-half * 0.02f, half * 0.22f), Offset(half * 0.32f, half * 0.14f), strokeWidth = sizePx * 0.09f, cap = StrokeCap.Round)
                drawLine(Color(0xFF0F172A), Offset(half * 0.22f, half * 0.16f), Offset(half * 0.88f, half * 0.12f), strokeWidth = sizePx * 0.065f, cap = StrokeCap.Round)
                drawLine(Color(0xFF94A3B8), Offset(half * 0.60f, half * 0.14f), Offset(half * 0.86f, half * 0.12f), strokeWidth = sizePx * 0.03f)
            }
        }

        "patriot_sam" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 4, exp = exp)
            // Quad M903 missile launcher pod
            translate(-half * 0.18f - rec * 0.5f, -exp * 0.6f) {
                drawRoundRect(
                    color = blendColor(desert, Color(0xFF64748B), 0.3f),
                    topLeft = Offset(-half * 0.44f, -half * 0.30f),
                    size = Size(half * 0.76f, half * 0.60f),
                    cornerRadius = CornerRadius(sizePx * 0.03f)
                )
                drawRoundRect(fc, topLeft = Offset(-half * 0.44f, -half * 0.30f), size = Size(half * 0.76f, half * 0.60f), cornerRadius = CornerRadius(sizePx * 0.03f), style = Stroke(sizePx * 0.03f))
                for (r in listOf(-0.18f, -0.06f, 0.06f, 0.18f)) {
                    drawLine(Color(0xFFE0F2FE), Offset(-half * 0.36f, half * r), Offset(half * 0.24f, half * r), strokeWidth = sizePx * 0.045f)
                }
            }
            // Armored cab
            drawCab(half, sizePx, desert, Color(0xFF0F172A), fc, exp)
        }

        "himars_mlrs" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 3, exp = exp)
            // 6-tube GMLRS pod
            translate(-half * 0.16f - rec * 0.6f, -exp * 0.6f) {
                drawRoundRect(
                    color = desertDark,
                    topLeft = Offset(-half * 0.42f, -half * 0.28f),
                    size = Size(half * 0.72f, half * 0.56f),
                    cornerRadius = CornerRadius(sizePx * 0.03f)
                )
                drawRoundRect(Color(0xFFEA580C), topLeft = Offset(-half * 0.42f, -half * 0.28f), size = Size(half * 0.72f, half * 0.56f), cornerRadius = CornerRadius(sizePx * 0.03f), style = Stroke(sizePx * 0.032f))
                for (ry in listOf(-0.14f, 0f, 0.14f)) {
                    drawCircle(Color(0xFFFED7AA), radius = sizePx * 0.036f, center = Offset(half * 0.22f, half * ry))
                    drawCircle(Color(0xFFFED7AA), radius = sizePx * 0.036f, center = Offset(half * 0.04f, half * ry))
                }
            }
            drawCab(half, sizePx, desert, Color(0xFF0F172A), fc, exp)
        }

        "cram_phalanx" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 4, exp = exp)
            // Iconic white Phalanx radar dome
            translate(-half * 0.18f, -exp * 0.7f) {
                drawCircle(Color(0xFFF1F5F9), radius = half * 0.28f, center = Offset(0f, 0f))
                drawCircle(fc, radius = half * 0.28f, center = Offset(0f, 0f), style = Stroke(sizePx * 0.035f))
                // 20mm rotary gatling barrel
                drawLine(Color(0xFF0F172A), Offset(half * 0.14f - rec, 0f), Offset(half * 0.72f - rec, 0f), strokeWidth = sizePx * 0.08f, cap = StrokeCap.Round)
                drawLine(Color(0xFF38BDF8), Offset(half * 0.36f - rec, 0f), Offset(half * 0.72f - rec, 0f), strokeWidth = sizePx * 0.03f)
            }
            drawCab(half, sizePx, desert, Color(0xFF0F172A), fc, exp)
        }

        "oshkosh_jltv" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 2, exp = exp)
            drawRoundRect(
                color = desert,
                topLeft = Offset(-half * 0.56f, -half * 0.34f),
                size = Size(half * 1.12f, half * 0.68f),
                cornerRadius = CornerRadius(sizePx * 0.06f)
            )
            // Split armored windshield
            drawRect(Color(0xFF0F172A), Offset(half * 0.20f, -half * 0.26f), Size(half * 0.12f, half * 0.22f))
            drawRect(Color(0xFF0F172A), Offset(half * 0.20f, half * 0.04f), Size(half * 0.12f, half * 0.22f))
            // CROWS remote turret
            translate(0f, -exp * 0.6f) {
                drawCircle(steelDark, radius = half * 0.18f, center = Offset(-half * 0.04f, 0f))
                drawCircle(fc, radius = half * 0.18f, center = Offset(-half * 0.04f, 0f), style = Stroke(sizePx * 0.03f))
                drawLine(Color(0xFF0F172A), Offset(-half * 0.04f - rec, 0f), Offset(half * 0.62f - rec, 0f), strokeWidth = sizePx * 0.055f, cap = StrokeCap.Round)
            }
        }

        "hmmwv_humvee" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 2, exp = exp)
            drawRoundRect(
                color = blendColor(desert, Color(0xFFB59B72), 0.2f),
                topLeft = Offset(-half * 0.60f, -half * 0.38f),
                size = Size(half * 1.20f, half * 0.76f),
                cornerRadius = CornerRadius(sizePx * 0.04f)
            )
            drawRect(Color(0xFF0F172A), Offset(half * 0.24f, -half * 0.30f), Size(half * 0.10f, half * 0.60f))
            // Roof turret ring
            translate(-half * 0.04f, -exp * 0.5f) {
                drawCircle(steelDark, radius = half * 0.20f, center = Offset.Zero, style = Stroke(sizePx * 0.04f))
                drawLine(fc, Offset(0f - rec, 0f), Offset(half * 0.60f - rec, 0f), strokeWidth = sizePx * 0.05f, cap = StrokeCap.Round)
            }
        }

        "technical_pickup" -> {
            val whiteTruck = style.bodyTint ?: Color(0xFFE5E7EB)
            drawVehicleChassis(half, sizePx, whiteTruck, Color(0xFF94A3B8), outline, wheelPairs = 2, exp = exp)
            // Pickup bed
            drawRoundRect(
                color = Color(0xFF475569),
                topLeft = Offset(-half * 0.66f, -half * 0.30f),
                size = Size(half * 0.66f, half * 0.60f),
                cornerRadius = CornerRadius(sizePx * 0.03f)
            )
            // Cab & hood
            drawRoundRect(
                color = whiteTruck,
                topLeft = Offset(0f, -half * 0.32f),
                size = Size(half * 0.68f, half * 0.64f),
                cornerRadius = CornerRadius(sizePx * 0.05f)
            )
            drawRect(Color(0xFF0F172A), Offset(half * 0.22f, -half * 0.26f), Size(half * 0.14f, half * 0.52f))
            // Red/blue stripe
            drawRect(fc, Offset(0f, -half * 0.32f), Size(half * 0.68f, half * 0.09f))
            // DShK 12.7mm gun mount in rear bed
            translate(-half * 0.34f, -exp * 0.6f) {
                drawCircle(steelDark, radius = half * 0.14f, center = Offset.Zero)
                drawLine(Color(0xFF111827), Offset(-half * 0.06f - rec, 0f), Offset(half * 0.68f - rec, 0f), strokeWidth = sizePx * 0.06f, cap = StrokeCap.Round)
                drawCircle(Color(0xFFF59E0B), radius = sizePx * 0.035f, center = Offset(half * 0.06f, half * 0.12f))
            }
        }

        "het_dozer" -> {
            drawVehicleChassis(half, sizePx, desert, desertDark, outline, wheelPairs = 4, exp = exp)
            // Heavy flatbed trailer with armored D9 bulldozer
            translate(-half * 0.22f, -exp * 0.55f) {
                drawRoundRect(
                    color = Color(0xFF334155),
                    topLeft = Offset(-half * 0.68f, -half * 0.34f),
                    size = Size(half * 0.90f, half * 0.68f),
                    cornerRadius = CornerRadius(sizePx * 0.03f)
                )
                // Dozer body on flatbed
                drawRoundRect(
                    color = Color(0xFFD97706),
                    topLeft = Offset(-half * 0.52f, -half * 0.22f),
                    size = Size(half * 0.56f, half * 0.44f),
                    cornerRadius = CornerRadius(sizePx * 0.03f)
                )
                // Steel dozer blade
                drawRect(Color(0xFFCBD5E1), Offset(half * 0.06f, -half * 0.28f), Size(half * 0.09f, half * 0.56f))
            }
            drawCab(half, sizePx, desert, Color(0xFF0F172A), fc, exp)
        }

        // Real imported/bundled 3D rigged assets (see Asset Lab for the full
        // skinned 3D view; on the tactical map they use animated top-down glyphs,
        // consistent with every other unit in the studio).
        "asset_soldier", "asset_cesium_man", "asset_rigged_figure" -> {
            drawImportedPersonGlyph(half, sizePx, fc, style)
        }

        "asset_fox" -> {
            drawImportedFoxGlyph(half, sizePx, fc, style)
        }

        "asset_milk_truck" -> {
            drawImportedVehicleGlyph(half, sizePx, desert, desertDark, outline, fc, style)
        }

        else -> {
            when {
                actorId.startsWith("imported_person") -> drawImportedPersonGlyph(half, sizePx, fc, style)
                actorId.startsWith("imported_ship") -> {
                    drawOval(blendColor(slateHull, Color.Black, 0.25f), topLeft = Offset(-half * 0.95f, -half * 0.30f), size = Size(half * 1.9f, half * 0.6f))
                    drawOval(fc, topLeft = Offset(-half * 0.95f, -half * 0.30f), size = Size(half * 1.9f, half * 0.6f), style = Stroke(sizePx * 0.03f))
                    drawRect(fc, topLeft = Offset(-half * 0.1f, -half * 0.16f), size = Size(half * 0.3f, half * 0.32f))
                }
                actorId.startsWith("imported_air") -> drawMiniJet(Offset.Zero, half * 1.5f, slateHull, fc)
                actorId.startsWith("imported_vehicle") -> drawImportedVehicleGlyph(half, sizePx, desert, desertDark, outline, fc, style)
                else -> {
                    drawCircle(fc, radius = half * 0.5f, center = Offset.Zero)
                    drawCircle(Color.White, radius = half * 0.22f, center = Offset(half * 0.18f, 0f))
                }
            }
        }
    }
}

private fun DrawScope.drawVehicleChassis(
    half: Float,
    sizePx: Float,
    bodyColor: Color,
    darkColor: Color,
    outline: Color,
    wheelPairs: Int,
    exp: Float
) {
    // Tires
    val startX = -half * 0.54f
    val stepX = if (wheelPairs > 1) (half * 1.08f) / (wheelPairs - 1) else 0f
    for (i in 0 until wheelPairs) {
        val wx = startX + i * stepX
        drawRoundRect(Color(0xFF0F172A), Offset(wx - sizePx * 0.06f, -half * 0.46f - exp * 0.25f), Size(sizePx * 0.12f, sizePx * 0.10f), CornerRadius(3f))
        drawRoundRect(Color(0xFF0F172A), Offset(wx - sizePx * 0.06f, half * 0.36f + exp * 0.25f), Size(sizePx * 0.12f, sizePx * 0.10f), CornerRadius(3f))
    }
    // Base hull
    drawRoundRect(
        color = bodyColor,
        topLeft = Offset(-half * 0.68f, -half * 0.36f),
        size = Size(half * 1.36f, half * 0.72f),
        cornerRadius = CornerRadius(sizePx * 0.05f)
    )
    drawRoundRect(
        color = darkColor.copy(alpha = 0.75f),
        topLeft = Offset(-half * 0.64f, -half * 0.30f),
        size = Size(half * 1.28f, half * 0.60f),
        cornerRadius = CornerRadius(sizePx * 0.04f)
    )
    drawRoundRect(
        color = outline,
        topLeft = Offset(-half * 0.68f, -half * 0.36f),
        size = Size(half * 1.36f, half * 0.72f),
        cornerRadius = CornerRadius(sizePx * 0.05f),
        style = Stroke(sizePx * 0.028f)
    )
}

private fun DrawScope.drawCab(
    half: Float,
    sizePx: Float,
    cabColor: Color,
    glassColor: Color,
    factionColor: Color,
    exp: Float
) {
    translate(exp * 0.5f, 0f) {
        drawRoundRect(
            color = cabColor,
            topLeft = Offset(half * 0.30f, -half * 0.30f),
            size = Size(half * 0.36f, half * 0.60f),
            cornerRadius = CornerRadius(sizePx * 0.04f)
        )
        drawRect(glassColor, Offset(half * 0.50f, -half * 0.22f), Size(half * 0.10f, half * 0.44f))
        drawRect(factionColor, Offset(half * 0.30f, -half * 0.30f), Size(half * 0.07f, half * 0.60f))
    }
}

/** Top-down marching person glyph for imported rigged characters (limbs swing with animPhase). */
private fun DrawScope.drawImportedPersonGlyph(half: Float, sizePx: Float, fc: Color, style: UnitRenderStyle) {
    val swing = sin(style.animPhase * 9f) * half * 0.10f
    val bob = sin(style.animPhase * 18f) * half * 0.02f
    // legs (march swing, opposite phases)
    drawOval(Color(0xFF334155), topLeft = Offset(-half * 0.34f + swing, -half * 0.30f), size = Size(half * 0.34f, half * 0.20f))
    drawOval(Color(0xFF334155), topLeft = Offset(-half * 0.34f - swing, half * 0.10f), size = Size(half * 0.34f, half * 0.20f))
    // torso / shoulders
    drawOval(
        color = style.bodyTint ?: Color(0xFF5B6B4F),
        topLeft = Offset(-half * 0.20f, -half * 0.48f + bob),
        size = Size(half * 0.52f, half * 0.96f)
    )
    drawRoundRect(
        color = fc.copy(alpha = 0.9f),
        topLeft = Offset(-half * 0.08f, -half * 0.30f + bob),
        size = Size(half * 0.30f, half * 0.60f),
        cornerRadius = CornerRadius(sizePx * 0.04f)
    )
    // head (helmet)
    drawCircle(Color(0xFF3F4A3A), radius = half * 0.23f, center = Offset(half * 0.10f, bob))
    drawCircle(fc.copy(alpha = 0.7f), radius = half * 0.23f, center = Offset(half * 0.10f, bob), style = Stroke(sizePx * 0.025f))
    // rifle forward with recoil
    val rec = style.recoil * half * 0.14f
    drawLine(Color(0xFF0F172A), Offset(-rec, half * 0.20f), Offset(half * 0.88f - rec, half * 0.14f), strokeWidth = sizePx * 0.055f, cap = StrokeCap.Round)
}

/** Top-down fox glyph for the bundled rigged fox asset. */
private fun DrawScope.drawImportedFoxGlyph(half: Float, sizePx: Float, fc: Color, style: UnitRenderStyle) {
    val run = sin(style.animPhase * 12f) * half * 0.08f
    val body = Path().apply {
        moveTo(half * 0.70f, 0f)
        lineTo(half * 0.25f, -half * 0.34f)
        lineTo(-half * 0.45f, -half * 0.30f)
        lineTo(-half * 0.70f, -half * 0.10f)
        lineTo(-half * 0.70f, half * 0.10f)
        lineTo(-half * 0.45f, half * 0.30f)
        lineTo(half * 0.25f, half * 0.34f)
        close()
    }
    drawPath(body, Color(0xFFEA580C))
    drawPath(body, fc.copy(alpha = 0.8f), style = Stroke(sizePx * 0.03f))
    // tail
    drawLine(Color(0xFFFDBA74), Offset(-half * 0.65f, 0f), Offset(-half * 1.0f, run * 0.6f), strokeWidth = sizePx * 0.10f, cap = StrokeCap.Round)
    // ears
    drawCircle(Color(0xFF7C2D12), radius = half * 0.10f, center = Offset(half * 0.48f + run * 0.3f, -half * 0.18f))
    drawCircle(Color(0xFF7C2D12), radius = half * 0.10f, center = Offset(half * 0.48f + run * 0.3f, half * 0.18f))
}

/** Top-down vehicle glyph with rolling wheels + scanning turret for imported vehicles. */
private fun DrawScope.drawImportedVehicleGlyph(
    half: Float, sizePx: Float, body: Color, dark: Color, outline: Color, fc: Color, style: UnitRenderStyle
) {
    drawVehicleChassis(half, sizePx, body, dark, outline, wheelPairs = 3, exp = style.exploded)
    // turret with slight scan oscillation + recoil
    val scan = sin(style.animPhase * 1.7f) * half * 0.16f
    val rec = style.recoil * half * 0.16f
    translate(-half * 0.05f - rec, scan * 0.4f) {
        drawCircle(dark, radius = half * 0.30f, center = Offset.Zero)
        drawCircle(fc, radius = half * 0.30f, center = Offset.Zero, style = Stroke(sizePx * 0.032f))
        rotate(degrees = scan / half * 28f, pivot = Offset.Zero) {
            drawLine(Color(0xFF0F172A), Offset(half * 0.18f, 0f), Offset(half * 0.92f, 0f), strokeWidth = sizePx * 0.07f, cap = StrokeCap.Round)
        }
    }
    drawCab(half, sizePx, body, Color(0xFF0F172A), fc, style.exploded)
}

private fun DrawScope.drawMiniJet(center: Offset, size: Float, color: Color, accent: Color) {
    val p = Path().apply {
        moveTo(center.x + size, center.y)
        lineTo(center.x - size * 0.3f, center.y - size * 0.8f)
        lineTo(center.x - size * 0.75f, center.y - size * 0.35f)
        lineTo(center.x - size * 0.65f, center.y)
        lineTo(center.x - size * 0.75f, center.y + size * 0.35f)
        lineTo(center.x - size * 0.3f, center.y + size * 0.8f)
        close()
    }
    drawPath(p, color)
    drawPath(p, accent.copy(alpha = 0.75f), style = Stroke(1.2f))
}

fun blendColor(a: Color, b: Color, t: Float): Color {
    val x = t.coerceIn(0f, 1f)
    return Color(
        red = a.red + (b.red - a.red) * x,
        green = a.green + (b.green - a.green) * x,
        blue = a.blue + (b.blue - a.blue) * x,
        alpha = a.alpha + (b.alpha - a.alpha) * x
    )
}
