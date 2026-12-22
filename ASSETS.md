# الأصول الحقيقية — بحث وتكامل (Rigged Assets, Physics, Sounds, Borders)

هذا الملف يوثّق ما بحثناه في المستودعات الحرة، ما هو مضمّن فعلاً في التطبيق،
وكيف تستورد المزيد. التطبيق يدعم الآن استيراد نماذج **glTF حقيقية بعظام (skins/joints)
وحركات (animation clips)** واختبارها في «مختبر الأصول الحقيقية».

## ما يعمل اليوم داخل التطبيق

| القدرة | التنفيذ |
|---|---|
| قراءة GLB/glTF | `engine/gltf/GltfParser.kt` — عقد، شبكات، هياكل عظمية (skins + inverse bind matrices)، خامات (تُحوّل لألوان رؤوس عبر أخذ عينات من الـtexture)، حركات (translation/rotation/scale, LINEAR/STEP/CUBICSPLINE) |
| تحريك العظام | `engine/gltf/SkeletonAnimator.kt` — Forward Kinematics + CPU Linear-Blend Skinning + تدوير يدوي لكل عظمة (FK sliders) + «عظام ثانوية نابضة» (secondary spring bones) |
| عرض ثلاثي الأبعاد | `ui/canvas/SkinnedModelRenderer.kt` — إسقاط orthographic، فرز رسام (painter) بمجموعات ألوان، Wireframe، إظهار الهيكل العظمي وأسماء العظام |
| فيزياء | `engine/RigPhysics.kt` — جسم صلب (جاذبية، كتلة، احتكاك، ارتداد، دوران) + مقذوفات باليستية (سحب/جاذبية) مع أحداث ارتطام |
| أصوات لكل آلية | تبويب «الأصوات للآليات»: لكل ممثل 4 أحداث (حركة/محرك بحلقة، إطلاق ناري، إطلاق صاروخ، ارتطام) — أصوات مدمجة أو ملفات مستوردة، تُستخدم في الاستوديو أيضاً |
| حدود حقيقية | `engine/WorldBorders.kt` — مضلعات دول Natural Earth: كرة أرضية orthographic + خريطة مسطحة، نقطة-داخل-مضلع (isLand/countryAt) |
| فيلم المخرج | تبويب «المشهد والفيلم»: لقطات (أصل+حركة+كاميرا+مدة+تعليق) تُشغّل متسلسلة وتُصدّر كسيناريو YAML يظهر في قائمة الأدوات |
| وضع على الخريطة | الأصول المدمجة والمستوردة تُسجّل كممثلين ديناميكيين (`registerActor`) وتظهر في قائمة الوحدات للوضع على الخريطة (رسومات علوية متحركة بنفس أسلوب بقية الوحدات) |

## أصول مضمّنة (حمّلناها من المستودعات — انظر `ASSET_CREDITS.txt`)

| الملف | ما هو | العظام/الحركات | الترخيص |
|---|---|---|---|
| `assets/models/soldier.glb` | جندي Three.js | 49 مفصلاً (Mixamo-style) × Idle/Walk/Run/TPose، ‏11,376 مثلثاً | MIT |
| `assets/models/cesium_man.glb` | CesiumMan | 19 مفصلاً × حركة واحدة | CC BY 4.0 |
| `assets/models/rigged_figure.glb` | RiggedFigure | 19 مفصلاً (خفيف، مثالي لعرض العظام) | CC BY 4.0 |
| `assets/models/fox.glb` | ثعلب رباعي | 24 مفصلاً × Survey/Walk/Run | نموذج CC0 + تجسيد CC BY 4.0 |
| `assets/models/milk_truck.glb` | شاحنة | عقد مستقلة + حركة Wheels | CC BY 4.0 |
| `assets/geo/world_borders.json` | حدود 253 دولة | 17k نقطة بعد التبسيط (من Natural Earth عبر spatibase countries-light) | ملكية عامة (Natural Earth) |

إعادة توليد ملف الحدود: `python3 tools/build_world_borders.py <countries-light.geojson> app/src/main/assets/geo/world_borders.json`

## مصادر حرة إضافية موثّقة (للاستيراد اليدوي من داخل التطبيق)

- **Khronos glTF Sample Assets** — https://github.com/KhronosGroup/glTF-Sample-Assets
  نماذج مرجعية لكل خصائص glTF (Skins/Animations). التراخيص مختلطة CC0/CC-BY لكل نموذج على حدة (مذكورة في مجلد كل نموذج).
- **Three.js examples** — https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf (MIT)
  `Soldier.glb` (مضمّن)، و`Xbot.glb` / `Michelle.glb` (هياكل Mixamo كاملة بالأصابع، حركات expressive).
