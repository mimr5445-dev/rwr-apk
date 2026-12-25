// Source list for the bundled pack: where every model comes from, who made it and under which licence.
const BY = 'CC BY 4.0', AE = 'aegis-protocol/assets/models/', RH = 'rust-harbor-iron-rain/public/assets/', KP = 'keelp2.github.io/fps/models/', CV = 'models-realistic-by-civ-clone/models/';
const sf = (id) => `https://sketchfab.com/3d-models/${id}`;
const c = (title, author, license, url) => ({ title, author, license, url });
const RB = c('Microsoft Rocketbox Avatar Library', 'Microsoft', 'MIT', 'https://github.com/microsoft/Microsoft-Rocketbox');
const VI = (t) => c(t, 'vinish.dev', BY, 'https://vinish.dev/free-3d-models/');
const rocket = (id, name, dir, extra = {}) => ({ id, kind: 'characters', name, src: `rb-glb/${dir}.glb`, rocketbox: `rb/Assets/Avatars/Professions/${dir}/Textures`, keepClips: false, meta: { face: true, ...extra }, credit: RB });
const veh = (id, name, file, credit, meta, wheels = true) => ({ id, kind: 'vehicles', name, src: `${AE}vehicles/${file}.glb`, surf: true, wheels, keepClips: false, meta, credit });
const air = (id, name, file, credit, meta, o = {}) => ({ id, kind: 'aircraft', name, src: `${AE}aircraft/${file}.glb`, surf: true, keepClips: false, meta, credit, ...o });
const wpn = (id, name, credit, meta, o = {}) => ({ id, kind: 'weapons', name, src: `${AE}weapons/${id}.glb`, noColor: true, tex: 512, keepClips: false, meta, credit, ...o });
const prop = (id, name, src, credit, meta = {}, o = {}) => ({ id, kind: 'props', name, src, noColor: true, tex: 512, keepClips: false, meta, credit, ...o });
const PH = c('Poly Haven', 'Poly Haven', 'CC0', 'https://polyhaven.com');
const made = (id, kind, name, file, credit, meta = {}) => ({ id, kind, name, made: file, keepClips: false, meta, credit }); // built by build-modern.mjs, build-ww2.mjs and build-props.mjs
const TRK = { tracked: true, min: 0.4 };

