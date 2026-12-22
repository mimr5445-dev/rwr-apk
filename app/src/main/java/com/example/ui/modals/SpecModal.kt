package com.example.ui.modals

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.MapPack
import com.example.data.StudioContent
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.MintAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun SpecModal(
    activeMap: MapPack,
    onDismiss: () -> Unit,
    onCopiedToast: (String) -> Unit
) {
    val context = LocalContext.current

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 700.dp)
                .fillMaxWidth(0.94f)
                .border(1.5.dp, WarRoomBorder, RoundedCornerShape(16.dp))
                .testTag("spec_modal"),
            shape = RoundedCornerShape(16.dp),
            color = WarRoomSurface
        ) {
            Column(
                modifier = Modifier
                    .padding(16.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("دليل مواصفات YAML DSL v0.2", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("الأوامر المدعومة والمراسي النشطة للخريطة الحالية", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.testTag("close_spec_modal")) {
                        Icon(Icons.Default.Close, contentDescription = "إغلاق")
                    }
                }

                Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = """
                        meta:
                          title: "اسم السيناريو"
                          map: ${activeMap.id}
                          duration_hint: 18s

                        timeline:
                          - at: "0s"
                            camera: { focus: ${activeMap.anchors.keys.firstOrNull() ?: "{ x: 600, y: 400 }"}, zoom: 1.2, duration: "1s" }
                            caption: { text: "وصف المرحلة" }
                            spawn:
                              - { id: u1, actor: nimitz_carrier, at: ${activeMap.anchors.keys.firstOrNull() ?: "{ x: 400, y: 400 }"}, faction: blue }
                          - at: "2s"
                            move: { entity: u1, to: ${activeMap.anchors.keys.lastOrNull() ?: "{ x: 800, y: 400 }"} }
                            strike: { attacker: u1, mode: airstrike, to: { x: 820, y: 360 }, radius: 68 }
                          - after: u1.arrived
                            sound: alert_ping
                            pulse: { at: u1, color: "#22c55e", radius: 60 }
                        """.trimIndent(),
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        color = Color(0xFFC7F0F7),
                        modifier = Modifier.padding(12.dp)
                    )
                }

                Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("مراسي الخريطة النشطة (${activeMap.anchors.size})", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
                        activeMap.anchors.values.forEach { a ->
                            Text("• ${a.id} — ${a.label} (${a.x.toInt()}, ${a.y.toInt()})", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        }
                        if (activeMap.zones.isNotEmpty()) {
                            Spacer(Modifier.height(6.dp))
                            Text("المناطق (${activeMap.zones.size})", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = MintAccent)
                            activeMap.zones.values.forEach { z ->
                                Text("• ${z.id} — ${z.label}", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            }
                        }
                    }
                }

                Surface(shape = RoundedCornerShape(10.dp), color = WarRoomPanel, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("الوحدات المتاحة (${StudioContent.actors.size})", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = CyanAccent)
                        Text(StudioContent.actors.keys.joinToString(" · "), fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = Color.White)
                    }
                }

                Button(
                    onClick = {
                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText("CATALOG.md", StudioContent.generateCatalogMarkdown()))
                        onCopiedToast("تم نسخ CATALOG.md إلى الحافظة")
                    },
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("copy_catalog_button"),
                    colors = ButtonDefaults.buttonColors(containerColor = CyanAccent, contentColor = OnAccentDark)
                ) {
                    Icon(Icons.Default.ContentCopy, contentDescription = null)
                    Spacer(Modifier.size(8.dp))
                    Text("نسخ CATALOG.md الكامل", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
