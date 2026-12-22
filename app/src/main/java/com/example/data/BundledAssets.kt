package com.example.data

import com.example.core.ActorPack
import com.example.core.Domain
import com.example.core.ExplosionProfile
import com.example.core.StrikeMode
import com.example.core.UnitAbilityDef
import com.example.core.UnitCategory
import com.example.core.UnitCombatBehavior
import com.example.core.UnitIdentitySpec
import com.example.core.UnitKind
import com.example.engine.gltf.GltfModel

/**
 * Catalog of REAL free rigged 3D assets bundled with the app (downloaded from
 * public repositories, licenses recorded per asset — see ASSETS.md at repo root
 * and app/src/main/assets/models/ASSET_CREDITS.txt). These are genuine skeletal
 * models (skins/joints/animation clips), not procedural placeholders.
 */
data class BundledAssetEntry(
    val id: String,               // also used as the dynamic ActorPack id
    val labelAr: String,
    val descriptionAr: String,
    val assetPath: String,        // assets/models/...
    val kindHint: String,         // person | vehicle | ship | air
    val domain: Domain = Domain.LAND,
    val license: String,
    val credit: String,
    val sourceUrl: String
)

object BundledAssets {

    val entries: List<BundledAssetEntry> = listOf(
        BundledAssetEntry(
            id = "asset_soldier",
            labelAr = "جندي Three.js المُهيكل (Soldier)",
            descriptionAr = "شخصية عسكرية مُهيكلة كاملة: 49 مفصلاً من سلسلة Mixamo (عمود فقري، ذراعان بخمس أصابع، ساقان) مع حركات Idle وWalk وRun وTPose. أفضل مثال جاهز لاختبار الحركة العسكرية.",
            assetPath = "models/soldier.glb",
            kindHint = "person",
            license = "MIT (Three.js)",
            credit = "Soldier model from three.js examples (MIT License, © three.js authors)",
            sourceUrl = "https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/Soldier.glb"
        ),
        BundledAssetEntry(
            id = "asset_cesium_man",
            labelAr = "شخصية CesiumMan المُهيكلة",
            descriptionAr = "شخصية بشرية مُهيكلة بـ19 مفصلاً وحركة مشي/جري دورية واحدة، مع خامة ملونة. مناسبة لاختبار العظام والجلد (skinning) بسرعة جيدة.",
            assetPath = "models/cesium_man.glb",
            kindHint = "person",
            license = "CC BY 4.0",
            credit = "Cesium Man © 2017 Cesium (CC BY 4.0) — الشعار التجاري لـCesium مستثنى من الترخيص",
            sourceUrl = "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan"
        ),
        BundledAssetEntry(
            id = "asset_rigged_figure",
            labelAr = "شخصية RiggedFigure (نموذج عظام خفيف)",
            descriptionAr = "نفس هيكل الشخصية الـ19 مفصلاً لكن بدون خامة وبمثلثات قليلة جداً — الأفضل لعرض العظام والتلاعب بالمفاصل مفصلاً مفصلاً.",
            assetPath = "models/rigged_figure.glb",
            kindHint = "person",
            license = "CC BY 4.0",
            credit = "Rigged Figure © 2017 Cesium (CC BY 4.0)",
            sourceUrl = "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/RiggedFigure"
        ),
        BundledAssetEntry(
            id = "asset_fox",
            labelAr = "الثعلب المُهيكل (Fox)",
            descriptionAr = "حيوان رباعي كامل العظام: 24 مفصلاً (عمود، رقبة، رأس، أربع أرجل، ذيل) مع ثلاث حركات حقيقية: Survey وWalk وRun. مثال ممتاز على عظام كائنات غير بشرية.",
            assetPath = "models/fox.glb",
            kindHint = "person",
            license = "CC0 للنموذج + CC BY 4.0 للتجسيد والحركة",
            credit = "Fox: النموذج CC0 © PixelMannen، التجسيد والحركة CC BY 4.0 © tomkranis، التحويل إلى glTF © Asobo/@scurest",
            sourceUrl = "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox"
        ),
        BundledAssetEntry(
            id = "asset_milk_truck",
            labelAr = "شاحنة Cesium Milk Truck (آلية بحركة عجلات)",
            descriptionAr = "آلية حقيقية بهيكل عقد (nodes) مستقل وعجلتان دوّارتان بحركة Wheels مدمجة — نقطة بداية لاختبار هيكل الآليات والبرج والإطلاق. استورد دبابات مُهيكلة من المستودعات المذكورة في مكتبة الأصول.",
            assetPath = "models/milk_truck.glb",
            kindHint = "vehicle",
            license = "CC BY 4.0",
            credit = "Cesium Milk Truck © 2017 Cesium (CC BY 4.0)",
            sourceUrl = "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMilkTruck"
        )
    )

