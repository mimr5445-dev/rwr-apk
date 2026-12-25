# Adds the extra bundled sounds: the clips of the older 2D simulator, and CC0 recordings of the free-sfx-library.
# Everything becomes mono Vorbis in app/src/main/assets/studio3d/content/audio, described in audio.json.
# usage: python tools/build-audio-extra.py <free-sfx-library dir> <ffmpeg>
import json, os, subprocess, sys
import numpy as np
SRC, FF = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(os.path.join(HERE, '../../app/src/main/assets'))
OUT = os.path.join(ASSETS, 'studio3d/content/audio')
SR = 44100
CRED = ('Robj1925/free-sfx-library (CC0 public domain collection)', 'CC0')
LAVC = ('lavenderdotpet/CC0-Public-Domain-Sounds, via free-sfx-library', 'CC0')
PLIC = ('plinkfx, via free-sfx-library', 'CC0')
REDC = ('Red Eclipse ambience (redeclipse.net), via free-sfx-library', 'CC0')
KITC = ('Kenney sfx-kit (kenney.nl), via free-sfx-library', 'CC0')
METC = ('100 CC0 wood & metal sounds, via free-sfx-library', 'CC0')
OLD = ('مسجل في التطبيق (الإصدارات السابقة)', 'bundled')
LAV_D = 'sounds/lavender-cc0-sounds/'; PLI_D = 'sounds/plinkfx/'; RED_D = 'sounds/redeclipse-ambience/'; KIT_D = 'sounds/sfx-kit/'; MET_D = 'sounds/100-cc0-wood-metal-sfx/'
L, P, R, K, W = LAV_D, PLI_D, RED_D, KIT_D, MET_D
# id: (arabic name, category, source, credit, options)
S = {
 # --- the older simulator's own clips -------------------------------------------------------------------------------------------------
 'old_tank_fire': ('إطلاق دبابة (قديم)', 'fire', '../sounds/vehicles/tank_fire_01.ogg', OLD, {}),
 'old_artillery': ('مدفعية (قديم)', 'fire', '../sounds/weapons/artillery_fire_01.ogg', OLD, {}),
 'old_artillery_2': ('مدفعية ثقيلة (قديم)', 'fire', '../sounds/weapons/artillery_fire_02.ogg', OLD, dict(pitch=0.86)),
 'old_cannon': ('مدفع (قديم)', 'fire', '../sounds/weapons/cannon_fire_01.ogg', OLD, {}),
 'old_cannon_2': ('مدفع بعيد (قديم)', 'fire', '../sounds/weapons/cannon_fire_02.ogg', OLD, dict(pitch=0.9)),
 'old_explosion': ('انفجار (قديم)', 'impact', '../sounds/weapons/explosion_01.ogg', OLD, {}),
 'old_explosion_2': ('انفجار ثانٍ (قديم)', 'impact', '../sounds/weapons/explosion_02.ogg', OLD, {}),
 'old_explosion_3': ('انفجار ثالث (قديم)', 'impact', '../sounds/weapons/explosion_03.ogg', OLD, dict(pitch=0.82)),
 'old_explosion_4': ('انفجار رابع (قديم)', 'impact', '../sounds/weapons/explosion_04.ogg', OLD, dict(pitch=1.1)),
 'old_explosion_5': ('انفجار خامس (قديم)', 'impact', '../sounds/weapons/explosion_05.ogg', OLD, dict(pitch=0.72)),
 'old_gunfire': ('رشاشة (قديم)', 'fire', '../sounds/weapons/gunfire_burst_01.ogg', OLD, {}),
 'old_gunfire_2': ('رشاشة ثانية (قديم)', 'fire', '../sounds/weapons/gunfire_burst_02.ogg', OLD, {}),
 'old_gunfire_3': ('رشاشة ثالثة (قديم)', 'fire', '../sounds/weapons/gunfire_burst_03.ogg', OLD, {}),
 'old_missile': ('إطلاق صاروخ (قديم)', 'fire', '../sounds/weapons/missile_launch_01.ogg', OLD, {}),
 'old_missile_2': ('إطلاق صاروخ ثانٍ (قديم)', 'fire', '../sounds/weapons/missile_launch_02.ogg', OLD, {}),
 'old_torpedo': ('إطلاق طوربيد', 'fire', '../sounds/naval/torpedo_launch_01.ogg', OLD, {}),
 'old_torpedo_2': ('طوربيد تحت الماء', 'fire', '../sounds/naval/torpedo_launch_02.ogg', OLD, dict(pitch=0.8)),
 'old_ship_horn': ('بوق سفينة', 'ambience', '../sounds/naval/ship_horn_01.ogg', OLD, {}),
 'old_jet_takeoff': ('إقلاع نفاثة', 'engine', '../sounds/vehicles/jet_takeoff_01.ogg', OLD, {}),
 'old_jet_takeoff_2': ('إقلاع نفاثة ثانية', 'engine', '../sounds/vehicles/jet_takeoff_02.ogg', OLD, dict(pitch=0.9)),
 'old_order_1': ('أمر تحرك ١', 'voice', '../sounds/infantry/move_order_01.ogg', OLD, {}),
 'old_order_2': ('أمر تحرك ٢', 'voice', '../sounds/infantry/move_order_02.ogg', OLD, {}),
 'old_order_3': ('أمر تحرك ٣', 'voice', '../sounds/infantry/move_order_03.ogg', OLD, {}),
 'old_order_4': ('أمر تحرك ٤', 'voice', '../sounds/infantry/move_order_04.ogg', OLD, {}),
 'old_order_5': ('أمر تحرك ٥', 'voice', '../sounds/infantry/move_order_05.ogg', OLD, {}),
 'old_order_6': ('أمر تحرك ٦', 'voice', '../sounds/infantry/move_order_06.ogg', OLD, {}),
 'old_alert': ('تنبيه رادار', 'ambience', '../sounds/system/alert_ping_01.ogg', OLD, {}),
 'old_radar': ('نبضة رادار', 'ambience', '../sounds/system/radar_ping_01.ogg', OLD, {}),
 # --- small arms and their mechanism ---------------------------------------------------------------------------------------------------
 'rifle_2': ('بندقية ثانية', 'fire', PLI_D + 'gunshot-2.ogg', PLIC, {}),
 'rifle_3': ('بندقية ثالثة', 'fire', PLI_D + 'gunshot-3.ogg', PLIC, dict(pitch=0.9)),
 'rifle_4': ('بندقية رابعة', 'fire', PLI_D + 'gunshot-4.ogg', PLIC, dict(pitch=1.12)),
 'mg_burst': ('دفعة رشاش', 'fire', PLI_D + 'machine-gun-2.ogg', PLIC, {}),
 'mg_burst_2': ('دفعة رشاش ثقيل', 'fire', PLI_D + 'machine-gun-4.ogg', PLIC, dict(pitch=0.85)),
 'shotgun': ('خرطوش', 'fire', LAV_D + 'riotgun_fire_strong.ogg', LAVC, {}),
 'grenade_launch': ('قاذفة قنابل', 'fire', PLI_D + 'grenade-launch-1.ogg', PLIC, {}),
 'grenade_bounce': ('ارتداد قنبلة', 'impact', LAV_D + 'gren_strong_bounce1.ogg', LAVC, {}),
 'dryfire': ('طقة فارغة', 'foley', PLI_D + 'dry-fire-1.ogg', PLIC, {}),
 'weapon_switch': ('تبديل سلاح', 'foley', LAV_D + 'weapon_switch.ogg', LAVC, {}),
 'brass': ('سقوط ظرف طلقة', 'foley', MET_D + 'keys_03.ogg', METC, dict(pitch=1.35)),
 'breech': ('إغلاق مغلاق المدفع', 'foley', MET_D + 'metal_slam_01.ogg', METC, dict(pitch=0.8)),
 'mg_reload': ('تلقيم شريط رشاش', 'foley', MET_D + 'metal_close_01.ogg', METC, dict(pitch=1.1)),
 # --- launches and flight ---------------------------------------------------------------------------------------------------------------
 'rocket_launch': ('إطلاق صاروخ قوي', 'fire', LAV_D + 'rocket_fire_strong.ogg', LAVC, {}),
 'rocket_fly': ('طيران صاروخ', 'flight', LAV_D + 'rocket_fly_strong.ogg', LAVC, {}),
 'rocket_whoosh': ('صفير صاروخ مارّ', 'flight', PLI_D + 'missile-2.ogg', PLIC, {}),
 'flamethrower': ('قاذف لهب', 'fire', PLI_D + 'flamethrower-1.ogg', PLIC, {}),
 # --- explosions and impacts -----------------------------------------------------------------------------------------------------------
 'boom_huge': ('انفجار هائل', 'impact', LAV_D + 'Explosion7.ogg', LAVC, {}),
 'boom_big_2': ('انفجار كبير ثانٍ', 'impact', LAV_D + 'Explosion4.ogg', LAVC, dict(pitch=0.88)),
 'boom_small': ('انفجار صغير', 'impact', LAV_D + 'Explosion13.ogg', LAVC, {}),
 'grenade_2': ('انفجار قنبلة ثانٍ', 'impact', LAV_D + 'gren_strong_explosion1.ogg', LAVC, {}),
 'boom_low': ('دوي بعيد عميق', 'impact', 'kenney-sci-lowfrequency-explosion-000.ogg', KITC, dict(pitch=0.8)),
 'impact_hard': ('ارتطام قوي', 'impact', KIT_D + 'impact-heavy-hard.wav', KITC, {}),
 'impact_deep': ('ارتطام عميق', 'impact', KIT_D + 'impact-deep-firm.wav', KITC, {}),
 'impact_metal': ('ارتطام صفيح', 'impact', MET_D + 'metal_hit_02.ogg', METC, {}),
 'metal_fall': ('سقوط معدن', 'impact', MET_D + 'metal_falling_02.ogg', METC, {}),
 'wood_break': ('تحطم خشب', 'impact', MET_D + 'wood_breaking_01.ogg', METC, {}),
 'crash': ('اصطدام عربة', 'impact', PLI_D + 'car-crash-1.ogg', PLIC, {}),
 'ricochet_2': ('ارتداد رصاصة ثانٍ', 'impact', LAV_D + 'ric2.ogg', LAVC, {}),
 # --- engines and vehicles -------------------------------------------------------------------------------------------------------------
 'engine_diesel': ('محرك ديزل', 'engine', LAV_D + 'Engine1Loop.ogg', LAVC, dict(loop=1)),
 'engine_diesel_2': ('محرك ديزل ثقيل', 'engine', LAV_D + 'Engine2Loop.ogg', LAVC, dict(loop=1, pitch=0.85)),
 'engine_idle': ('محرك يعمل في مكانه', 'engine', PLI_D + 'engine-start-1.ogg', PLIC, dict(loop=1)),
 'engine_start': ('تشغيل محرك', 'engine', PLI_D + 'engine-start-2.ogg', PLIC, {}),
 'engine_rev': ('تسارع محرك', 'engine', PLI_D + 'engine-rev-2.ogg', PLIC, {}),
 'heli_loop': ('مروحية تحلّق', 'engine', LAV_D + 'HelicopterLoop1.ogg', LAVC, dict(loop=1)),
 'heli_loop_2': ('مروحية هجومية', 'engine', LAV_D + 'HelicopterLoop4.ogg', LAVC, dict(loop=1, pitch=0.9)),
 'skid': ('صرير فرامل', 'engine', PLI_D + 'tire-screech-1.ogg', PLIC, {}),
 'horn': ('بوق عربة', 'engine', PLI_D + 'car-horn-1.ogg', PLIC, {}),
 'hatch': ('فتح بوابة مدرعة', 'foley', MET_D + 'metal_open_01.ogg', METC, dict(pitch=0.7)),
 # --- footsteps ---------------------------------------------------------------------------------------------------------------------------
 'step_grass': ('خطوة عشب', 'step', PLI_D + 'step-grass-1.ogg', PLIC, {}),
 'step_gravel': ('خطوة حصى', 'step', PLI_D + 'step-gravel-2.ogg', PLIC, {}),
 'step_stone': ('خطوة حجر', 'step', PLI_D + 'step-stone-1.ogg', PLIC, {}),
 'step_metal': ('خطوة معدن', 'step', PLI_D + 'step-metal-1.ogg', PLIC, {}),
 'step_water': ('خطوة ماء', 'step', PLI_D + 'step-water-1.ogg', PLIC, {}),
 'step_heavy': ('خطوة ثقيلة', 'step', PLI_D + 'step-heavy-1.ogg', PLIC, dict(pitch=0.8)),
 # --- ambience ---------------------------------------------------------------------------------------------------------------------------
 'amb_city': ('جو مدينة', 'ambience', RED_D + 'city_15.ogg', REDC, dict(loop=1, trim=26)),
 'amb_war': ('جبهة بعيدة', 'ambience', RED_D + 'war_distant.ogg', REDC, dict(loop=1, trim=22)),
 'amb_fire': ('حريق مشتعل', 'ambience', RED_D + 'fire_loop.ogg', REDC, dict(loop=1)),
 'amb_night': ('رياح ليلية', 'ambience', RED_D + 'eerie_wind.ogg', REDC, dict(loop=1, trim=20)),
 'amb_drops': ('تنقيط ماء', 'ambience', RED_D + 'water_drops.ogg', REDC, dict(loop=1)),
 'alarm_2': ('إنذار ثانٍ', 'ambience', RED_D + 'alarm.ogg', REDC, dict(loop=1)),
 'hit_dramatic': ('ضربة درامية', 'impact', 'fs-222517-dramatic-hit.ogg', ('freesound.org, via free-sfx-library', 'CC0'), {}),
 'hit_cinema': ('ضربة سينمائية', 'impact', 'fs-177242-cinematic-impact.ogg', ('freesound.org, via free-sfx-library', 'CC0'), {}),
}
# the collection keeps its clips in folders that are not all checked out: find each file by its name
INDEX = {}
for root, _, files in os.walk(os.path.join(SRC, 'sounds')):
    for fn in files: INDEX.setdefault(fn, os.path.join(root, fn))
