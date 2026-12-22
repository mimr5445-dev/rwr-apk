package com.example.ui.modals

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.EngineTelemetrySnapshot
import com.example.engine.ARCHITECTURAL_EVIDENCE_MATRIX
import com.example.engine.LAB_GRID_COLS
import com.example.engine.LAB_GRID_ROWS
import com.example.engine.LOGIC_BOOLEAN_PRESETS
import com.example.engine.LogicBooleanAst
import com.example.engine.LogicContext
import com.example.engine.LogicTraceNode
import com.example.engine.Pathfinding
import com.example.engine.RgbColor
import com.example.engine.TECH_EQUATIONS_CATALOG
import com.example.engine.TECH_PIPELINE_STEPS_14
import com.example.engine.applyTeamColorToRgba
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.RedAlert
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun TechLabModal(
    telemetry: EngineTelemetrySnapshot,
    onSetCommandDelay: (Int) -> Unit,
    onDismiss: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val tabs = listOf("Lockstep 14", "Double Buffer", "LogicBoolean AST", "A* ثنائي", "المعادلات")

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 820.dp)
                .fillMaxWidth(0.95f)
                .fillMaxHeight(0.90f)
                .border(1.5.dp, MintAccent.copy(alpha = 0.6f), RoundedCornerShape(16.dp))
                .testTag("tech_lab_modal"),
            shape = RoundedCornerShape(16.dp),
            color = WarRoomSurface
        ) {
            Column(modifier = Modifier.fillMaxSize().padding(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("مختبر التقنية المتقدمة", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MintAccent)
                        Text("Tick ${telemetry.tick} · Checksum ${telemetry.checksumHex} · وحدات ${telemetry.entityCount}", fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = CyanAccent)
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.testTag("close_tech_lab_modal")) {
                        Icon(Icons.Default.Close, contentDescription = "إغلاق المختبر")
                    }
                }

                TabRow(
                    selectedTabIndex = selectedTab,
                    containerColor = WarRoomPanel,
                    contentColor = CyanAccent
                ) {
                    tabs.forEachIndexed { idx, title ->
                        Tab(
                            selected = selectedTab == idx,
                            onClick = { selectedTab = idx },
                            text = { Text(title, fontSize = 11.sp, maxLines = 1) }
                        )
                    }
                }

                Spacer(Modifier.height(10.dp))

                Box(modifier = Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())) {
                    when (selectedTab) {
                        0 -> Lockstep14Tab(telemetry, onSetCommandDelay)
                        1 -> DoubleBufferShaderTab()
                        2 -> LogicAstTab()
                        3 -> BidirectionalPathTab()
                        else -> EquationsMatrixTab()
                    }
                }
            }
        }
    }
}

