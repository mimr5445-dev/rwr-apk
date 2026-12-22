package com.example.ui.modals

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.engine.LonLat
import com.example.engine.WorldBorders
import com.example.ui.StudioUiState
import com.example.ui.StudioViewModel
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Real borders tab: orthographic globe + flat planisphere from Natural Earth
 * polygons (bundled simplified, or a user-imported GeoJSON). Tapping sets a
 * lat/lon marker and resolves the country with point-in-polygon physics
 * (isLand / countryAt), used as the ground truth for placement tests.
 */
@Composable
fun GlobeBordersTab(
    viewModel: StudioViewModel,
    state: StudioUiState,
    onImportGeoJson: () -> Unit
) {
    var modeGlobe by remember { mutableStateOf(true) }
    var centerLon by remember { mutableFloatStateOf(35f) }
    var centerLat by remember { mutableFloatStateOf(24f) }
    var selected by remember { mutableStateOf<LonLat?>(LonLat(45f, 15.5f)) }
    var search by remember { mutableStateOf("") }

    val countries = state.worldBorders
    val selCountry = remember(selected, countries) {
        selected?.let { WorldBorders.countryAt(countries, it.lon, it.lat) }
    }

    Column(
        modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = modeGlobe, onClick = { modeGlobe = true }, label = { Text("كرة أرضية") })
            FilterChip(selected = !modeGlobe, onClick = { modeGlobe = false }, label = { Text("خريطة مسطحة (حدود حقيقية)") })
        }

        if (!state.bordersLoaded) {
            Text("جارٍ تحميل حدود دول العالم…", color = CyanAccent, style = MaterialTheme.typography.bodyMedium)
        } else if (countries.isEmpty()) {
            Text("لا توجد بيانات حدود. ${state.bordersSource}", color = AmberAccent, style = MaterialTheme.typography.bodySmall)
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(350.dp)
                .background(Color(0xFF071019))
                .border(1.dp, WarRoomBorder, RoundedCornerShape(10.dp))
        ) {
            if (modeGlobe) {
                Canvas(
                    modifier = Modifier.fillMaxWidth().height(350.dp)
                        .pointerInput(Unit) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                centerLon = WorldBorders.normalizeLon(centerLon - drag.x * 0.22f)
                                centerLat = (centerLat + drag.y * 0.22f).coerceIn(-75f, 80f)
                            }
                        }
                        .pointerInput(Unit) {
                            detectTapGestures { offset ->
                                val cx = size.width / 2f
                                val cy = size.height / 2f
                                val r = minOf(size.width, size.height) / 2f * 0.92f
                                val inv = WorldBorders.globeInverse(
                                    (offset.x - cx) / r,
                                    (offset.y - cy) / r,
                                    centerLon, centerLat
                                )
                                if (inv != null) selected = inv
                            }
                        }
                ) {
                    val cx = size.width / 2f
                    val cy = size.height / 2f
                    val r = minOf(size.width, size.height) / 2f * 0.92f
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(Color(0xFF14324A), Color(0xFF0A1B29), Color(0xFF06121D)),
                            center = Offset(cx - r * 0.3f, cy - r * 0.3f),
                            radius = r * 1.4f
                        ),
                        radius = r,
                        center = Offset(cx, cy)
                    )
                    drawCircle(CyanAccent.copy(alpha = 0.7f), radius = r, center = Offset(cx, cy), style = Stroke(1.6f))
                    // graticule
                    for (lat in -60..60 step 30) {
                        var prev: Offset? = null
                        var lonV = -180f
                        while (lonV <= 180f) {
                            val (x, y, z) = WorldBorders.globeProject(lonV, lat.toFloat(), centerLon, centerLat)
                            val p = Offset(cx + x * r, cy + y * r)
                            val pp = prev
                            if (pp != null && z > 0.01f) {
                                drawLine(Color(0xFF38BDF8).copy(alpha = 0.16f), pp, p, 1f)
                                prev = p
                            } else {
                                prev = if (z > 0.01f) p else null
                            }
                            lonV += 4f
                        }
                    }
                    for (lonOff in -60..60 step 30) {
                        var prev: Offset? = null
                        var latV = -85f
                        while (latV <= 85f) {
                            val (x, y, z) = WorldBorders.globeProject(centerLon + lonOff, latV, centerLon, centerLat)
                            val p = Offset(cx + x * r, cy + y * r)
                            val pp = prev
                            if (pp != null && z > 0.01f) {
                                drawLine(Color(0xFF38BDF8).copy(alpha = 0.16f), pp, p, 1f)
                                prev = p
                            } else {
                                prev = if (z > 0.01f) p else null
                            }
                            latV += 4f
                        }
                    }
                    // country borders (visible hemisphere only, broken at the limb)
                    val borderColor = Color(0xFF67E8F9).copy(alpha = 0.85f)
                    for (country in countries) {
                        for (poly in country.polygons) {
                            for (ring in poly) {
                                var prev: Offset? = null
                                var prevVisible = false
                                for (pt in ring) {
                                    val (x, y, z) = WorldBorders.globeProject(pt.lon, pt.lat, centerLon, centerLat)
                                    val visible = z > 0.015f
                                    val p = Offset(cx + x * r, cy + y * r)
                                    val pp = prev
                                    if (visible && prevVisible && pp != null) {
                                        drawLine(borderColor.copy(alpha = 0.55f), pp, p, 1.1f)
                                    }
                                    prev = p
                                    prevVisible = visible
                                }
                            }
                        }
                    }
                    // selected marker
                    val sel = selected
                    if (sel != null) {
                        val (x, y, z) = WorldBorders.globeProject(sel.lon, sel.lat, centerLon, centerLat)
                        if (z > 0f) {
                            val p = Offset(cx + x * r, cy + y * r)
                            drawCircle(AmberAccent, radius = 6f, center = p)
                            drawCircle(Color.White, radius = 10f, center = p, style = Stroke(1.6f))
                        }
                    }
                }
            } else {
                Canvas(
                    modifier = Modifier.fillMaxWidth().height(350.dp)
                        .pointerInput(Unit) {
                            detectTapGestures { offset ->
                                selected = WorldBorders.flatLonLat(offset.x, offset.y, size.width.toFloat(), size.height.toFloat())
                            }
                        }
                ) {
                    val w = size.width; val h = size.height
                    drawRect(Color(0xFF0A1B29), size = androidx.compose.ui.geometry.Size(w, h))
                    for (lonV in -150..150 step 30) {
                        val x = (lonV + 180f) / 360f * w
                        drawLine(Color(0xFF38BDF8).copy(alpha = 0.14f), Offset(x, 0f), Offset(x, h), 1f)
                    }
                    for (latV in -60..60 step 30) {
                        val y = (90f - latV) / 180f * h
                        drawLine(Color(0xFF38BDF8).copy(alpha = 0.14f), Offset(0f, y), Offset(w, y), 1f)
                    }
                    for (country in countries) {
                        val isSel = selCountry?.code == country.code && country.code.isNotEmpty()
                        for (poly in country.polygons) {
                            for ((ringIdx, ring) in poly.withIndex()) {
                                if (ring.size < 2) continue
                                if (isSel && ringIdx == 0) {
                                    val fillPath = Path()
                                    ring.forEachIndexed { i, pt ->
                                        val (x, y) = WorldBorders.flatXY(pt.lon, pt.lat, w, h)
                                        if (i == 0) fillPath.moveTo(x, y) else fillPath.lineTo(x, y)
                                    }
                                    fillPath.close()
                                    drawPath(fillPath, AmberAccent.copy(alpha = 0.22f))
                                }
                                var prev: Offset? = null
                                for (pt in ring) {
                                    val (x, y) = WorldBorders.flatXY(pt.lon, pt.lat, w, h)
                                    val p = Offset(x, y)
                                    val pp = prev
                                    if (pp != null) {
                                        drawLine(
                                            (if (isSel) AmberAccent else Color(0xFF67E8F9)).copy(alpha = if (isSel) 1f else 0.6f),
                                            pp, p, if (isSel) 2f else 1f
                                        )
                                    }
                                    prev = p
                                }
                            }
                        }
                    }
                    val sel = selected
                    if (sel != null) {
                        val (x, y) = WorldBorders.flatXY(sel.lon, sel.lat, w, h)
                        val p = Offset(x, y)
                        drawCircle(AmberAccent, radius = 6f, center = p)
                        drawCircle(Color.White, radius = 10f, center = p, style = Stroke(1.6f))
                    }
                }
            }
            Text(
                if (modeGlobe) "اسحب للتدوير · انقر لتعيين موقع" else "انقر على الخريطة لتعيين موقع (خط طول/عرض)",
                color = TextSecondary,
                style = MaterialTheme.typography.labelSmall,
                modifier = Modifier.align(Alignment.TopStart).padding(8.dp)
            )
        }

        // Selected location physics verdict
        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                val sel = selected
                if (sel == null) {
                    Text("انقر على الكرة الأرضية أو الخريطة لاختبار نقطة.", color = TextSecondary, style = MaterialTheme.typography.bodySmall)
                } else {
                    val country = selCountry
                    Text(
                        "الموقع: خط طول ${"%.2f".format(sel.lon)}° · خط عرض ${"%.2f".format(sel.lat)}°",
                        color = CyanAccent,
                        fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                        style = MaterialTheme.typography.labelMedium
                    )
                    Text(
                        if (country != null) "اليابسة — ${country.name} (${country.code})" else "بحر / محيط (لا دولة عند هذه النقطة)",
                        color = if (country != null) MintAccent else AmberAccent,
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Text(
                        "اختبار الفيزياء: isLand=${country != null} · مركز الكرة الحالي (${"%.1f".format(centerLon)}°, ${"%.1f".format(centerLat)}°)",
                        color = TextSecondary,
                        style = MaterialTheme.typography.labelSmall
                    )
                }
                Text("الدول المحمّلة: ${countries.size} · المصدر: ${state.bordersSource.ifBlank { "—" }}", color = TextSecondary, style = MaterialTheme.typography.labelSmall)
                Text("البيانات: حدود Natural Earth (ملكية عامة) مبسّطة ومضمّنة كملف geo/world_borders.json — ليست للملاحة أو التحديد القانوني.", color = TextSecondary, style = MaterialTheme.typography.labelSmall, fontSize = 10.sp)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                label = { Text("ابحث عن دولة (اسم أو رمز ISO)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    val q = search.trim().lowercase()
                    val found = countries.firstOrNull {
                        it.name.lowercase().contains(q) || it.code.lowercase() == q
                    }
                    if (found != null) {
                        val b = found.bbox
                        val clon = (b[0] + b[2]) / 2f
                        val clat = (b[1] + b[3]) / 2f
                        centerLon = clon
                        centerLat = clat.coerceIn(-75f, 80f)
                        selected = LonLat(clon, clat)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = Color(0xFF06222E))
            ) { Text("انتقل") }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = {
                centerLon = 45f; centerLat = 15.5f; selected = LonLat(45f, 15.5f)
            }) { Text("اليمن (45°, 15.5°)") }
            OutlinedButton(onClick = { onImportGeoJson() }) { Text("استيراد GeoJSON حدود") }
            OutlinedButton(onClick = { viewModel.resetBordersToBundled() }) { Text("الحدود المدمجة") }
        }
        val selCoord = selected
        if (selCoord != null) {
            Text(
                "إحداثيات مختارة: ${selCoord.lon.roundToInt()}, ${selCoord.lat.roundToInt()} — مجموعات الملاحة الحالية في خرائط الاستوديو (${abs(0f)}) تبقى كما هي؛ هذه الحدود للكرة الأرضية واختبارات الفيزياء.",
                color = TextSecondary,
                style = MaterialTheme.typography.labelSmall
            )
        }
        Spacer(modifier = Modifier.padding(2.dp))
    }
}