    fun entryById(id: String): BundledAssetEntry? = entries.firstOrNull { it.id == id }

    fun actorFor(entry: BundledAssetEntry): ActorPack {
        val isVehicle = entry.kindHint == "vehicle"
        return ActorPack(
            id = entry.id,
            label = entry.labelAr,
            extendsTemplate = if (isVehicle) "_vehicle" else "_person",
            domain = entry.domain,
            kind = if (isVehicle) UnitKind.VEHICLE else UnitKind.PERSON,
            speed = if (isVehicle) 44f else 26f,
            turnRate = if (isVehicle) 2.2f else 7f,
            scale = if (isVehicle) 54f else 38f,
            radius = if (isVehicle) 22f else 14f,
            ability = if (isVehicle) {
                UnitAbilityDef(StrikeMode.SCAN, "إمداد ومسح تكتيكي (نموذج آلية)", "إمداد", UnitCategory.ARMOR, "#d97706", 44f)
            } else {
                UnitAbilityDef(StrikeMode.BULLET, "نيران شخصية مُهيكلة", "نار شخصية", UnitCategory.INFANTRY, "#f59e0b", 18f)
            },
            behavior = if (isVehicle) null else UnitCombatBehavior.INFANTRY_ASSAULT,
            identity = UnitIdentitySpec(
                codeName = entry.id.uppercase(),
                referenceCardAsset = if (isVehicle) "images/ref_vehicles.jpg" else "images/ref_soldier.jpg",
                profileSpec = entry.descriptionAr,
                armamentSpec = "أصل glTF حقيقي مخزّن في: ${entry.assetPath} — استورد أصولاً إضافية من المكتبة واربطها بأصوات وحركة.",
                combatBehaviorSpec = "يُحرَّك في مختبر الأصول الحقيقية (عظام + فيزياء + حركات)، ثم يُوضع على الخريطة كلقطة في مشهد المخرج.",
                impactSpec = "تأثيرات الارتطام والانفجار كما في بقية وحدات الاستوديو، مع صوت ارتطام قابل للربط لكل آلية.",
                explosionProfileId = if (isVehicle) "engineer_breach_clear" else "ak762_impact",
                soundFolder = "imported/${entry.assetPath}/"
            )
        )
    }

    /** Heuristic classification of an imported model by filename + parsed skeleton. */
    fun classifyKind(fileName: String, model: GltfModel?): String {
        val n = fileName.lowercase()
        fun has(vararg tokens: String) = tokens.any { n.contains(it) }
        if (has("tank", "truck", "car", "vehicle", "apc", "ifv", "humvee", "pickup", "armored", "armoured")) return "vehicle"
        if (has("ship", "boat", "carrier", "submarine", "سفينة", "حاملة")) return "ship"
        if (has("heli", "plane", "jet", "aircraft", "drone", "طائرة", "مروحية")) return "air"
        if (has("soldier", "man", "character", "person", "human", "robot", "fox", "animal", "creature", "جندي", "شخصية", "روبوت", "ثعلب")) return "person"
        val joints = model?.totalJoints ?: 0
        return if (joints >= 8) "person" else "vehicle"
    }