@Composable
private fun Lockstep14Tab(telemetry: EngineTelemetrySnapshot, onSetCommandDelay: (Int) -> Unit) {
    var delayQ by remember { mutableIntStateOf(0) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("إحصاءات التزامن الحية", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
                Text(
                    "النبضة: ${telemetry.tick} | أوامر منفذة: ${telemetry.executedCommands} | معلقة: ${telemetry.pendingCommands} | خلايا SpatialGrid: ${telemetry.spatialGridOccupiedCells} (الأكبر: ${telemetry.spatialGridMaxBucket})",
                    style = MaterialTheme.typography.bodySmall
                )
                Text("تأخير الأوامر T+Q: +$delayQ نبضة", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0, 2, 4, 8).forEach { q ->
                        FilterChip(
                            selected = delayQ == q,
                            onClick = { delayQ = q; onSetCommandDelay(q) },
                            label = { Text("Q=$q") }
                        )
                    }
                }
            }
        }
        TECH_PIPELINE_STEPS_14.forEach { step ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(WarRoomPanel, RoundedCornerShape(8.dp))
                    .border(1.dp, WarRoomBorder.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(color = CyanAccent.copy(alpha = 0.18f), shape = RoundedCornerShape(6.dp)) {
                    Text("${step.number}", color = CyanAccent, fontWeight = FontWeight.Bold, fontSize = 11.sp, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(step.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                    Text(step.detail, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
                Text(step.tag, fontFamily = FontFamily.Monospace, fontSize = 10.sp, color = MintAccent)
            }
        }
    }
}

@Composable
private fun DoubleBufferShaderTab() {
    var phase by remember { mutableFloatStateOf(0f) }
    var teamHue by remember { mutableStateOf(RgbColor(56, 189, 248)) }
    var blendMask by remember { mutableFloatStateOf(0.85f) }

    LaunchedEffect(Unit) {
        var last = 0L
        while (true) {
            withFrameNanos { nanos ->
                if (last == 0L) last = nanos
                val dt = ((nanos - last) / 1_000_000_000f).coerceIn(0f, 0.05f)
                last = nanos
                phase = (phase + dt * 0.65f) % 1f
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("مقارنة: قفز المنطق (بدون استيفاء) مقابل Double Buffer 120 FPS", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = CyanAccent)
                Canvas(modifier = Modifier.fillMaxWidth().height(92.dp)) {
                    val pad = 24f
                    val span = size.width - pad * 2f
                    val stepQuant = (phase * 8f).toInt() / 8f
                    // Stepped line
                    drawLine(WarRoomBorder, Offset(pad, 28f), Offset(size.width - pad, 28f), strokeWidth = 2f)
                    drawCircle(RedAlert, radius = 12f, center = Offset(pad + span * stepQuant, 28f))
                    // Smooth interpolated line
                    drawLine(WarRoomBorder, Offset(pad, 68f), Offset(size.width - pad, 68f), strokeWidth = 2f)
                    drawCircle(MintAccent, radius = 12f, center = Offset(pad + span * phase, 68f))
                }
                Text("الأحمر: تحديث متقطع | الأخضر: renderPos = prev + (curr - prev) * alpha", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            }
        }

        Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("مظلّل لون الفصيل (HSL Team Color Shader)", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("أزرق" to RgbColor(56, 189, 248), "أحمر" to RgbColor(239, 68, 68), "أخضر" to RgbColor(16, 185, 129), "ذهبي" to RgbColor(245, 158, 11)).forEach { (label, rgb) ->
                        FilterChip(selected = teamHue == rgb, onClick = { teamHue = rgb }, label = { Text(label) })
                    }
                }
                Text("شدة المزج: ${(blendMask * 100).toInt()}%", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                Slider(value = blendMask, onValueChange = { blendMask = it }, valueRange = 0f..1f, colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent))
                val samples = listOf(RgbColor(90, 110, 130), RgbColor(140, 155, 170), RgbColor(65, 75, 85), RgbColor(195, 200, 205))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    samples.forEach { src ->
                        val out = applyTeamColorToRgba(src, teamHue, blendMask)
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp)
                                .background(Color(out.r, out.g, out.b), RoundedCornerShape(6.dp))
                                .border(1.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(6.dp))
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LogicAstTab() {
    var expr by remember { mutableStateOf(LOGIC_BOOLEAN_PRESETS[1].expression) }
    var hp by remember { mutableFloatStateOf(75f) }
    var ammo by remember { mutableFloatStateOf(2f) }
    var energy by remember { mutableFloatStateOf(30f) }
    var enemyInRange by remember { mutableStateOf(true) }
    var isMoving by remember { mutableStateOf(false) }

    val ctx = LogicContext(hp = hp, ammo = ammo, energy = energy, enemyInRange = enemyInRange, isMoving = isMoving)
    val compiled = remember(expr) { LogicBooleanAst.compile(expr) }
    val trace = compiled.ast?.let { LogicBooleanAst.evaluateWithTrace(it, ctx) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            LOGIC_BOOLEAN_PRESETS.forEach { p ->
                FilterChip(selected = expr == p.expression, onClick = { expr = p.expression }, label = { Text(p.name, fontSize = 11.sp) })
            }
        }
        OutlinedTextField(
            value = expr,
            onValueChange = { expr = it },
            label = { Text("تعبير LogicBoolean") },
            modifier = Modifier.fillMaxWidth()
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text("HP: ${hp.toInt()}", style = MaterialTheme.typography.labelSmall)
                Slider(value = hp, onValueChange = { hp = it }, valueRange = 0f..100f)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text("Ammo: ${ammo.toInt()}", style = MaterialTheme.typography.labelSmall)
                Slider(value = ammo, onValueChange = { ammo = it }, valueRange = 0f..5f)
            }
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("عدو بالمدى", style = MaterialTheme.typography.labelSmall)
            Switch(checked = enemyInRange, onCheckedChange = { enemyInRange = it })
            Text("يتحرك", style = MaterialTheme.typography.labelSmall)
            Switch(checked = isMoving, onCheckedChange = { isMoving = it })
        }

        if (compiled.error != null) {
            Text(compiled.error, color = RedAlert, style = MaterialTheme.typography.bodySmall)
        } else if (trace != null) {
            Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "النتيجة: ${if (trace.resultBool == true) "TRUE ✓" else "FALSE ✗"}",
                        color = if (trace.resultBool == true) MintAccent else RedAlert,
                        fontWeight = FontWeight.Bold
                    )
                    TraceNodeView(trace, depth = 0)
                }
            }
        }
    }
}

@Composable
private fun TraceNodeView(node: LogicTraceNode, depth: Int) {
    val col = when (node.resultBool) {
        true -> MintAccent
        false -> RedAlert
        null -> CyanAccent
    }
    Text(
        text = "${"  ".repeat(depth)}• ${node.label} → ${node.value}",
        color = col,
        fontFamily = FontFamily.Monospace,
        fontSize = 11.sp
    )
    node.children.forEach { TraceNodeView(it, depth + 1) }
}

