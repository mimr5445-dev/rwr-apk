package com.example.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MilitaryTech
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.ActorPack
import com.example.core.Faction
import com.example.core.UnitCategory
import com.example.ui.canvas.drawMilitaryUnit
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.TextSecondary
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomPanel
import com.example.ui.theme.WarRoomSurface

@Composable
fun UnitsDock(
    isOpen: Boolean,
    actors: List<ActorPack>,
    activeFaction: Faction,
    placingActorId: String?,
    placementScale: Float,
    onToggleOpen: () -> Unit,
    onSelectFaction: (Faction) -> Unit,
    onSelectActorToPlace: (String) -> Unit,
    onPlacementScaleChange: (Float) -> Unit,
    onOpenIdentity: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var category by remember { mutableStateOf(UnitCategory.ALL) }

    if (!isOpen) {
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = WarRoomSurface.copy(alpha = 0.92f),
            modifier = modifier
                .border(1.dp, WarRoomBorder, RoundedCornerShape(12.dp))
                .clickable { onToggleOpen() }
                .testTag("open_units_dock_button")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(Icons.Default.MilitaryTech, contentDescription = "فتح الوحدات", tint = CyanAccent, modifier = Modifier.size(18.dp))
                Text("الوحدات", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    val filtered = remember(actors, category) {
        if (category == UnitCategory.ALL) actors
        else actors.filter { it.ability.category == category }
    }

    Surface(
        modifier = modifier
            .width(276.dp)
            .fillMaxHeight()
            .border(1.dp, WarRoomBorder, RoundedCornerShape(14.dp))
            .testTag("units_dock_panel"),
        shape = RoundedCornerShape(14.dp),
        color = WarRoomSurface.copy(alpha = 0.95f)
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Default.MilitaryTech, contentDescription = null, tint = CyanAccent, modifier = Modifier.size(18.dp))
                    Text("قائمة الوحدات (${actors.size})", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                }
                IconButton(onClick = onToggleOpen, modifier = Modifier.testTag("close_units_dock_button")) {
                    Icon(Icons.Default.Close, contentDescription = "إغلاق الوحدات", tint = TextSecondary)
                }
            }

            // Faction selector
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Faction.entries.forEach { f ->
                    val sel = f == activeFaction
                    FilterChip(
                        selected = sel,
                        onClick = { onSelectFaction(f) },
                        label = { Text(f.labelAr, fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = f.color,
                            selectedLabelColor = OnAccentDark
                        ),
                        modifier = Modifier.weight(1f).testTag("faction_${f.id}_chip")
                    )
                }
            }

            // Category chips
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                listOf(UnitCategory.ALL, UnitCategory.INFANTRY, UnitCategory.ARMOR, UnitCategory.NAVAL, UnitCategory.AIR).forEach { cat ->
                    FilterChip(
                        selected = category == cat,
                        onClick = { category = cat },
                        label = { Text(cat.labelAr, fontSize = 11.sp) }
                    )
                }
            }

            // Placement scale slider
            Column {
                Text(
                    text = "حجم النشر: ${String.format(java.util.Locale.US, "%.1fx", placementScale)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextSecondary
                )
                Slider(
                    value = placementScale,
                    onValueChange = onPlacementScaleChange,
                    valueRange = 0.5f..2.0f,
                    colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = CyanAccent)
                )
            }

            // Unit cards list
            LazyColumn(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                items(filtered, key = { it.id }) { actor ->
                    val isPlacing = actor.id == placingActorId
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (isPlacing) CyanAccent.copy(alpha = 0.16f) else WarRoomPanel,
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, if (isPlacing) CyanAccent else WarRoomBorder.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                            .clickable { onSelectActorToPlace(actor.id) }
                            .testTag("unit_item_${actor.id}")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(modifier = Modifier.size(44.dp), contentAlignment = Alignment.Center) {
                                Canvas(modifier = Modifier.size(42.dp)) {
                                    translate(size.width / 2f, size.height / 2f) {
                                        drawMilitaryUnit(actor.id, activeFaction, size.minDimension * 0.92f)
                                    }
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = actor.label,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isPlacing) CyanAccent else Color.White,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${actor.identity.codeName} · ${actor.ability.shortLabel}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TextSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(
                                onClick = { onOpenIdentity(actor.id) },
                                modifier = Modifier.testTag("identity_${actor.id}_button")
                            ) {
                                Icon(Icons.Default.Badge, contentDescription = "هوية ${actor.label}", tint = AmberAccent, modifier = Modifier.size(20.dp))
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(2.dp))
        }
    }
}