items = []
for sid, (name, cat, f, credit, o) in S.items():
    src = os.path.join(ASSETS, f[3:]) if f.startswith('../') else INDEX.get(os.path.basename(f), os.path.join(SRC, f))
    if not os.path.exists(src):
        print('MISSING', sid, src); continue
    raw = subprocess.run([FF, '-v', 'error', '-i', src, '-ac', '1', '-ar', str(int(SR / o.get('pitch', 1))), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    if not len(x):
        print('EMPTY', sid); continue
    if o.get('trim'): x = x[:int(SR * o['trim'])]
    if o.get('loop'):
        n = min(int(SR * 0.35), len(x) // 4); w = np.linspace(0, 1, n)
        x = np.concatenate([x[:n] * np.sqrt(w) + x[-n:] * np.sqrt(1 - w), x[n:-n]])
    else:
        n = min(int(SR * 0.05), len(x) // 5); x[-n:] *= np.linspace(1, 0, n)
    x *= 0.89 / max(1e-4, np.abs(x).max())
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', f'{OUT}/{sid}.ogg'], input=x.astype(np.float32).tobytes(), check=True)
    items.append(dict(id=sid, name=name, category=cat, file=f'audio/{sid}.ogg', loop=bool(o.get('loop')), seconds=round(len(x) / SR, 2), credit=dict(author=credit[0], license=credit[1])))
js = f'{OUT}/audio.json'
cur = json.load(open(js))
have = {i['id']: i for i in cur['items']}
for i in items: have[i['id']] = i
order = [i['id'] for i in cur['items']] + [i['id'] for i in items if i['id'] not in {x['id'] for x in cur['items']}]
json.dump(dict(version=1, items=[have[i] for i in order]), open(js, 'w'), ensure_ascii=False, indent=1)
print('added', len(items), 'total', len(order), 'MB of new', round(sum(os.path.getsize(f'{OUT}/{i["id"]}.ogg') for i in items) / 1e6, 2))