export const items = [
  rocket('sergeant', 'رقيب ميداني', 'Military_Male_01'),
  rocket('rifleman', 'رامي مشاة', 'Military_Male_03'),
  rocket('medic', 'جندي إسناد', 'Military_Male_04'),
  rocket('officer', 'ضابط أركان', 'Military_Male_02'),
  rocket('soldier_f', 'مجندة', 'Military_Female_01'),
  { id: 'desert_trooper', kind: 'characters', name: 'مقاتل صحراوي', src: KP + 'troops/coalition.glb', keepClips: false, meta: {}, credit: c('Sand soldier', 'buh-late (kit: britdawgmasterfunk)', BY, sf('sand-soldier-outdated-98e1431914c1408f958d9c694352cc92')) },
  { id: 'forest_trooper', kind: 'characters', name: 'مقاتل غابات', src: KP + 'troops/guard.glb', keepClips: false, meta: {}, credit: c('Forest soldier', 'buh-late (kit: britdawgmasterfunk)', BY, sf('forest-soldier-outdated-b265975196394070837366de9a0ddb7c')) },
  { id: 'heavy_trooper', kind: 'characters', name: 'اقتحام ثقيل', src: KP + 'troops/guard_heavy.glb', keepClips: false, meta: {}, credit: c('Heavy soldier', 'buh-late (kit: britdawgmasterfunk)', BY, sf('986025efdcc14d3c9f409756d6a734c1')) },

  { id: 'combat', kind: 'motions', name: 'مكتبة الحركة القتالية', src: RH + 'models/characters/soldier.glb', dropMeshes: true, meta: { socket: 'WeaponSocket' }, credit: c('Universal Animation Library 1+2 / 100STYLE / rig', 'Quaternius (CC0), Mason et al. 100STYLE (CC BY 4.0), BAMEN rig (CC BY 4.0)', 'CC0 + CC BY 4.0', 'https://quaternius.com') },
  { id: 'cmu_rifle', kind: 'motions', name: 'التقاط حركة CMU بالبندقية', src: KP + 'troops/coalition.glb', dropMeshes: true, meta: {}, credit: c('CMU Graphics Lab Motion Capture Database (retargeted by keelp2)', 'Carnegie Mellon University', 'free use', 'http://mocap.cs.cmu.edu') },

  veh('t72', 'دبابة T-72', 't72_turret_hq', c('T-72', 'jorasketch', BY, sf('t-72-44642db0628240a89c205e9a4c1e334b')), { drive: 'tracked', mass: 41500, speed: 16, weapon: 'cannon', paint: true }, TRK),
  veh('leopard2', 'دبابة Leopard 2', 'leopard2_turret_hq', c('Leopard 2', 'dannzjs', BY, sf('leopard-2-eb6f5560198740269507e9948376414c')), { drive: 'tracked', mass: 62000, speed: 19, weapon: 'cannon', paint: true }, TRK),
  veh('t14', 'دبابة T-14 أرماتا', 't14_armata_turret_hq', c('T-14 Armata', 'ScurvyWoof', BY, sf('1297ecea4be840dab4c1eccffa79e6f3')), { drive: 'tracked', mass: 55000, speed: 22, weapon: 'cannon', paint: true }, TRK),
  veh('bmp3', 'عربة قتال BMP-3', 'ifv_ru_turret_hq', c('BMP-3', 'Lampi (lampilamp)', BY, sf('a45b0e7355634b8c8b7e30af416ace73')), { drive: 'tracked', mass: 18700, speed: 19, weapon: 'autocannon', paint: true }, TRK),
  veh('pzh2000', 'مدفع ذاتي PzH 2000', 'pzh2000_turret_hq', c('Panzerhaubitze 2000', 'gogiart (agt14032013)', BY, sf('panzerhaubitze-2000-16fd81fed1c445a6a608a14847ae44d1')), { drive: 'tracked', mass: 55000, speed: 16, weapon: 'howitzer', paint: true }, TRK),
  veh('tor_m2', 'دفاع جوي Tor-M2', 'tor_m2_turret_hq', c('Tor-M2 (SAM-15)', 'Chenzoss', BY, sf('f7df8c790fd14a3cba9e8b863715abcf')), { drive: 'tracked', mass: 37000, speed: 17, weapon: 'sam', paint: true }, TRK),
  veh('stryker', 'مدرعة Stryker', 'stryker_dragoon_turret_hq', c('M1126 Stryker (low-poly)', 'ScurvyWoof', BY, sf('m1126-stryker-low-poly-66eef8e96a3f477eba57e656ce8ac7a0')), { drive: 'wheeled', mass: 19000, speed: 26, weapon: 'autocannon', paint: true }),
  veh('mrap', 'مدرعة Typhoon MRAP', 'typhoon_mrap_turret_hq', c('Typhoon-53949 MRAP', 'Inmate (Inmate3108)', BY, sf('typhoon-53949-mrap-101f595def4f4a5b8bbb288b78175db7')), { drive: 'wheeled', mass: 12000, speed: 28, weapon: 'hmg', paint: true }),
  veh('zu23_technical', 'شاحنة ZU-23', 'zu23_technical_turret_hq', c('Twin Anti Aircraft Gun + Typhoon MRAP wheels', 'vinish.dev, Inmate (Inmate3108)', BY, 'https://vinish.dev/free-3d-models/'), { drive: 'wheeled', mass: 3200, speed: 30, weapon: 'autocannon', paint: true }),
  veh('light_utility', 'عربة دفع رباعي', 'light_utility_hq', VI('Tactical Utility 4x4'), { drive: 'wheeled', mass: 2600, speed: 32, paint: true }),
  veh('cargo_truck', 'شاحنة نقل', 'cargo_truck_hq', VI('Covered Cargo Truck 4x4'), { drive: 'wheeled', mass: 9000, speed: 24, paint: true }),
  veh('himars', 'راجمة HIMARS', 'rocket_artillery_turret_hq', c('M142 HIMARS | FREE MODEL', 'Denis.Cherkasov1', BY, sf('m142-himars-free-model-9335f45a54e74ffea9301acf17615630')), { drive: 'wheeled', mass: 16250, speed: 23, weapon: 'rocket', paint: true }),
  veh('s400', 'منظومة S-400', 's400_turret_hq', c('S-400 Triumf missile launcher truck', 'Chenzoss', BY, sf('s-400-triumf-missile-launcher-truck-c2631f0da36b49cda7d7f849b373283f')), { drive: 'wheeled', mass: 42000, speed: 16, weapon: 'sam', paint: true }),
  veh('sam_launcher', 'قاذف دفاع جوي مقطور', 'sam_launcher_hq', VI('Air Defence Launcher'), { drive: 'wheeled', mass: 24000, speed: 18, weapon: 'sam', paint: true }),
  veh('buk', 'منظومة Buk', 'buk_turret_hq', c('BUK Missile System', 'azlan', BY, sf('buk-missile-system-7663f9fca2ce485da8c0fafcf2d40d10')), { drive: 'wheeled', mass: 32000, speed: 18, weapon: 'sam', paint: true }),
  veh('ballistic', 'قاذف باليستي (إسكندر)', 'ballistic_launcher_hq', c('ISKANDER', 'dofash_76', BY, sf('iskander-244b511ee2ca4f3794d118b872ee229c')), { drive: 'wheeled', mass: 43000, speed: 16, weapon: 'ballistic', paint: true }),
  veh('fateh110', 'قاذف فاتح-110', 'fateh110_turret_hq', c('Fateh-110 launcher (derived)', 'vinish.dev', BY, 'https://vinish.dev/free-3d-models/'), { drive: 'wheeled', mass: 15000, speed: 18, weapon: 'ballistic', paint: true }),

  air('f15ex', 'مقاتلة F-15EX', 'f15ex_hq', c('F-15EX Eagle II - Game-Ready Jet', 'xFORTUNAx', BY, sf('ff701d5bbc1f483dbd6d46db3008c12f')), { drive: 'jet', mass: 20000, speed: 230, weapon: 'aam' }, { surf: false }),
  air('su57', 'مقاتلة Su-57', 'su57_hq', c('Sukhoi Su-57 — 054', 'mgg8', 'CC0', sf('3b5c6ecdbc54480384411551457217a6')), { drive: 'jet', mass: 25000, speed: 230, tone: 0.26, weapon: 'aam' }, { surf: false }),
  air('ah1z', 'مروحية AH-1Z فايبر', 'ah1z_hq', c('AH-1Z Viper Attack Helicopter', 'DevPoly3D', BY, sf('ah-1z-viper-attack-helicopter-military-gunship-5dcf02be61c44d6badfca44f71765958')), { drive: 'heli', mass: 8400, speed: 70, tone: 1.25, weapon: 'agm', paint: true }),
  air('mi28', 'مروحية Mi-28N', 'mi28nm_hq', c('Mi-28N Havoc', 'Rukh3D', BY, sf('mi-28n-havoc-3e80c95bbadf46abbafba9d9a08afc68')), { drive: 'heli', mass: 11500, speed: 75, weapon: 'agm', paint: true }),
  air('uh60', 'مروحية UH-60', 'utility_helicopter', c('Sikorsky UH-60 Black Hawk', 'helijah', BY, sf('ee81eb66006b4d8980d0cf9ff6304b69')), { drive: 'heli', mass: 9900, speed: 72, tone: 1.35, paint: true }),
  air('mq9', 'مسيّرة MQ-9', 'mq9_reaper_hq', c('MQ-9 Reaper', 'Tyler V Howell', BY, sf('eff549610fee4f20904f7b388a3a0830')), { drive: 'prop', mass: 4700, speed: 80, weapon: 'agm', paint: true }),
  air('tb2', 'مسيّرة TB2', 'tb2_bayraktar_hq', c('Bayraktar TB2', 'Kellot', BY, sf('097dbe6815c24f31957c111cd922a7cd')), { drive: 'prop', mass: 700, speed: 60, weapon: 'agm', paint: true }),
  air('shahed', 'مسيّرة انقضاضية', 'geran2_hq', c('Iranian Shahed-136 military drone', 'Chenzoss', BY, sf('af8ac3d45ade494fb280c99922513ae2')), { drive: 'prop', mass: 200, speed: 50, weapon: 'kamikaze', paint: true }),

  { id: 'tomahawk', kind: 'missiles', name: 'صاروخ جوال', src: AE + 'props/tomahawk.glb', noColor: true, keepClips: false, meta: {}, credit: c('BGM-109 Tomahawk missile', 'RickSlash', BY, sf('da71eb1c023b444aba15ff37710e9613')) },
  { id: 'missile', kind: 'missiles', name: 'صاروخ', src: AE + 'props/missile.glb', noColor: true, keepClips: false, meta: {}, credit: c('Missile', 'Jarlan Perez', 'CC BY 3.0', 'https://poly.pizza/u/Jarlan%20Perez') },

  { id: 'carrier', kind: 'ships', name: 'حاملة طائرات', src: CV + 'carrier.glb', keepClips: false, meta: { drive: 'ship', speed: 15, mass: 9.7e7, length: 337 }, credit: c('Gerald Ford Aircraft Carrier', 'Usman Zia', BY, sf('gerald-ford-aircraft-carrier-324120997379466caad30917911bcd8b')) },
  { id: 'destroyer', kind: 'ships', name: 'مدمرة صواريخ', src: CV + 'missile-cruiser.glb', keepClips: false, meta: { drive: 'ship', speed: 15, mass: 9e6, weapon: 'cruise', length: 155 }, credit: c('1:1 Low poly US NAVY DDG-51 USS Arleigh Burke.', 'Yi Tsung Lee', BY, sf('11-low-poly-us-navy-ddg-51-uss-arleigh-burke-17be09c31c6047e4a5969b68c29eba03')) },
  { id: 'submarine', kind: 'ships', name: 'غواصة', src: CV + 'submarine.glb', keepClips: false, meta: { drive: 'ship', speed: 10, mass: 1.8e6, weapon: 'cruise', length: 56 }, credit: c('Jang Bogo-class (Type 209) Submarine', 'Artech', BY, sf('koreanavy-jang-bogo-classtype209-submarine-abd6a2cd5fe14f6baa16e64c2d20f317')) },

  wpn('m4a1', 'بندقية M4A1', c('Colt M4A1 Carbine', '8sianDude (haoliu95)', BY, sf('fa4a73faf4234e5db4066335074a7655')), { shot: 'rifle', rpm: 750, v0: 880 }, { level: 9 }),
  wpn('ak74m', 'بندقية AK-74M', c('AK-74M Assault Rifle', 'FJH', BY, sf('9084c3bae8224d338103997bc3101480')), { shot: 'ak', rpm: 650, v0: 880 }),
  wpn('ak12', 'بندقية AK-12', c('AK-12', 'rwroclav', BY, sf('f78ad7ae10ad4335b3ad81be3ec15bb0')), { shot: 'ak', rpm: 700, v0: 880 }, { level: -12.2 }),
  wpn('svd', 'قناصة SVD', c('SVD (Dragunov) *Updated*', 'WillyG99', BY, sf('d4a9412275aa4974b146ad8ce9dc5fc2')), { shot: 'sniper', rpm: 40, v0: 830 }),
  wpn('pkm', 'رشاش PKM', c('Low-Poly PKM', 'TastyTony', BY, sf('626082c669c740efa06e03c63b7bc2d9')), { shot: 'lmg', rpm: 650, v0: 825 }),
  wpn('m249', 'رشاش M249', c('Low-Poly M249 SAW', 'TastyTony', BY, sf('76011c365636451c90a8e3a46c2d8ca5')), { shot: 'lmg', rpm: 800, v0: 915 }),
  wpn('javelin', 'جافلين مضاد دروع', c('FGM-148 Javelin (Low-Poly)', 'GoldbergR', BY, sf('140a6ed5943b4b668401a46750fb0686')), { shot: 'atgm', shoulder: true }),
  wpn('kornet', 'كورنيت مضاد دروع', c('9M133 Kornet / AT-14 Spriggan', 'XEPCOH_552', BY, sf('8b1d8e081c9744598b2ec4127d1c72df')), { shot: 'atgm', shoulder: true }),
  wpn('igla', 'إيغلا مضاد طائرات', c('9K338 Igla-S MANPADS and 9M342 missile', 'xFORTUNAx', BY, sf('c6915db171ee4bcf8438074c3ddece91')), { shot: 'manpads', shoulder: true }),

  prop('sandbags', 'أكياس رمل', AE + 'props/sandbags.glb', VI('Sandbag Position'), {}, { ratio: 0.5 }),
  prop('hedgehog', 'عائق مضاد للدبابات', AE + 'props/anti_tank_hedgehog.glb', VI('Anti-Tank Hedgehog'), { dynamic: 300 }),
  prop('barrier', 'حاجز خرساني', RH + 'models/props/concrete_road_barrier_02/concrete_road_barrier_02.glb', PH, { dynamic: 900 }),
  prop('bunker', 'دشمة خرسانية', AE + 'structures/bunker.glb', VI('Concrete Pillbox')),
  prop('ammo_bunker', 'مخزن ذخيرة', AE + 'buildings/ammunition_bunker.glb', VI('Ammunition Bunker')),
  prop('guard_tower', 'برج حراسة', AE + 'props/watchtower.glb', VI('Steel Lookout Tower')),
  prop('tent', 'خيمة عسكرية', AE + 'buildings/army_tent.glb', VI('Army Tent')),
  prop('command_post', 'مركز قيادة', AE + 'buildings/container_command_post.glb', VI('Container Command Post')),
  prop('barracks', 'ثكنة', AE + 'structures/prefab_barracks.glb', VI('Prefab Barracks')),
  prop('radar', 'صاري رادار', AE + 'structures/sam_radar.glb', VI('Radar Mast')),
  prop('helipad', 'مهبط مروحيات', AE + 'structures/helipad.glb', VI('Base Helipad')),
  prop('camo_net', 'شبكة تمويه', AE + 'props/camo_net.glb', VI('Camouflage Net')),
  prop('crate', 'صندوق ذخيرة', RH + 'models/props/old_military_crate/old_military_crate.glb', PH, { dynamic: 40 }),
  prop('barrel', 'برميل وقود', RH + 'models/props/Barrel_01/Barrel_01.glb', PH, { dynamic: 60 }),
  prop('jerrycan', 'جركن', RH + 'models/props/metal_jerrycan_green/metal_jerrycan_green.glb', PH, { dynamic: 12 }),
  prop('tyre', 'إطار', RH + 'models/props/old_tyre/old_tyre.glb', PH, { dynamic: 25 }),
  prop('burnt_car', 'سيارة محترقة', RH + 'ambience/models/burnt_car/burnt_car.glb', c('Destroyed Ford Crown Vic', 'alexdelker', BY, sf('destroyed-ford-crown-vic-1506140c97654d759cc4c60c20d1d2a8')), {}, { tex: 1024 }),
  prop('boulder', 'صخرة كبيرة', RH + 'models/nature/boulder_01.glb', PH),
  prop('rocks', 'مجموعة صخور', RH + 'models/nature/rock_moss_set_01.glb', PH),
  prop('tree', 'شجرة', RH + 'models/nature/tree_small_02.glb', PH, { foliage: true }),
  prop('bush', 'شجيرة صحراوية', AE + 'props/wild_rooibos_bush/wild_rooibos_bush_1k.gltf', PH, { foliage: true }),
  prop('date_palm', 'نخلة', CV + 'date-palm.glb', c('Date Palm', 'evolveduk', BY, sf('date-palm-11acf710e6c149daa8d6fb8cdc5d087f')), { foliage: true }),
  // made inside this repository (tools/build-modern.mjs, build-ww2.mjs and build-props.mjs); the files are already in content/
  made("abrams", "vehicles", "دبابة أبرامز M1", "vehicles/abrams.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "tracked", "mass": 62000, "speed": 18, "weapon": "cannon", "paint": true, "length": 9.3, "wheels": 14}),
  made("t90", "vehicles", "دبابة T-90", "vehicles/t90.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "tracked", "mass": 46500, "speed": 17, "weapon": "cannon", "paint": true, "length": 9, "wheels": 12}),
  made("bradley", "vehicles", "عربة قتال برادلي M2", "vehicles/bradley.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "tracked", "mass": 30000, "speed": 16, "weapon": "autocannon", "paint": true, "length": 7.2, "wheels": 12}),
  made("m113", "vehicles", "ناقلة جند مدرعة M113", "vehicles/m113.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "tracked", "mass": 12500, "speed": 15, "weapon": "hmg", "paint": true, "length": 5.4, "wheels": 10}),
  made("btr80", "vehicles", "مدرعة BTR-80", "vehicles/btr80.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "wheeled", "mass": 13600, "speed": 24, "weapon": "autocannon", "paint": true, "length": 7.5, "wheels": 8}),
  made("humvee", "vehicles", "همفي عسكرية", "vehicles/humvee.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "wheeled", "mass": 3800, "speed": 30, "weapon": "hmg", "paint": true, "length": 5, "wheels": 4}),
  made("grad", "vehicles", "راجمة BM-21 غراد", "vehicles/grad.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "wheeled", "mass": 13700, "speed": 22, "weapon": "rocket", "paint": true, "length": 8.2, "wheels": 6}),
  made("technical", "vehicles", "بيكوب مسلح (تقني)", "vehicles/technical.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "wheeled", "mass": 2400, "speed": 28, "weapon": "cannon", "paint": true, "length": 5.3, "wheels": 4}),
  made("aa23", "vehicles", "مدفع مضاد للطائرات 23 مم", "vehicles/aa23.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {"drive": "static", "mass": 950, "speed": 0, "weapon": "autocannon", "paint": true, "length": 3.4}),
  made("t34_85", "vehicles", "دبابة T-34-85", "vehicles/t34_85.glb", c('Muster WWII Model Archive', 'Kenton-GMI/muster-ww2', 'MIT', 'https://github.com/Kenton-GMI/muster-ww2'), {"drive": "tracked", "mass": 32000, "speed": 14, "weapon": "cannon", "paint": true, "length": 8.4, "wheels": 14}),
  made("tiger1", "vehicles", "دبابة تايغر 1", "vehicles/tiger1.glb", c('Muster WWII Model Archive', 'Kenton-GMI/muster-ww2', 'MIT', 'https://github.com/Kenton-GMI/muster-ww2'), {"drive": "tracked", "mass": 57000, "speed": 10, "weapon": "cannon", "paint": true, "length": 9.4, "wheels": 16}),
  made("building_a", "props", "بيت ريفي (طابقان)", "props/building_a.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("building_b", "props", "عمارة سكنية (٤ طوابق)", "props/building_b.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("building_c", "props", "ورشة ومخزن", "props/building_c.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("building_burnt", "props", "مبنى مهدّم", "props/building_burnt.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("rubble", "props", "ركام أنقاض", "props/rubble.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("wall", "props", "جدار طيني", "props/wall.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("streetlight", "props", "عمود إنارة", "props/streetlight.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("fuel_tank", "props", "خزان وقود", "props/fuel_tank.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
  made("sandbag_wall", "props", "سطر أكياس رمل", "props/sandbag_wall.glb", c('نماذج مولَّدة برمجياً في الاستوديو', 'Scenario Studio', 'MIT', ''), {}),
];
