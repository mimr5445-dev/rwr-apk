package com.example.ui.modals

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.filled.ViewInAr
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.ActorPack
import com.example.data.AssetBitmapCache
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
fun UnitIdentityModal(
    actor: ActorPack,
    onDismiss: () -> Unit,
    onOpenShowcase: (String) -> Unit
) {
    val context = LocalContext.current
    var refBitmap by remember(actor.id) { mutableStateOf<ImageBitmap?>(null) }
    val profile = StudioContent.explosionProfiles[actor.identity.explosionProfileId]

    LaunchedEffect(actor.identity.referenceCardAsset) {
        refBitmap = AssetBitmapCache.load(context, actor.identity.referenceCardAsset)
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 680.dp)
                .fillMaxWidth(0.94f)
                .border(1.5.dp, WarRoomBorder, RoundedCornerShape(16.dp))
                .testTag("unit_identity_modal"),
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(actor.label, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("${actor.identity.codeName} · ${actor.domain.name} · ${actor.ability.label}", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.testTag("close_identity_modal")) {
                        Icon(Icons.Default.Close, contentDescription = "إغلاق")
                    }
                }

                // Reference card image
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(190.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF0A1116))
                        .border(1.dp, WarRoomBorder.copy(alpha = 0.6f), RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    if (refBitmap != null) {
                        Image(
                            bitmap = refBitmap!!,
                            contentDescription = actor.label,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(190.dp)
                        )
                    } else {
                        Text("جاري تحميل البطاقة المرجعية...", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    }
                }

                // 4 spec cards
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecTile("الهيئة والبنية", actor.identity.profileSpec, CyanAccent, Modifier.weight(1f))
                    SpecTile("التسليح", actor.identity.armamentSpec, AmberAccent, Modifier.weight(1f))
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecTile("السلوك القتالي", actor.identity.combatBehaviorSpec, MintAccent, Modifier.weight(1f))
                    SpecTile("أثر الاصطدام", actor.identity.impactSpec, Color(0xFFF97316), Modifier.weight(1f))
                }

                // Linked explosion profile stats
                if (profile != null) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = WarRoomPanel,
                        modifier = Modifier.fillMaxWidth().border(1.dp, WarRoomBorder.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("ملف الانفجار المرتبط: ${profile.label}", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = AmberAccent)
                            Text(
                                text = "المدى الأساسي: ${profile.baseRadius.toInt()} · موجات الصدمة: ${profile.shockwaveRings} · الشظايا: ${profile.shrapnelRayCount} · الشرر: ${profile.sparkCount} · حفرة: ${if (profile.leavesCrater) "نعم" else "لا"}",
                                style = MaterialTheme.typography.labelSmall,
                                color = TextSecondary
                            )
                            Text("مجلد الصوت: ${actor.identity.soundFolder}", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                        }
                    }
                }

                Button(
                    onClick = { onOpenShowcase(actor.id) },
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("open_showcase_from_identity"),
                    colors = ButtonDefaults.buttonColors(containerColor = AmberAccent, contentColor = OnAccentDark)
                ) {
                    Icon(Icons.Default.ViewInAr, contentDescription = null)
                    Spacer(Modifier.size(8.dp))
                    Text("معاينة تفاعلية متعددة الزوايا", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun SpecTile(title: String, body: String, accent: Color, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.border(1.dp, accent.copy(alpha = 0.3f), RoundedCornerShape(10.dp)),
        shape = RoundedCornerShape(10.dp),
        color = WarRoomPanel
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = accent)
            Text(body, style = MaterialTheme.typography.bodySmall, color = Color.White)
        }
    }
}
