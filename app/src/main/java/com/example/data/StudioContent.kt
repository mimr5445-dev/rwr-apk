package com.example.data

import com.example.core.ActorPack
import com.example.core.ActorTemplate
import com.example.core.Domain
import com.example.core.ExplosionProfile
import com.example.core.MapAnchor
import com.example.core.MapPack
import com.example.core.MapZoneDef
import com.example.core.Point
import com.example.core.StrikeMode
import com.example.core.UnitAbilityDef
import com.example.core.UnitCategory
import com.example.core.UnitCombatBehavior
import com.example.core.UnitIdentitySpec
import com.example.core.UnitKind

const val WORLD_LIVE_MAP_ID = "world_live"

object StudioContent {

    val templates: Map<String, ActorTemplate> = mapOf(
        "_person" to ActorTemplate(Domain.LAND, UnitKind.PERSON, 24f, 7.0f, 36f, 14f),
        "_vehicle" to ActorTemplate(Domain.LAND, UnitKind.VEHICLE, 44f, 2.2f, 46f, 20f),
        "_ship" to ActorTemplate(Domain.SEA, UnitKind.SHIP, 32f, 1.1f, 62f, 24f),
        "_carrier" to ActorTemplate(Domain.SEA, UnitKind.SHIP, 22f, 0.75f, 98f, 38f),
        "_sub" to ActorTemplate(Domain.SEA, UnitKind.SHIP, 28f, 1.3f, 62f, 22f),
        "_air" to ActorTemplate(Domain.AIR, UnitKind.AIR, 105f, 2.6f, 54f, 23f),
        "_heli" to ActorTemplate(Domain.AIR, UnitKind.AIR, 72f, 3.0f, 52f, 22f),
        "_building" to ActorTemplate(Domain.LAND, UnitKind.BUILDING, 0f, 0.0f, 60f, 26f)
    )

    val explosionProfiles: Map<String, ExplosionProfile> = mapOf(
        "ak762_impact" to ExplosionProfile(
            "ak762_impact", "أثر إصابة 7.62×39 مم", "ballistic_kinetic",
            12f, 0, false, 8, 4, 14, false,
            "#fef08a", "#f59e0b", "#fde047", "#64748b"
        ),
        "hmg127_ballistic_spray" to ExplosionProfile(
            "hmg127_ballistic_spray", "رشق باليستي 12.7×108 مم", "heavy_ballistic_spray",
            22f, 1, false, 12, 10, 24, false,
            "#fde68a", "#ea580c", "#fbbf24", "#475569"
        ),
        "carrier_water_detonation" to ExplosionProfile(
            "carrier_water_detonation", "تفجير تكتيكي مع موجات مائية (CVN-68)", "tactical_water_detonation",
            44f, 3, true, 16, 14, 28, true,
            "#e0f2fe", "#38bdf8", "#f8fafc", "#334155"
        ),
        "vulcan_he_frag" to ExplosionProfile(
            "vulcan_he_frag", "انفجار شديد التشظي (KD-12)", "he_fragmentation_aoe",
            54f, 4, false, 24, 16, 34, true,
            "#fef3c7", "#f97316", "#fdba74", "#1e293b"
        ),
        "patriot_air_intercept" to ExplosionProfile(
            "patriot_air_intercept", "اعتراض جوي متفجر (MIM-104)", "he_fragmentation_aoe",
            42f, 3, false, 20, 10, 30, false,
            "#e0f2fe", "#38bdf8", "#bae6fd", "#94a3b8"
        ),
        "himars_gmlrs_strike" to ExplosionProfile(
            "himars_gmlrs_strike", "ضربة صاروخية موجهة (GMLRS)", "he_fragmentation_aoe",
            60f, 4, false, 26, 18, 38, true,
            "#fef3c7", "#ea580c", "#fde047", "#1e293b"
        ),
        "cram_20mm_burst" to ExplosionProfile(
            "cram_20mm_burst", "رشق دفاع قريب 20 مم (C-RAM)", "heavy_ballistic_spray",
            24f, 2, false, 14, 8, 26, false,
            "#fef08a", "#38bdf8", "#fde047", "#475569"
        ),
        "engineer_breach_clear" to ExplosionProfile(
            "engineer_breach_clear", "إزالة عوائق وهندسة ميدان (HET / D9)", "ballistic_kinetic",
            18f, 1, false, 8, 12, 12, false,
            "#fde68a", "#d97706", "#fbbf24", "#78716c"
        )
    )