    fun makeImportedActor(record: ImportedAssetRecord): ActorPack {
        val (domain, kind, category, template) = when (record.kindHint) {
            "ship" -> Quad(Domain.SEA, UnitKind.SHIP, UnitCategory.NAVAL, "_ship")
            "air" -> Quad(Domain.AIR, UnitKind.AIR, UnitCategory.AIR, "_air")
            "vehicle" -> Quad(Domain.LAND, UnitKind.VEHICLE, UnitCategory.ARMOR, "_vehicle")
            else -> Quad(Domain.LAND, UnitKind.PERSON, UnitCategory.INFANTRY, "_person")
        }
        val isPerson = kind == UnitKind.PERSON
        val clipsText = if (record.clips.isEmpty()) "بلا حركات مدمجة" else record.clips.joinToString("، ")
        return ActorPack(
            id = record.id,
            label = record.displayName,
            extendsTemplate = template,
            domain = domain,
            kind = kind,
            speed = when (kind) {
                UnitKind.PERSON -> 26f
                UnitKind.SHIP -> 30f
                UnitKind.AIR -> 95f
                else -> 44f
            },
            turnRate = when (kind) {
                UnitKind.PERSON -> 7f
                UnitKind.SHIP -> 1.1f
                UnitKind.AIR -> 2.6f
                else -> 2.2f
            },
            scale = when (kind) {
                UnitKind.PERSON -> 38f
                UnitKind.SHIP -> 64f
                UnitKind.AIR -> 54f
                else -> 52f
            },
            radius = when (kind) {
                UnitKind.PERSON -> 14f
                UnitKind.SHIP -> 26f
                UnitKind.AIR -> 23f
                else -> 21f
            },
            ability = UnitAbilityDef(
                mode = if (isPerson) StrikeMode.BULLET else StrikeMode.MISSILE,
                label = if (isPerson) "نيران شخصية مستوردة" else "إطلاق صاروخي لآلية مستوردة",
                shortLabel = if (isPerson) "نار مستوردة" else "صاروخ مستورد",
                category = category,
                accentColorHex = if (isPerson) "#f59e0b" else "#ea580c",
                radius = if (isPerson) 18f else 52f
            ),
            behavior = if (isPerson) UnitCombatBehavior.INFANTRY_ASSAULT else null,
            identity = UnitIdentitySpec(
                codeName = record.id.uppercase().take(18),
                referenceCardAsset = when (kind) {
                    UnitKind.SHIP -> "images/ref_carrier.jpg"
                    UnitKind.AIR -> "images/ref_drone.jpg"
                    UnitKind.PERSON -> "images/ref_soldier.jpg"
                    else -> "images/ref_vehicles.jpg"
                },
                profileSpec = "أصل مستورد من الجهاز: ${record.fileName} — عقد ${record.nodes}، مفاصل/عظام ${record.skeletonJoints}، مثلثات ${record.triangles}، حركات: $clipsText.",
                armamentSpec = "اربط له في مختبر الأصول: صوت حركة/محرك، صوت إطلاق ناري، صوت إطلاق صاروخ، وصوت ارتطام — من الأصوات المدمجة أو ملفاتك المستوردة.",
                combatBehaviorSpec = "حرّكه واختبر عظامه وفيزياءه في مختبر الأصول الحقيقية، ثم ضعه على الخريطة وأضفه كلقطة في فيلم المخرج.",
                impactSpec = "انفجار/ارتطام حسب ملف الانفجار المرتبط بنوعه، مع صوت ارتطام مخصص قابل للاستيراد.",
                explosionProfileId = when (kind) {
                    UnitKind.SHIP -> "carrier_water_detonation"
                    UnitKind.AIR -> "vulcan_he_frag"
                    UnitKind.PERSON -> "ak762_impact"
                    else -> "engineer_breach_clear"
                },
                soundFolder = "imported/${record.fileName}/"
            )
        )
    }

    private data class Quad<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
}