- **Quaternius — Universal Animation Library** — https://quaternius.com/packs/universalanimationlibrary.html
  أكثر من 120 حركة بشرية على هيكل موحّد متوافق (مشي/جري/قتال/سلاح/زحف/سباحة)، CC0 عند إصدار الحزمة.
  و**Animated Tanks Pack** (4 دبابات متحركة، CC0 2019): https://quaternius.com/packs/animatedtanks.html
  ملاحظة: ظهر لاحقاً ترخيص QAL جديد لبعض الحزم الأحدث يمنع إعادة توزيع الملفات الخام — تحقق من صفحة كل حزمة وسجّل المصدر (كما فعلنا هنا) قبل التضمين.
- **KayKit** — https://kaylousberg.itch.io (CC0): حزمة Adventurers (شخصيات مُهيكلة) + Character Animations (161 حركة).
- **Poly Pizza بفلتر CC0** — https://poly.pizza : آلاف نماذج GLB (منها Quaternius Tank/Soldier) مع فلتر ترخيص.
- **Mixamo** — https://mixamo.com : خدمة مجانية (حساب Adobe) لهيكلة أي شخصية بشرية وتطبيق مكتبة حركات ضخمة؛ ممنوع إعادة توزيع الملفات الخام، لكن المنتج النهائي (تطبيقك/فيلمك) مسموح.
- **دبابات Vinish** — https://vinish.dev/free-3d-models/tanks (CC BY 4.0): دبابات حديثة بتفاصيل عالية لكنها **ثابتة** (بدون عظام) — فكّك البرج/المدفع/العجلات في Blender إلى عقد قبل الاستيراد لتدويرها.
- **Grab3D** — https://grab3d.com/models/characters/soldier/ (CC0): جندي حديث مُهيكل بحركتي Walk/Run لكنه ثقيل (13MB مُهيكل، مئات آلاف المثلثات) — خفّف الشبكة في Blender قبل الاستيراد على الهاتف.
- **حدود العالم GeoJSON**: https://github.com/spatibase/countries-geojson (countries-light ‏943KB) وhttps://github.com/martynafford/natural-earth-geojson — استورد أياً منهما من تبويب الكرة الأرضية وسيحل محل الحدود المدمجة.
- **أصوات عسكرية CC0**: https://freesound.org (فلتر CC0) — أمثلة موثقة: "Tank Engine Loop" و"Tank Fire" من qubodup (CC0، من مواد حكومية أمريكية). استوردها واربطها بأحداث الآلية الأربعة من تبويب الأصوات.

## كيف تستورد نموذجاً جديداً (ويعمل فوراً)

1. حمّل ملف `.glb` (أو `.gltf` مدمج بالكامل) من أي مصدر أعلاه. تجنّب:
   - ضغط **Draco/meshopt** (العارض يرفضه برسالة واضحة — أعد التصدير من Blender بدون Compression).
   - ملفات `.gltf` التي تشير إلى `.bin`/خامات خارجية (استخدم GLB أحادي الملف).
   - أحجام ضخمة (>40MB أو مئات آلاف المثلثات) — خفّف في Blender (Decimate) لتناسب الهاتف.
2. في التطبيق: مختبر الأصول ← «استيراد نموذج GLB/GLTF» ← اختر الملف.
3. يظهر في المكتبة مع عدد عقده وعظامه وحركاته. «اختبر العظام والحركة» يفتح مختبر الفيزياء:
   شغّل/مرّر الحركة، دوّر أي عظمة، فعّل الفيزياء واسقط الجسم، قُد الآليات ذات العجلات المسماة `Wheel*`،
   وأطلق صاروخاً (فيزياء مقذوفات + صوت إطلاق + ارتطام).
4. «ضع في المشهد» ينقله إلى الخريطة كبطل قابل للوضع والتحريك والإطلاق ضمن محرك الاستوديو.
5. اربط أصواته من تبويب الأصوات، وابنِ فيلمك من تبويب المشهد والفيلم (لقطات متسلسلة → YAML).

## حدود صريحة (لا وعود زائفة)

- العرض ثلاثي الأبعاد CPU-based (Compose Canvas): ممتاز لمعاينة العظام والحركة والفيزياء،
  وليس محرك PBR/GPU بمستوى Filament/Unreal. النماذج الثقيلة جداً ستبطأ — استخدم LOD مخفف.
- FBX غير مدعوم مباشرة: حوّله إلى GLB في Blender مع الحفاظ على الهيكل والحركات.
- حدود الدول «حدود فعلية» (de facto) من Natural Earth وقد تختلف عن خرائط رسمية محلية، وليست صالحة للملاحة/القانون.
- فيزياء الجسم الصلب المفردة (لا اصطدامات شبكية معقّدة بين عشرات الأجسام ولا محاكاة قماش/شعر كاملة) — العظام الثانوية تقريبية نابضة.
- خرائط الاستوديو التكتيكية القائمة تحتفظ بشبكات ملاحتها المُصممة يدوياً؛ طبقة الحدود الحقيقية تعيش في تبويب الكرة الأرضية وتقوم عليها اختبارات isLand.