    val actors: Map<String, ActorPack> = linkedMapOf(
        "vulcan_drone" to ActorPack(
            id = "vulcan_drone",
            label = "مسيّرة انقضاضية KD-12 فولكان",
            extendsTemplate = "_air",
            domain = Domain.AIR,
            kind = UnitKind.AIR,
            speed = 105f, turnRate = 2.8f, scale = 54f, radius = 23f,
            ability = UnitAbilityDef(StrikeMode.AIRSTRIKE, "انقضاض متشظٍ (تدمير ذاتي)", "انقضاض KD-12", UnitCategory.AIR, "#f97316", 68f),
            behavior = UnitCombatBehavior.KAMIKAZE,
            identity = UnitIdentitySpec(
                codeName = "KD-12",
                referenceCardAsset = "images/ref_drone.jpg",
                profileSpec = "بدن مخفي بأجنحة عالية وذيل على شكل V، قبة مستشعر بصري/حراري أمامية، ومروحة دفع خلفية.",
                armamentSpec = "رأس حربي شديد الانفجار متشظٍ داخلي مع صاعق تصادمي أمامي.",
                combatBehaviorSpec = "تحليق ثابت ثم انقضاض حاد بميلان المقدمة للأسفل وتدمير ذاتي لحظة الاصطدام بالهدف.",
                impactSpec = "انفجار شديد الانفجار متشظٍ بحلقات دمار متحدة المركز وأكثر من 20 شعاع شظايا قطرياً.",
                explosionProfileId = "vulcan_he_frag",
                soundFolder = "content/sounds/units/vulcan_drone/"
            )
        ),
        "yemeni_combatant" to ActorPack(
            id = "yemeni_combatant",
            label = "مقاتل يمني (YEM-07)",
            extendsTemplate = "_person",
            domain = Domain.LAND,
            kind = UnitKind.PERSON,
            speed = 24f, turnRate = 7f, scale = 36f, radius = 14f,
            ability = UnitAbilityDef(StrikeMode.BULLET, "إطلاق 7.62×39 مم", "AK 7.62", UnitCategory.INFANTRY, "#f59e0b", 18f),
            behavior = UnitCombatBehavior.INFANTRY_ASSAULT,
            identity = UnitIdentitySpec(
                codeName = "YEM-07",
                referenceCardAsset = "images/ref_soldier.jpg",
                profileSpec = "عمامة تقليدية، ثوب، جعبة صدرية للمخازن، جنبية تقليدية، وبندقية كلاشينكوف.",
                armamentSpec = "بندقية هجومية طراز AK بأخمص خشبي ومخزن منحنٍ عيار 7.62×39 مم.",
                combatBehaviorSpec = "وضع اشتباك منخفض مع ارتداد السبطانة وقذف فوارغ النحاس أثناء الرمي.",
                impactSpec = "مسار 7.62 مم ينتهي بوميض حركي وتناثر شظايا دقيقة دون حفر انفجارية.",
                explosionProfileId = "ak762_impact",
                soundFolder = "content/sounds/units/yemeni_combatant/"
            )
        ),
        "nimitz_carrier" to ActorPack(
            id = "nimitz_carrier",
            label = "حاملة طائرات نيميتز (CVN-68)",
            extendsTemplate = "_carrier",
            domain = Domain.SEA,
            kind = UnitKind.SHIP,
            speed = 22f, turnRate = 0.75f, scale = 98f, radius = 38f,
            ability = UnitAbilityDef(StrikeMode.AIRSTRIKE, "إقلاع مقاتلة F/A-18", "طلعة F/A-18", UnitCategory.NAVAL, "#38bdf8", 62f),
            behavior = UnitCombatBehavior.CARRIER_SORTIE,
            identity = UnitIdentitySpec(
                codeName = "CVN-68",
                referenceCardAsset = "images/ref_carrier.jpg",
                profileSpec = "مدرج طيران مائل بعلامات الإقلاع الصفراء، جزيرة قيادة جانبية، مصاعد طائرات، ورادار دوار.",
                armamentSpec = "مقلاع بخاري لإطلاق مقاتلات F/A-18 Hornet مع درع صد العادم ومنظومة إطلاق صواريخ سطح-جو.",
                combatBehaviorSpec = "وميض بخار من المقلاع الأمامي مع إقلاع مقاتلة F/A-18 تحلق في قوس جوي نحو الهدف.",
                impactSpec = "انفجار تكتيكي أبيض-سماوي مع موجات صدمية مائية وعمود رذاذ في البحر أو ضربة دقيقة على اليابسة.",
                explosionProfileId = "carrier_water_detonation",
                soundFolder = "content/sounds/units/nimitz_carrier/"
            )
        ),
        "patriot_sam" to ActorPack(
            id = "patriot_sam",
            label = "منظومة باتريوت للدفاع الجوي (MIM-104)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 30f, turnRate = 1.5f, scale = 58f, radius = 24f,
            ability = UnitAbilityDef(StrikeMode.INTERCEPTOR, "إطلاق صاروخ اعتراض جوي", "PAC-3 اعتراض", UnitCategory.ARMOR, "#38bdf8", 46f),
            identity = UnitIdentitySpec(
                codeName = "MIM-104",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "شاحنة قاطرة ثقيلة HEMTT صحراوية مع مقطورة إطلاق رباعية الأنابيب M903 بزاوية رفع تكتيكية.",
                armamentSpec = "4 حاويات إطلاق صواريخ اعتراضية PAC-3 موجهة بالرادار لاعتراض الأهداف الجوية والباليستية.",
                combatBehaviorSpec = "انطلاق صاروخ اعتراضي سماوي المسار مع وميض إطلاق سريع وذيل دخاني أبيض رفيع.",
                impactSpec = "اعتراض جوي متفجر يطلق 3 موجات صدمة زرقاء وشظايا ضوئية في السماء.",
                explosionProfileId = "patriot_air_intercept",
                soundFolder = "content/sounds/units/patriot_sam/"
            )
        ),
        "himars_mlrs" to ActorPack(
            id = "himars_mlrs",
            label = "راجمة الصواريخ هيمارس (M142)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 38f, turnRate = 1.9f, scale = 52f, radius = 22f,
            ability = UnitAbilityDef(StrikeMode.MISSILE, "ضربة صاروخية موجهة GMLRS", "رشقة GMLRS", UnitCategory.ARMOR, "#ea580c", 68f),
            identity = UnitIdentitySpec(
                codeName = "M142-HIMARS",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "شاحنة تكتيكية سداسية الدفع FMTV مدرعة الكابينة بلون صحراوي مع حاضن إطلاق خلفي دوار.",
                armamentSpec = "حاضن سداسي لإطلاق صواريخ GMLRS عالية الدقة بعيدة المدى برأس حربي متشظٍ.",
                combatBehaviorSpec = "إطلاق صاروخ قوسي بعيد المدى مع إضاءة أرضية برتقالية تحت المسار وسحابة عادم كثيفة.",
                impactSpec = "انفجار GMLRS شديد التشظي يولّد 4 موجات صدمة متتالية وحفرة ميدانية.",
                explosionProfileId = "himars_gmlrs_strike",
                soundFolder = "content/sounds/units/himars_mlrs/"
            )
        ),
        "cram_phalanx" to ActorPack(
            id = "cram_phalanx",
            label = "منظومة الدفاع القريب C-RAM Phalanx",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 31f, turnRate = 1.7f, scale = 56f, radius = 23f,
            ability = UnitAbilityDef(StrikeMode.BULLET, "رشق دفاع قريب 20 مم سريع", "Phalanx 20mm", UnitCategory.ARMOR, "#38bdf8", 36f),
            identity = UnitIdentitySpec(
                codeName = "C-RAM",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "شاحنة HEMTT ثمانية الدفع تحمل قبة رادارية بيضاء مميزة ومدفع فولكان دوّار سداسي السبطانات.",
                armamentSpec = "مدفع دوّار 20 مم M61A1 Phalanx بمعدل رمي فائق لاعتراض القذائف والطائرات المسيرة.",
                combatBehaviorSpec = "إطلاق رشقة متسارعة من 8 قذائف مضيئة متتالية مع ارتداد السبطانة ووميض أزرق-ذهبي.",
                impactSpec = "انفجار جوي متشظٍ عالي الكثافة لـ 20 مم يمزق الأهداف المقتربة.",
                explosionProfileId = "cram_20mm_burst",
                soundFolder = "content/sounds/units/cram_phalanx/"
            )
        ),
        "oshkosh_jltv" to ActorPack(
            id = "oshkosh_jltv",
            label = "مدرعة أوشكوش التكتيكية (JLTV)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 46f, turnRate = 2.4f, scale = 46f, radius = 19f,
            ability = UnitAbilityDef(StrikeMode.BULLET, "نيران منصة RWS 12.7 مم", "CROWS 12.7", UnitCategory.ARMOR, "#f59e0b", 26f),
            identity = UnitIdentitySpec(
                codeName = "JLTV-4X4",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "مركبة تكتيكية خفيفة مدرعة 4×4 بهيكل مائل مقاوم للألغام وزجاج أمامي مقسوم.",
                armamentSpec = "منصة أسلحة موجهة عن بعد CROWS برشاش 12.7 مم M2 مع أجهزة رصد حراري.",
                combatBehaviorSpec = "حركة رشيقة وسريعة على التضاريس الصحراوية مع ارتداد البرج وإثارة غبار خفيف.",
                impactSpec = "رشق باليستي دقيق 12.7 مم يثقب الدروع الخفيفة ويثير شظايا.",
                explosionProfileId = "hmg127_ballistic_spray",
                soundFolder = "content/sounds/units/oshkosh_jltv/"
            )
        ),
        "hmmwv_humvee" to ActorPack(
            id = "hmmwv_humvee",
            label = "عربة همفي التكتيكية (M1151)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 50f, turnRate = 2.6f, scale = 42f, radius = 18f,
            ability = UnitAbilityDef(StrikeMode.BULLET, "نيران برج تكتيكي 7.62 مم", "M240 7.62", UnitCategory.ARMOR, "#eab308", 22f),
            identity = UnitIdentitySpec(
                codeName = "M1151-HMMWV",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "عربة استطلاع ونقل تكتيكية 4×4 منخفضة المقطع مع سقف مائل وبرج حراسة محمي.",
                armamentSpec = "رشاش متوسط 7.62 مم M240B على حلقة سقف مدرعة مع هوائيات اتصال مزدوجة.",
                combatBehaviorSpec = "انطلاقة عالية المناورة للاستطلاع السريع مع رشقات تغطية مستمرة وغبار صحراوي.",
                impactSpec = "إصابات باليستية مركزة 7.62 مم لتطهير المواقع الخفيفة.",
                explosionProfileId = "ak762_impact",
                soundFolder = "content/sounds/units/hmmwv_humvee/"
            )
        ),
        "technical_pickup" to ActorPack(
            id = "technical_pickup",
            label = "عربة بيك أب هيلوكس (70-Series)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 48f, turnRate = 2.5f, scale = 48f, radius = 20f,
            ability = UnitAbilityDef(StrikeMode.BULLET, "رشق ثقيل 12.7 مم", "DShK 12.7", UnitCategory.ARMOR, "#ea580c", 28f),
            behavior = UnitCombatBehavior.TECHNICAL_GUNTRUCK,
            identity = UnitIdentitySpec(
                codeName = "TECH-70",
                referenceCardAsset = "images/ref_pickup.jpg",
                profileSpec = "بيك أب دفع رباعي فئة 70 بصندوق خلفي مكشوف، مقاتلون في الصندوق، وزجاج أمامي مميز.",
                armamentSpec = "رشاش ثقيل 12.7 مم (DShK/NSV) على قاعدة دوارة 360° مع شريط ذخيرة 12.7×108 مم وصناديق ذخيرة.",
                combatBehaviorSpec = "دوران البرج نحو الهدف مع ارتداد السبطانة، سحابة دخان بارود، وإثارة غبار صحراوي عند التحرك.",
                impactSpec = "رشق باليستي 12.7 مم يسبب تناثر شظايا وكتل خرسانية باتجاه الهدف.",
                explosionProfileId = "hmg127_ballistic_spray",
                soundFolder = "content/sounds/units/technical_pickup/"
            )
        ),
        "het_dozer" to ActorPack(
            id = "het_dozer",
            label = "ناقلة ثقيلة وجرافة مدرعة (HET & D9)",
            extendsTemplate = "_vehicle",
            domain = Domain.LAND,
            kind = UnitKind.VEHICLE,
            speed = 22f, turnRate = 1.1f, scale = 66f, radius = 28f,
            ability = UnitAbilityDef(StrikeMode.SCAN, "فتح ثغرات وهندسة ميدان", "هندسة وفتح", UnitCategory.ARMOR, "#d97706", 72f),
            identity = UnitIdentitySpec(
                codeName = "M1070-D9",
                referenceCardAsset = "images/ref_vehicles.jpg",
                profileSpec = "شاحنة نقل دبابات ثقيلة M1070 HET 8×8 مع مقطورة منخفضة تحمل جرافة D9 مجنزرة مدرعة بشفرة أمامية.",
                armamentSpec = "معدات هندسة قتالية وشفرة تجريف فولاذية مدعمة لفتح الممرات وتطهير العوائق اللوجستية.",
                combatBehaviorSpec = "حركة ثقيلة بطيئة تُطلق نبضة مسح وتأمين هندسي مع دخان عادم داكن وتوهج محرك ثقيل.",
                impactSpec = "نبضة تطهير هندسي تزيل العوائق الميدانية وتكشف المحاور الآمنة.",
                explosionProfileId = "engineer_breach_clear",
                soundFolder = "content/sounds/units/het_dozer/"
            )
        )
    )