@Composable
private fun BidirectionalPathTab() {
    var presetId by remember { mutableStateOf("slalom") }
    var preset by remember(presetId) { mutableStateOf(Pathfinding.buildLabGridPreset(presetId)) }
    var walls by remember(preset) { mutableStateOf(preset.walls) }

    val uni = remember(preset, walls) { Pathfinding.solveUnidirectionalGridAStar(preset.start, preset.goal, walls) }
    val bi = remember(preset, walls) { Pathfinding.solveBidirectionalGridAStar(preset.start, preset.goal, walls) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(modifier = Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("slalom" to "متعرج", "corridor" to "ممر مزدوج", "u_trap" to "فخ U", "open_field" to "مفتوح").forEach { (id, lbl) ->
                FilterChip(selected = presetId == id, onClick = { presetId = id }, label = { Text(lbl) })
            }
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Surface(shape = RoundedCornerShape(8.dp), color = WarRoomPanel, modifier = Modifier.weight(1f)) {
                Column(modifier = Modifier.padding(8.dp)) {
                    Text("A* أحادي الاتجاه", style = MaterialTheme.typography.labelSmall, color = AmberAccent)
                    Text("العقد المستكشفة: ${uni.expandedNodes}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                }
            }
            Surface(shape = RoundedCornerShape(8.dp), color = WarRoomPanel, modifier = Modifier.weight(1f)) {
                Column(modifier = Modifier.padding(8.dp)) {
                    Text("A* ثنائي الاتجاه", style = MaterialTheme.typography.labelSmall, color = MintAccent)
                    Text("العقد المستكشفة: ${bi.expandedNodes}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                }
            }
        }
        Text("انقر على أي خلية لإضافة/إزالة جدار عائق:", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(210.dp)
                .border(1.dp, WarRoomBorder, RoundedCornerShape(8.dp))
                .pointerInput(preset, walls) {
                    detectTapGestures { offset ->
                        val cw = size.width / LAB_GRID_COLS.toFloat()
                        val ch = size.height / LAB_GRID_ROWS.toFloat()
                        val gx = (offset.x / cw).toInt().coerceIn(0, LAB_GRID_COLS - 1)
                        val gy = (offset.y / ch).toInt().coerceIn(0, LAB_GRID_ROWS - 1)
                        if ((gx == preset.start.x && gy == preset.start.y) || (gx == preset.goal.x && gy == preset.goal.y)) return@detectTapGestures
                        val key = Pathfinding.labCellKey(gx, gy)
                        walls = if (walls.contains(key)) walls - key else walls + key
                    }
                }
        ) {
            val cw = size.width / LAB_GRID_COLS
            val ch = size.height / LAB_GRID_ROWS
            drawRect(Color(0xFF0A1116))
            bi.exploredForward.forEach { c ->
                drawRect(CyanAccent.copy(alpha = 0.25f), Offset(c.x * cw, c.y * ch), Size(cw - 1f, ch - 1f))
            }
            bi.exploredBackward.forEach { c ->
                drawRect(AmberAccent.copy(alpha = 0.25f), Offset(c.x * cw, c.y * ch), Size(cw - 1f, ch - 1f))
            }
            walls.forEach { k ->
                val wx = k % LAB_GRID_COLS
                val wy = k / LAB_GRID_COLS
                drawRect(Color(0xFF475569), Offset(wx * cw, wy * ch), Size(cw - 1f, ch - 1f))
            }
            bi.path.forEach { c ->
                drawRect(MintAccent.copy(alpha = 0.85f), Offset(c.x * cw + cw * 0.2f, c.y * ch + ch * 0.2f), Size(cw * 0.6f, ch * 0.6f))
            }
            bi.meetingCell?.let { m ->
                drawCircle(Color.White, radius = cw * 0.36f, center = Offset((m.x + 0.5f) * cw, (m.y + 0.5f) * ch))
            }
            drawCircle(CyanAccent, radius = cw * 0.42f, center = Offset((preset.start.x + 0.5f) * cw, (preset.start.y + 0.5f) * ch))
            drawCircle(RedAlert, radius = cw * 0.42f, center = Offset((preset.goal.x + 0.5f) * cw, (preset.goal.y + 0.5f) * ch))
        }
    }
}

@Composable
private fun EquationsMatrixTab() {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("كتالوج المعادلات الحتمية", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = CyanAccent)
        TECH_EQUATIONS_CATALOG.forEach { eq ->
            Surface(shape = RoundedCornerShape(8.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(eq.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                        Text(eq.category, style = MaterialTheme.typography.labelSmall, color = AmberAccent)
                    }
                    Text(eq.formula, fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = MintAccent)
                    Text(eq.description, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Text("مصفوفة التحقق المعماري", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
        ARCHITECTURAL_EVIDENCE_MATRIX.forEach { row ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(WarRoomPanel, RoundedCornerShape(6.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text("${row.module}: ${row.pattern}", style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f))
                Text("${row.status} (${row.metric})", style = MaterialTheme.typography.labelSmall, color = MintAccent)
            }
        }
    }
}
