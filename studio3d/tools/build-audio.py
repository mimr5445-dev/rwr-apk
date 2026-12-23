# Builds the bundled sound library (mono Vorbis + audio.json) from freely licensed recordings.
# usage: python build-audio.py <dir with upstream clones> <ffmpeg>
import json, os, subprocess, sys
import numpy as np
SRC, FF = sys.argv[1], sys.argv[2]
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../app/src/main/assets/studio3d/content/audio'))
os.makedirs(OUT, exist_ok=True)
SR = 44100
T, A, K, R, H = 'tac/assets/audio/', 'aegis-protocol/assets/sounds/', 'keelp2.github.io/fps/audio/sfx/', 'rust-harbor-iron-rain/public/assets/audio/', 'hd/'
USC = ('USC Sound Effects Library (Red/Gold/Sunset), via bghryct/TacticalCommand', 'CC0')
YLE = ('YleArkisto (Yle archive), freesound.org, via bghryct/TacticalCommand', 'CC BY 4.0')
KEN = ('Kenney (kenney.nl)', 'CC0')
FFA = ('The Free Firearm Sound Library', 'CC0')
OGA = ('OpenGameArt CC0 recordings, via keelp2', 'CC0')
# id: (arabic name, category, source file, credit, options)
S = {
 'engine_tank': ('محرك دبابة (شيرمان M4A3E8)', 'engine', T+'enginee8_01.ogg', ('nicStage, freesound.org/s/368670', 'CC BY 4.0'), dict(loop=1)),
 'engine_heavy': ('محرك مدرعة ثقيلة', 'engine', H+'engine.mp3', ('Nayckron / qubodup, opengameart.org', 'CC BY 3.0'), dict(loop=1)),
 'engine_halftrack': ('محرك نصف مجنزرة', 'engine', T+'enginehalftrack_01.ogg', USC, dict(loop=1)),
 'engine_truck': ('محرك شاحنة', 'engine', T+'enginetruck_01.ogg', USC, dict(loop=1)),
 'engine_light': ('محرك عربة خفيفة', 'engine', T+'enginelight_01.ogg', USC, dict(loop=1)),
 'engine_jet': ('هدير نفاثة', 'engine', A+'jet_roar.ogg', KEN, dict(loop=1)),
 'engine_turbine': ('توربين', 'engine', H+'turbine.mp3', ('theMinesAreShakin, opengameart.org', 'CC0'), dict(loop=1)),
 'engine_rotor': ('مراوح مروحية', 'engine', A+'rotor_loop.wav', ('aquinn, opengameart.org', 'CC0'), dict(loop=1, xf=0.0)),
 'engine_prop': ('محرك مسيّرة مروحي', 'engine', T+'enginelight_01.ogg', USC, dict(loop=1, pitch=2.1)),
 'tracks': ('صرير الجنازير', 'engine', T+'trackyle_02.ogg', YLE, dict(loop=1)),
 'tracks_chain': ('سلاسل جنزير', 'engine', H+'tracks.mp3', ('bart, opengameart.org', 'CC0'), dict(loop=1)),
 'cannon': ('مدفع دبابة', 'fire', T+'zis3_01.ogg', ('Walking.With.Microphones, freesound.org', 'CC0'), {}),
 'cannon_76': ('مدفع 76 مم', 'fire', T+'gun76_01.ogg', YLE, {}),
 'howitzer': ('هاوتزر 155 مم', 'fire', T+'gun155_01.ogg', YLE, {}),
 'autocannon': ('مدفع آلي', 'fire', T+'fifty_02.ogg', USC, {}),
 'hmg': ('رشاش ثقيل', 'fire', T+'fifty_01.ogg', USC, {}),
 'rifle': ('بندقية AR', 'fire', K+'gun_rifle.wav', OGA, {}),
 'ak': ('بندقية AK', 'fire', K+'gun_ak.wav', OGA, {}),
 'lmg': ('رشاش خفيف', 'fire', K+'gun_lmg.wav', OGA, {}),
 'sniper': ('قناصة', 'fire', K+'gun_sniper_a.wav', OGA, {}),
 'rifle_far': ('إطلاق بعيد', 'fire', K+'gun_ak_far.wav', OGA, {}),
 'mortar': ('هاون', 'fire', T+'mortarq_01.ogg', ('qubodup, freesound.org', 'CC0'), {}),
 'missile_launch': ('إطلاق صاروخ', 'fire', A+'missile_launch.wav', ('qubodup, opengameart.org', 'CC0'), {}),
 'rocket': ('قذيفة صاروخية', 'fire', T+'rocket_01.ogg', USC, {}),
 'rocket_burn': ('احتراق محرك صاروخي', 'flight', H+'turbine.mp3', ('theMinesAreShakin, opengameart.org', 'CC0'), dict(loop=1, pitch=0.8)),
 'incoming': ('صفير قذيفة قادمة', 'flight', T+'shellwail_01.ogg', YLE, {}),
 'whistle': ('صفير سقوط', 'flight', T+'whistle_05.ogg', USC, {}),
 'crack': ('أزيز رصاصة', 'flight', T+'snap_02.ogg', USC, {}),
 'boom_large': ('انفجار ضخم', 'impact', T+'boombig_05.ogg', USC, {}),
 'boom_near': ('انفجار قريب مع حطام', 'impact', T+'boomnear_01.ogg', ('juskiddink, freesound.org/s/108641', 'CC BY 4.0'), {}),
 'boom_tnt': ('انفجار TNT', 'impact', T+'boomtnt_01.ogg', ('sidohzen, freesound.org', 'CC0'), {}),
 'boom_medium': ('انفجار متوسط', 'impact', T+'boom_03.ogg', USC, {}),
 'boom_bomb': ('انفجار قنبلة', 'impact', A+'bomb_explosion.wav', ('Joth, opengameart.org', 'CC0'), {}),
 'boom_far': ('انفجار بعيد', 'impact', T+'boomfar_02.ogg', USC, {}),
 'grenade': ('قنبلة يدوية', 'impact', T+'grenade_01.ogg', USC, {}),
 'shell_hit': ('ارتطام قذيفة', 'impact', T+'shellhit_01.ogg', YLE, {}),
 'debris': ('تساقط حطام', 'impact', T+'gen_debris_02.ogg', USC, {}),
 'metal_hit': ('ارتطام معدني', 'impact', H+'hit.mp3', ('BMacZero, opengameart.org', 'CC0'), {}),
 'metal_heavy': ('صدمة دروع', 'impact', R+'impacts/impact_metal_heavy_001.ogg', KEN, {}),
 'ricochet': ('ارتداد رصاصة', 'impact', T+'ricy_03.ogg', YLE, {}),
 'bullet_dirt': ('رصاصة في التراب', 'impact', T+'gen_impact_02.ogg', USC, {}),
 'body_fall': ('سقوط جسم', 'impact', R+'impacts/impact_plank_medium_001.ogg', KEN, dict(pitch=0.6)),
 'step_1': ('خطوة رمل ١', 'step', K+'step_sand_1.wav', OGA, {}), 'step_2': ('خطوة رمل ٢', 'step', K+'step_sand_2.wav', OGA, {}),
 'step_3': ('خطوة رمل ٣', 'step', K+'step_sand_4.wav', OGA, {}), 'step_4': ('خطوة رمل ٤', 'step', K+'step_sand_6.wav', OGA, {}),
 'reload': ('تلقيم سلاح', 'foley', R+'foley/ak_magin.ogg', FFA, {}), 'bolt': ('سحب أقسام', 'foley', R+'foley/ak_rack.ogg', FFA, {}),
 'pain': ('إصابة جندي', 'voice', T+'hit_02.ogg', USC, {}), 'death': ('سقوط جندي', 'voice', T+'death_02.ogg', USC, {}),
 'amb_desert': ('رياح صحراء', 'ambience', A+'ambience_desert_wind.ogg', ('Aegis Protocol asset pack', 'CC0'), dict(loop=1)),
 'amb_birds': ('طيور وريف', 'ambience', A+'ambience_temperate_birds.ogg', ('Aegis Protocol asset pack', 'CC0'), dict(loop=1)),
 'amb_artillery': ('قصف بعيد', 'ambience', A+'ambience_distant_artillery.ogg', ('Aegis Protocol asset pack', 'CC0'), dict(loop=1)),
 'amb_smallarms': ('اشتباك بعيد', 'ambience', A+'ambience_distant_small_arms.ogg', ('Aegis Protocol asset pack', 'CC0'), dict(loop=1)),
 'alarm': ('صافرة إنذار', 'ambience', A+'alarm_warning.ogg', ('yd, opengameart.org', 'CC0'), dict(loop=1)),
}
items = []
for sid, (name, cat, f, credit, o) in S.items():
    raw = subprocess.run([FF, '-v', 'error', '-i', f'{SRC}/{f}', '-ac', '1', '-ar', str(int(SR / o.get('pitch', 1))), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    if o.get('loop') and o.get('xf', 1):
        n = min(int(SR * 0.35), len(x) // 4); w = np.linspace(0, 1, n)
        head = x[:n] * np.sqrt(w) + x[-n:] * np.sqrt(1 - w); x = np.concatenate([head, x[n:-n]])
    elif not o.get('loop'):
        n = min(int(SR * 0.05), len(x) // 5); x[-n:] *= np.linspace(1, 0, n)
    x *= 0.89 / max(1e-4, np.abs(x).max())
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', f'{OUT}/{sid}.ogg'], input=x.astype(np.float32).tobytes(), check=True)
    items.append(dict(id=sid, name=name, category=cat, file=f'audio/{sid}.ogg', loop=bool(o.get('loop')), seconds=round(len(x) / SR, 2), credit=dict(author=credit[0], license=credit[1])))
json.dump(dict(version=1, items=items), open(f'{OUT}/audio.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), sum(os.path.getsize(f'{OUT}/{i["id"]}.ogg') for i in items) / 1e6, 'MB')
