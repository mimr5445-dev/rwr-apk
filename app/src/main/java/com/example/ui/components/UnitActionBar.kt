package com.example.ui.components

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.GpsFixed
import androidx.compose.material.icons.filled.Remove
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.core.ActorPack
import com.example.core.EntityState
import com.example.core.StrikeLockPhase
import com.example.core.parseHexColor
import com.example.ui.theme.AmberAccent
import com.example.ui.theme.CyanAccent
import com.example.ui.theme.OnAccentDark
import com.example.ui.theme.RedAlert
import com.example.ui.theme.WarRoomBorder
import com.example.ui.theme.WarRoomSurface

@Composable
fun UnitActionBar(
    entity: EntityState,
    actor: ActorPack,
    isArmed: Boolean,
    lockPhase: StrikeLockPhase,
    onToggleArm: () -> Unit,
    onOpenIdentity: () -> Unit,
    onScaleDown: () -> Unit,
    onScaleUp: () -> Unit,
    onDelete: () -> Unit,
    onDeselect: () -> Unit,
    modifier: Modifier = Modifier
) {
    val accent = parseHexColor(actor.ability.accentColorHex, AmberAccent)

    Surface(
        modifier = modifier
            .border(1.2.dp, if (isArmed) RedAlert else WarRoomBorder, RoundedCornerShape(14.dp))
            .testTag("unit_action_bar"),
        shape = RoundedCornerShape(14.dp),
        color = WarRoomSurface.copy(alpha = 0.95f)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(
                text = actor.identity.codeName,
                color = entity.faction.color,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(horizontal = 6.dp)
            )

            Button(
                onClick = onToggleArm,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isArmed) RedAlert else accent,
                    contentColor = if (isArmed) Color.White else OnAccentDark
                ),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.testTag("arm_ability_button")
            ) {
                Icon(Icons.Default.GpsFixed, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.size(4.dp))
                Text(
                    text = if (isArmed) "إلغاء التسليح" else actor.ability.shortLabel,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1
                )
            }

            if (isArmed && lockPhase != StrikeLockPhase.IDLE) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = (if (lockPhase == StrikeLockPhase.LOCKED) RedAlert else AmberAccent).copy(alpha = 0.22f)
                ) {
                    Text(
                        text = if (lockPhase == StrikeLockPhase.LOCKED) "مقفول" else "تثبيت",
                        color = if (lockPhase == StrikeLockPhase.LOCKED) RedAlert else AmberAccent,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }
            }

            IconButton(onClick = onOpenIdentity, modifier = Modifier.testTag("selected_identity_button")) {
                Icon(Icons.Default.Badge, contentDescription = "بطاقة هوية الوحدة", tint = CyanAccent)
            }
            IconButton(onClick = onScaleDown, modifier = Modifier.testTag("scale_down_button")) {
                Icon(Icons.Default.Remove, contentDescription = "تصغير الوحدة", tint = Color.White)
            }
            Text(
                text = String.format(java.util.Locale.US, "%.1fx", entity.scaleMul),
                style = MaterialTheme.typography.labelSmall,
                color = CyanAccent,
                fontWeight = FontWeight.Bold
            )
            IconButton(onClick = onScaleUp, modifier = Modifier.testTag("scale_up_button")) {
                Icon(Icons.Default.Add, contentDescription = "تكبير الوحدة", tint = Color.White)
            }
            IconButton(onClick = onDelete, modifier = Modifier.testTag("delete_unit_button")) {
                Icon(Icons.Default.Delete, contentDescription = "حذف الوحدة", tint = RedAlert)
            }
            IconButton(onClick = onDeselect, modifier = Modifier.testTag("deselect_unit_button")) {
                Icon(Icons.Default.Close, contentDescription = "إلغاء التحديد", tint = Color.White)
            }
        }
    }
}