    val maps: Map<String, MapPack> by lazy {
        linkedMapOf(
            WORLD_LIVE_MAP_ID to buildWorldWarRoomMap(),
            "geopolitics_strait" to buildStraitMap(),
            "tactical_valley" to buildValleyMap(),
            "eu_amber_corridor" to buildEuAmberCorridorMap(),
            "arctic_energy_cmd" to buildArcticEnergyCmdMap(),
            "night_ops_globe" to buildNightOpsGlobeMap()
        )
    }

    private fun buildWorldWarRoomMap(): MapPack {
        val width = 1600f
        val height = 900f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }

        // Approximate oceans & strategic maritime lanes for smooth naval navigation
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                val inPacificWest = wx < 180f && wy > 180f
                val inPacificEast = wx > 1420f && wy > 220f
                val inAtlantic = wx in 420f..680f && wy > 250f
                val inSouthOcean = wy > 740f
                val inIndian = wx in 920f..1250f && wy > 460f
                val inMed = wx in 700f..930f && wy in 295f..355f
                val inRedSea = wx in 870f..955f && wy in 355f..475f
                val inSuez = wx in 865f..895f && wy in 340f..375f
                if (inSuez) {
                    navGrid[y * cols + x] = 3
                } else if (inPacificWest || inPacificEast || inAtlantic || inSouthOcean || inIndian || inMed || inRedSea) {
                    navGrid[y * cols + x] = 1
                }
            }
        }
        return MapPack(
            id = WORLD_LIVE_MAP_ID,
            title = "خريطة العالم التفاعلية (غرفة العمليات)",
            kind = "geopolitical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            bgAssetPath = "images/map_world_war_room.jpg",
            vectorMapStyle = "world_fallback",
            unitScaleMultiplier = 0.62f,
            isWorldLevel = true,
            anchors = linkedMapOf(
                "red_sea" to MapAnchor("red_sea", 910f, 415f, "البحر الأحمر"),
                "arabian_sea" to MapAnchor("arabian_sea", 980f, 485f, "بحر العرب"),
                "mediterranean" to MapAnchor("mediterranean", 815f, 325f, "البحر المتوسط"),
                "riyadh" to MapAnchor("riyadh", 965f, 395f, "الرياض"),
                "cairo" to MapAnchor("cairo", 870f, 355f, "القاهرة"),
                "europe_cmd" to MapAnchor("europe_cmd", 760f, 240f, "قيادة أوروبا"),
                "atlantic_hub" to MapAnchor("atlantic_hub", 560f, 390f, "المحيط الأطلسي"),
                "east_asia" to MapAnchor("east_asia", 1260f, 340f, "شرق آسيا")
            ),
            zones = linkedMapOf(
                "mideast_theater" to MapZoneDef(
                    "mideast_theater", "مسرح الشرق الأوسط",
                    listOf(Point(820f, 290f), Point(1060f, 290f), Point(1060f, 520f), Point(820f, 520f))
                )
            )
        )
    }

    private fun buildStraitMap(): MapPack {
        val width = 1200f
        val height = 800f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                val inWestSea = wx < 420f && wy > 320f
                val inStrait = wx in 380f..820f && wy > 460f && wy < 640f
                val inEastSea = wx > 780f && wy > 250f
                if (inWestSea || inStrait || inEastSea) navGrid[y * cols + x] = 1
            }
        }
        return MapPack(
            id = "geopolitics_strait",
            title = "خريطة سياسية: المضيق البحري",
            kind = "geopolitical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            vectorMapStyle = "strait",
            unitScaleMultiplier = 0.72f,
            anchors = linkedMapOf(
                "capital_north" to MapAnchor("capital_north", 180f, 200f, "العاصمة"),
                "peninsula_center" to MapAnchor("peninsula_center", 560f, 280f, "وسط الجزيرة"),
                "coast_point_1" to MapAnchor("coast_point_1", 580f, 420f, "نقطة المراقبة"),
                "port_south" to MapAnchor("port_south", 180f, 540f, "الميناء الغربي"),
                "strait_gate" to MapAnchor("strait_gate", 600f, 550f, "بوابة المضيق"),
                "port_east" to MapAnchor("port_east", 1020f, 420f, "الميناء الشرقي")
            ),
            zones = linkedMapOf(
                "corridor_south" to MapZoneDef(
                    "corridor_south", "ممر المضيق",
                    listOf(Point(400f, 470f), Point(800f, 470f), Point(800f, 635f), Point(400f, 635f))
                ),
                "north_sector" to MapZoneDef(
                    "north_sector", "الإقليم الشمالي",
                    listOf(
                        Point(260f, 40f), Point(630f, 40f), Point(615f, 450f),
                        Point(425f, 450f), Point(425f, 310f), Point(280f, 310f)
                    )
                )
            )
        )
    }

    private fun buildValleyMap(): MapPack {
        val width = 1200f
        val height = 800f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                val isRiver = wx in 540f..640f
                val isBridge = wy in 350f..430f
                if (isRiver && !isBridge) navGrid[y * cols + x] = 1
                if (wx in 760f..860f && wy in 100f..280f) navGrid[y * cols + x] = 2
            }
        }
        return MapPack(
            id = "tactical_valley",
            title = "خريطة ميدان: الوادي والجسر",
            kind = "tactical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            vectorMapStyle = "valley",
            unitScaleMultiplier = 1.0f,
            anchors = linkedMapOf(
                "base_blue" to MapAnchor("base_blue", 180f, 400f, "القاعدة الغربية"),
                "bridge_mid" to MapAnchor("bridge_mid", 590f, 390f, "الجسر الأوسط"),
                "outpost_site" to MapAnchor("outpost_site", 450f, 230f, "موقع الإمداد"),
                "hill_east" to MapAnchor("hill_east", 980f, 490f, "المرتفع الشرقي"),
                "north_flank" to MapAnchor("north_flank", 950f, 170f, "الجناح الشمالي")
            ),
            zones = linkedMapOf(
                "east_sector" to MapZoneDef(
                    "east_sector", "القطاع الشرقي",
                    listOf(Point(660f, 60f), Point(1140f, 60f), Point(1140f, 740f), Point(660f, 740f))
                )
            )
        )
    }

    private fun buildEuAmberCorridorMap(): MapPack {
        val width = 1440f
        val height = 880f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                if (wx < 310f && wy < 290f && wx + wy * 0.85f < 445f) {
                    navGrid[y * cols + x] = 1
                }
            }
        }
        return MapPack(
            id = "eu_amber_corridor",
            title = "الممر اللوجستي الأوروبي (أوروبا الوسطى)",
            kind = "tactical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            bgAssetPath = "images/map_eu_amber.jpg",
            unitScaleMultiplier = 0.92f,
            anchors = linkedMapOf(
                "west_hub" to MapAnchor("west_hub", 265f, 422f, "المحور الغربي"),
                "benelux_node" to MapAnchor("benelux_node", 420f, 265f, "محور الشمال الغربي"),
                "north_coast" to MapAnchor("north_coast", 458f, 120f, "الميناء الشمالي"),
                "central_crossing" to MapAnchor("central_crossing", 642f, 472f, "العقدة المركزية"),
                "bavaria_node" to MapAnchor("bavaria_node", 862f, 520f, "القطاع الجنوبي"),
                "east_terminal" to MapAnchor("east_terminal", 1178f, 496f, "المحطة الشرقية"),
                "north_sea" to MapAnchor("north_sea", 120f, 110f, "بحر الشمال")
            ),
            zones = linkedMapOf(
                "amber_corridor" to MapZoneDef(
                    "amber_corridor", "الممر اللوجستي الرئيسي",
                    listOf(
                        Point(250f, 385f), Point(645f, 425f), Point(1200f, 455f),
                        Point(1200f, 565f), Point(860f, 575f), Point(250f, 465f)
                    )
                )
            )
        )
    }

    private fun buildArcticEnergyCmdMap(): MapPack {
        val width = 1600f
        val height = 900f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                val inArcticStrip = wy < 148f
                val inBarents = wx in 440f..740f && wy < 225f
                val inKara = wx in 920f..1180f && wy < 215f
                val inOkhotsk = wx >= 1270f && wy >= 520f
                if (inArcticStrip || inBarents || inKara || inOkhotsk) navGrid[y * cols + x] = 1
            }
        }
        return MapPack(
            id = "arctic_energy_cmd",
            title = "القيادة القطبية والطاقة (أوراسيا)",
            kind = "geopolitical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            bgAssetPath = "images/map_arctic_energy.jpg",
            unitScaleMultiplier = 0.9f,
            anchors = linkedMapOf(
                "arctic_fleet" to MapAnchor("arctic_fleet", 600f, 110f, "الأسطول القطبي"),
                "western_sector" to MapAnchor("western_sector", 520f, 390f, "القطاع الغربي"),
                "energy_center" to MapAnchor("energy_center", 760f, 365f, "مركز الطاقة الشمالي"),
                "ural_corridor" to MapAnchor("ural_corridor", 960f, 455f, "ممر الأورال"),
                "siberian_hub" to MapAnchor("siberian_hub", 1140f, 410f, "قطاع سيبيريا"),
                "far_east_cmd" to MapAnchor("far_east_cmd", 1340f, 430f, "القيادة الشرقية"),
                "okhotsk_bay" to MapAnchor("okhotsk_bay", 1390f, 690f, "بحر أوخوتسك")
            ),
            zones = linkedMapOf(
                "northern_energy_belt" to MapZoneDef(
                    "northern_energy_belt", "حزام الطاقة القطبي",
                    listOf(Point(460f, 270f), Point(1240f, 260f), Point(1240f, 520f), Point(460f, 520f))
                )
            )
        )
    }

    private fun buildNightOpsGlobeMap(): MapPack {
        val width = 1600f
        val height = 900f
        val cellSize = 20f
        val cols = (width / cellSize).toInt()
        val rows = (height / cellSize).toInt()
        val navGrid = IntArray(cols * rows) { 0 }
        for (y in 0 until rows) {
            for (x in 0 until cols) {
                val wx = x * cellSize + 10f
                val wy = y * cellSize + 10f
                val inAtlantic = wx in 210f..425f && wy in 340f..830f
                val inIndian = wx in 725f..965f && wy in 520f..835f
                if (inAtlantic || inIndian) navGrid[y * cols + x] = 1
            }
        }
        return MapPack(
            id = "night_ops_globe",
            title = "غرفة العمليات الليلية العالمية",
            kind = "geopolitical",
            width = width,
            height = height,
            cellSize = cellSize,
            cols = cols,
            rows = rows,
            navGrid = navGrid,
            bgAssetPath = "images/map_night_ops.jpg",
            unitScaleMultiplier = 0.88f,
            anchors = linkedMapOf(
                "europe_node" to MapAnchor("europe_node", 515f, 268f, "محور أوروبا"),
                "iberia_ring" to MapAnchor("iberia_ring", 462f, 392f, "نقطة إيبيريا"),
                "africa_north" to MapAnchor("africa_north", 535f, 478f, "شمال أفريقيا"),
                "mideast_hub" to MapAnchor("mideast_hub", 685f, 418f, "الشرق الأوسط"),
                "south_asia_ring" to MapAnchor("south_asia_ring", 855f, 422f, "نقطة جنوب آسيا"),
                "east_africa_ring" to MapAnchor("east_africa_ring", 660f, 702f, "شرق أفريقيا"),
                "atlantic_ocean" to MapAnchor("atlantic_ocean", 315f, 480f, "المحيط الأطلسي"),
                "indian_ocean" to MapAnchor("indian_ocean", 810f, 645f, "المحيط الهندي")
            ),
            zones = linkedMapOf(
                "emea_theater" to MapZoneDef(
                    "emea_theater", "مسرح العمليات الليلية",
                    listOf(Point(430f, 220f), Point(880f, 240f), Point(880f, 540f), Point(450f, 560f))
                )
            )
        )
    }

    val presetScenarios: Map<String, String> = linkedMapOf(
        "air_sea_strike" to """
meta:
  title: عمليات حاملة الطائرات نيميتز والمسيّرات الانقضاضية
  map: geopolitics_strait
  duration_hint: 18s

timeline:
  - at: "0s"
    camera: { focus: strait_gate, zoom: 0.94, duration: "1.0s" }
    caption: { text: "تحرك حاملة نيميتز وتأمين الممر البحري مع مسيّرات KD-12 ووحدات الاشتباك" }
    spawn:
      - { id: carrier_1, actor: nimitz_carrier, at: port_south, faction: blue }
      - { id: drone_1, actor: vulcan_drone, at: capital_north, faction: blue }
      - { id: pickup_1, actor: technical_pickup, at: { x: 235, y: 245 }, faction: blue }
      - { id: soldier_red, actor: yemeni_combatant, at: { x: 1010, y: 185 }, faction: red }
      - { id: pickup_red, actor: technical_pickup, at: peninsula_center, faction: red }
  - at: "1.0s"
    move: { entity: carrier_1, to: strait_gate }
    callout: { id: c_fleet, target: carrier_1, text: "حاملة طائرات نيميتز CVN-68", color: "#38bdf8", duration: "6.5s" }
  - at: "1.5s"
    move: { entity: pickup_1, to: coast_point_1 }
  - at: "3.0s"
    camera: { focus: { x: 760, y: 310 }, zoom: 1.04, duration: "1.4s" }
    caption: { text: "إطلاق مقاتلة F/A-18 من مقلاع الحاملة نحو الموقع المستهدف" }
    callout: { id: c_target, target: soldier_red, text: "نقطة اشتباك مستهدفة", color: "#ef4444", duration: "3.8s" }
    strike: { attacker: carrier_1, mode: airstrike, to: { x: 1010, y: 185 }, radius: 72, color: "#ef4444" }
  - at: "7.8s"
    camera: { focus: { x: 560, y: 340 }, zoom: 1.04, duration: "1.4s" }
    caption: { text: "انقضاض مسيّرة KD-12 فولكان وتفجيرها المتشظي في شبه الجزيرة" }
    strike: { attacker: drone_1, mode: airstrike, to: peninsula_center, radius: 85, color: "#f97316" }
  - at: "11.0s"
    caption: { text: "تغطية نارية برشاش 12.7 مم وتأمين الممر البحري بالكامل" }
    strike: { attacker: pickup_1, mode: bullet, to: peninsula_center, radius: 28, color: "#ea580c" }
    zone: { id: corridor_south, color: "#38bdf8", opacity: 0.28, duration: "1.4s" }
        """.trimIndent(),
        "valley_advance" to """
meta:
  title: "عملية عبور الجسر وتأمين المرتفع"
  map: tactical_valley
timeline:
  - at: 0s
    camera: { focus: base_blue, zoom: 1.2, duration: 1s }
    caption: { text: "١. تمركز عربة بيك أب هيلوكس والمقاتل اليمني في القاعدة الغربية" }
    spawn:
      - { id: pickup_1, actor: technical_pickup, at: base_blue, faction: blue }
      - { id: squad_1, actor: yemeni_combatant, at: outpost_site, faction: blue }
  - at: 1.5s
    caption: { text: "٢. التقدّم عبر الجسر تلقائيًا دون الاصطدام بالنهر أو الجبل" }
    move: { entity: pickup_1, to: hill_east }
    draw_arrow: { id: attack_vec, from: base_blue, to: hill_east, color: "#f59e0b", dashed: true, duration: 2.5s }
  - at: 4.5s
    camera: { focus: bridge_mid, zoom: 1.4, duration: 1.2s }
    move: { entity: squad_1, to: north_flank }
  - after: pickup_1.arrived
    camera: { focus: hill_east, zoom: 1.35, duration: 1.2s }
    sound: alert_ping
    zone: { id: east_sector, color: "#2563eb", opacity: 0.3, duration: 1.5s }
    caption: { text: "٣. تأمين المرتفع الشرقي! جرّب الاشتباك بالرشاش الثقيل أو المسيّرة الانقضاضية" }
        """.trimIndent(),
        "world_demo" to """
meta:
  title: "الملاحة العالمية الحقيقية: الحاملة للبحر والبيك أب لليابسة"
  map: world_live
timeline:
  - at: 0s
    camera: { focus: red_sea, zoom: 2.0, duration: 1.2s }
    caption: { text: "١. خريطة العالم الحية: العربات تسير على اليابسة وحاملة الطائرات تبحر في البحار" }
    spawn:
      - { id: fleet_red, actor: nimitz_carrier, at: arabian_sea, faction: blue }
      - { id: armor_1, actor: technical_pickup, at: riyadh, faction: blue }
      - { id: sam_1, actor: patriot_sam, at: cairo, faction: blue }
  - at: 1.5s
    move: { entity: fleet_red, to: mediterranean }
    callout: { id: c_ship, target: fleet_red, text: "حاملة نيميتز عبر باب المندب والسويس", color: "#38bdf8", duration: 9s }
  - at: 2.0s
    move: { entity: armor_1, to: cairo }
    callout: { id: c_tank, target: armor_1, text: "مسار بري لبيك أب هيلوكس", color: "#f59e0b", duration: 9s }
  - after: armor_1.arrived
    pulse: { at: cairo, color: "#22c55e", radius: 60 }
    sound: alert_ping
    caption: { text: "٢. اختر أي وحدة من القائمة لتوجيهها أو إطلاق قدرتها التكتيكية" }
        """.trimIndent()
    )

    fun generateCatalogMarkdown(): String {
        val sb = StringBuilder()
        sb.appendLine("# Studio Asset Catalog")
        sb.appendLine()
        sb.appendLine("## Actors (${actors.size})")
        actors.values.forEach { a ->
            sb.appendLine("- `${a.id}` — ${a.label} (${a.domain.name.lowercase()}, ${a.ability.label})")
        }
        sb.appendLine()
        sb.appendLine("## Maps (${maps.size})")
        maps.values.forEach { m ->
            sb.appendLine("- `${m.id}` — ${m.title} (${m.width.toInt()}x${m.height.toInt()})")
            sb.appendLine("  - Anchors: ${m.anchors.keys.joinToString(", ")}")
            if (m.zones.isNotEmpty()) sb.appendLine("  - Zones: ${m.zones.keys.joinToString(", ")}")
        }
        return sb.toString()
    }
}
