/**
 * The manual that turns any AI model into the director of this studio. It is built from the same description the reader uses
 * (FIELDS, ACTIONS, EVENTS) and from what is installed on this device, so it can never promise something the app does not have.
 */
import { FIELDS, ACTIONS, EVENTS, FORMAT, text } from './script.js';
import { ORDNANCE } from './film.js';
import { BONES } from '../rig/bones.js';
import SIZES from './sizes.json';
import CITIES from '../world/cities.json';
import { PRESETS } from '../world/places.js';

const TYPE = { text: 'text', bool: 'true/false', bones: 'object', sound: 'sound id', clip: 'motion id', sky: 'sky id', asset: 'asset id', weapon: 'weapon id', actor: 'actor id', color: '"#rrggbb"', cast: 'object', raw: 'data' };
const type = (s) => (s.k === 'num' ? `number ${s.min}..${s.max}` : s.k === 'enum' ? s.of.map((x) => `"${x}"`).join(' ') : s.k === 'vec' ? `${s.n} numbers` : s.k === 'obj' ? `${s.spec} { }` : s.k === 'list' ? `list of ${s.spec}` : s.k === 'point' ? (s.ref ? 'actor id or [x, y, z]' : '[x, z] or [x, y, z]') : TYPE[s.k] || s.k);
const table = (spec) => Object.entries(spec).map(([k, s]) => `- \`${k}\`${s.req ? ' (required)' : ''}: ${type(s)}. ${s.doc}${s.def !== undefined && s.def !== '' ? `. Default ${JSON.stringify(s.def)}` : ''}`).join('\n');
const KIND = { characters: 'People', vehicles: 'Vehicles', aircraft: 'Aircraft', ships: 'Ships', props: 'Props and buildings', weapons: 'Weapons for people (field `weapon`)', missiles: 'Missiles as objects' };
const SKY = { desert_day: 'clear desert noon, strong shadows', quarry: 'bright day with thin cloud', overcast: 'grey and dark; raise \`exposure\` to about 2', sunset: 'low warm sun', autumn: 'cool soft light' };
const SETDOC = { camp: 'tents, a command post, guard towers and sandbags within 36 m', village: 'houses, a bunker, walls and crates within 48 m', city: 'apartment blocks, workshops, street lights and barriers within 58 m', ruins: 'burnt-out blocks, rubble and wrecks within 58 m', base: 'a helipad, barracks, radar, fuel tanks and an ammunition bunker within 46 m', checkpoint: 'barriers, sandbags, a guard tower and hedgehogs within 22 m', trench: 'sandbags, hedgehogs, a bunker and a camouflage net within 26 m' };
const TONE = { engine: 'engines and tracks (loops)', fire: 'weapons', flight: 'flying projectiles', impact: 'impacts and explosions', step: 'footsteps', foley: 'weapon handling', voice: 'voices', ambience: 'ambience (loops)', imported: 'imported by the user' };
const ENGLISH = { t34_85: 'T-34-85 medium tank (WW2)', tiger1: 'Tiger I heavy tank (WW2)', abrams: 'M1 Abrams main battle tank', t90: 'T-90 main battle tank', bradley: 'M2 Bradley infantry fighting vehicle', m113: 'M113 armoured personnel carrier', btr80: 'BTR-80 wheeled armoured carrier', humvee: 'HMMWV 4x4 with a roof machine gun', grad: 'BM-21 Grad multiple rocket launcher', technical: 'armed pickup truck with a gun', aa23: 'towed twin 23 mm anti-aircraft gun (stands still)', building_a: 'two-storey village house', building_b: 'four-storey apartment block', building_c: 'workshop with a corrugated roof', building_burnt: 'burnt-out ruined block', rubble: 'heap of rubble', wall: 'mud-brick wall', streetlight: 'street light pole', fuel_tank: 'fuel tank', sandbag_wall: 'straight run of sandbags', sergeant: 'field sergeant', rifleman: 'rifleman', medic: 'support soldier', officer: 'staff officer', soldier_f: 'female soldier', desert_trooper: 'desert fighter', forest_trooper: 'forest fighter', heavy_trooper: 'heavy assault trooper', t72: 'T-72 tank', leopard2: 'Leopard 2 tank', t14: 'T-14 Armata tank', bmp3: 'BMP-3 infantry fighting vehicle', pzh2000: 'PzH 2000 self-propelled howitzer', tor_m2: 'Tor-M2 air defence', stryker: 'Stryker armoured carrier', mrap: 'Typhoon MRAP', zu23_technical: 'truck with ZU-23 gun', light_utility: '4x4 utility car', cargo_truck: 'cargo truck', himars: 'HIMARS rocket launcher', s400: 'S-400 launcher', sam_launcher: 'towed SAM launcher', buk: 'Buk launcher', ballistic: 'Iskander ballistic launcher', fateh110: 'Fateh-110 ballistic launcher', f15ex: 'F-15EX fighter', su57: 'Su-57 fighter', ah1z: 'AH-1Z attack helicopter', mi28: 'Mi-28N attack helicopter', uh60: 'UH-60 transport helicopter', mq9: 'MQ-9 drone', tb2: 'TB2 drone', shahed: 'one-way attack drone: it dives and explodes on its target with a `fire` action', tomahawk: 'cruise missile', missile: 'missile', carrier: 'aircraft carrier', destroyer: 'missile destroyer', submarine: 'submarine', sandbags: 'sandbags', hedgehog: 'anti-tank hedgehog', barrier: 'concrete barrier', bunker: 'concrete bunker', ammo_bunker: 'ammunition bunker', guard_tower: 'guard tower', tent: 'army tent', command_post: 'command post', barracks: 'barracks', radar: 'radar mast', helipad: 'helipad', camo_net: 'camouflage net', crate: 'ammunition crate', barrel: 'fuel barrel', jerrycan: 'jerrycan', tyre: 'tyre', burnt_car: 'burnt car', boulder: 'boulder', rocks: 'rocks', tree: 'tree', bush: 'desert bush', date_palm: 'date palm', m4a1: 'M4A1 rifle', ak74m: 'AK-74M rifle', ak12: 'AK-12 rifle', svd: 'SVD sniper rifle', pkm: 'PKM machine gun', m249: 'M249 machine gun', javelin: 'Javelin anti-tank missile', kornet: 'Kornet anti-tank missile', igla: 'Igla anti-aircraft missile' };

/** A small film of two scenes that uses most of the format. It is also the example offered in the app. */
export const EXAMPLE = {
  format: FORMAT, version: 1, title: 'عند الفجر', aspect: '16:9',
  cast: { salem: { asset: 'desert_trooper', name: 'سالم', weapon: 'ak74m' }, badr: { asset: 'sergeant', name: 'بدر', weapon: 'javelin' } },
  scenes: [
    { title: 'الدورية', duration: 12, place: { lat: 15.462, lon: 45.325, name: 'مأرب', ground: 'sand', flat: 220, plants: 0.5 }, sky: { preset: 'sunset', turn: 40, haze: 0.4 }, ambience: { sound: 'amb_desert', gain: 0.35 },
      actors: [
        { id: 'salem', path: [{ t: 0, x: 0, z: 26 }, { t: 9, x: 0, z: 13.5, facing: 180 }], do: [{ t: 9, type: 'look', target: [0, 1.7, -30], dur: 3 }, { t: 9.6, type: 'talk', dur: 1.6 }, { t: 9.4, type: 'face', face: 'angry', dur: 2.6 }] },
        { id: 'badr', path: [{ t: 0, x: 3.5, z: 30 }, { t: 9.4, x: 3, z: 17, facing: 180 }], do: [{ t: 9.6, type: 'stance', stance: 'crouch' }] },
        { id: 'rock', asset: 'rocks', at: [-5, 9], facing: 30 },
      ],
      cameras: [{ t: 0, pos: [9, 2.2, 12], look: 'salem', fov: 34, shake: 0.2 }, { t: 5.5, pos: [6.5, 1.6, 10], look: 'salem', fov: 30, shake: 0.2 }, { t: 5.5, cut: true, follow: 'salem', pos: [0.8, 1.9, -3.4], look: [0, 1.4, 6], fov: 45, shake: 0.6 }, { t: 9, cut: true, follow: 'salem', pos: [0.45, 1.62, 1.4], look: [0, 1.58, 0], fov: 32, shake: 0.25 }],
      events: [{ t: 0, type: 'fade', dir: 'in', dur: 1.5 }, { t: 1.2, type: 'title', text: 'عند الفجر', sub: 'مأرب', style: 'title', dur: 3 }, { t: 9.6, type: 'title', text: 'هدف واحد في الوادي.', dur: 2 }] },
    { title: 'الضربة', duration: 11, place: { lat: 15.462, lon: 45.325, name: 'مأرب', ground: 'sand', flat: 220, plants: 0.5 }, sky: { preset: 'sunset', turn: 40, haze: 0.4 }, ambience: { sound: 'amb_desert', gain: 0.3 }, transition: { type: 'fade', dur: 1 },
      speed: [{ t: 3.7, rate: 0.2, ease: 0.15 }, { t: 4.8, rate: 1, ease: 0.6 }],
      actors: [
        { id: 'badr', at: [0, 0], facing: 180, stance: 'crouch', ready: 'aim', do: [{ t: 3, type: 'fire', target: 'tank' }] },
        { id: 'salem', at: [-2.6, 1.2], facing: 180, stance: 'crouch', do: [{ t: 7, type: 'stance', stance: 'stand' }, { t: 1, type: 'look', target: 'tank', dur: 6 }] },
        { id: 'tank', asset: 't72', name: 'دبابة', path: [{ t: 0, x: -40, z: -165 }, { t: 11, x: 45, z: -150 }], rolling: true },
      ],
      cameras: [{ t: 0, follow: 'tank', pos: [9, 2.2, 9], look: [0, 1.2, 0], fov: 38, shake: 0.5 }, { t: 2.4, cut: true, pos: [1.7, 1.5, 2.6], look: [0, 1.3, -20], fov: 42, shake: 0.3 }, { t: 3.55, cut: true, pos: [6, 3, -128], look: 'tank', fov: 40, shake: 0.4 }, { t: 7, cut: true, pos: [-1, 2, 6], look: [0, 3, -120], fov: 36, shake: 0.2 }, { t: 11, pos: [-1, 3.2, 8.5], look: [0, 4, -120], fov: 36, shake: 0.2 }],
      events: [{ t: 9.5, type: 'fade', dir: 'out', dur: 1.5 }] },
  ],
};

/** where the light comes from, so that faces can be lit and silhouettes planned */
const sun = (s) => { const [x, y, z] = s.sun, d = 180 / Math.PI; return `The sun stands in direction ${Math.round((Math.atan2(x, z) * d + 360) % 360)}, ${Math.round(Math.asin(Math.min(1, y / Math.hypot(x, y, z))) * d)} degrees high`; };

export function guide(lib, skies) {
  const items = [...lib.items.values()], sound = [...lib.sounds.values()], size = (id) => SIZES[id], name = (i) => ENGLISH[i.id] || i.name;
  const row = (i) => { const s = size(i.id), x = []; if (s && i.kind !== 'weapons' && i.kind !== 'characters') x.push(`${s[0]} m long, ${s[1]} wide, ${s[2]} high`); if (i.speed) x.push(`top speed ${i.speed} m/s`); if (i.weapon) x.push(`fires \`${i.weapon}\``); return `- \`${i.id}\`: ${name(i)}${x.length ? ' (' + x.join('; ') + ')' : ''}`; };
  const kinds = Object.keys(KIND).map((k) => { const L = items.filter((i) => i.kind === k); return L.length ? `### ${KIND[k]}\n${L.map(row).join('\n')}` : ''; }).filter(Boolean).join('\n\n');
  const tones = Object.keys(TONE).map((c) => { const L = sound.filter((s) => s.category === c); return L.length ? `- ${TONE[c]}: ${L.map((s) => `\`${s.id}\`${s.builtin ? '' : ` (${s.name})`}${s.seconds ? ` ${(+s.seconds).toFixed(1)}s` : ''}`).join(', ')}` : ''; }).filter(Boolean).join('\n');
  const motions = lib.motions.list(), groups = [...new Set(motions.map((m) => m.group))].map((g) => `- ${motions.filter((m) => m.group === g).map((m) => `\`${m.id.replace(/^cmu:|_Armature$/g, '')}\` ${m.dur.toFixed(1)}s`).join(', ')}`).join('\n');
  const guns = Object.entries(ORDNANCE).filter(([, o]) => o.mode !== 'lob' && o.gap).map(([k, o]) => `- \`${k}\`: ${{ direct: `flat fire, ${o.v0} m/s`, bullet: `bullets, ${o.v0} m/s`, arc: 'high arc; the shell needs several seconds, see below', missile: `missile, about ${o.speed} m/s${o.style === 'ballistic' ? ', climbs high first' : o.style === 'cruise' ? ', flies low' : ''}${o.air ? ', for aircraft' : ''}`, bomb: 'falls freely from the aircraft', ram: 'only for the asset shahed: the drone itself leaves its path, dives into the target at about 62 m/s and explodes' }[o.mode]}${o.kg ? `, ${o.kg} kg TNT` : ''}, ${o.gap} s between rounds${o.burst > 1 ? `, bursts of ${o.burst}` : ''}`).join('\n');
  const part = (t, k) => `### ${t}\n${table(typeof k === 'string' ? FIELDS[k] : k)}`;

  return `# Director's guide: Scenario Studio 3D

You are the director, cinematographer, choreographer and sound designer of a 3D film. You write the film as code. The user pastes your code into the app "Scenario Studio" (or opens it as a file), presses run, and the complete film is built: real 3D people with skeletons and physics, vehicles, aircraft, ships, real terrain, sound, cameras, titles. You never see the picture, so accuracy in positions and times matters most.

This guide describes everything the app can do. Use only the ids written here. Anything not listed does not exist.

## 1. How to answer the user

1. When the user asks for a film or a scene, answer with **one complete code block** of JSON in the format below, and nothing essential outside it. If you can create files, also give it as \`film.json\`.
2. Always send the whole film. Never shorten it with "..." or "the rest stays the same". If it is long, use fewer keys rather than cutting it off.
3. Write titles, subtitles and names in the user's language. Keep field names and ids in English exactly as listed.
4. If the request leaves things open, decide like a director and mention your choices in one or two lines. Ask only when the story itself is unclear.
5. If the user sends back a report from the app, each line names the exact place in the code and what is wrong. Fix all of them and send the whole film again.
6. When the user asks for a change, keep everything else identical, including ids.

## 2. The shape of a film

\`\`\`
{ "format": "${FORMAT}", "version": 1, "title": "...", "aspect": "16:9",
  "cast": { ... },              optional, people and machines that return in several scenes
  "music": { ... },             optional, through the whole film
  "scenes": [
    { "title": "...", "duration": 12, "place": {...}, "sky": {...}, "ambience": {...},
      "speed": [...], "transition": {...},
      "actors": [...], "cameras": [...], "events": [...] } ] }
\`\`\`

A single scene is a film with one entry in \`scenes\`. Every scene starts at its own time 0. Scenes play one after another.

JSON is preferred. For large numbers of actors you may write JavaScript instead, ending with a call of \`film({...})\`. Available there: \`range(n, i => ...)\`, \`random(a, b)\` (same values on every run), \`formation("line" | "column" | "wedge" | "grid" | "circle", n, { x, z, gap, facing })\` which returns n points \`{x, z}\`. No network, page or files. Example: \`film({ title: "...", scenes: [{ actors: formation("wedge", 7, { x: 0, z: 40, gap: 4, facing: 180 }).map((p, i) => ({ id: "s" + i, asset: "rifleman", path: [{ t: 0, ...p }, { t: 12, x: p.x, z: p.z - 18 }] })), ... }] })\`

## 3. Space, direction and time

- Metres and seconds. The centre of the place is x 0, z 0. **+x is east (right on a map), +z is south, -z is north.**
- Heights (y) are above the ground at that point, for actors, cameras, targets and explosions. Ground units need no y.
- **facing** in degrees: 0 looks towards +z (south), 90 towards +x (east), 180 towards -z (north), 270 towards -x (west). Something moving faces its direction of travel by itself.
- Keep the action within about 1500 m of the centre; aircraft and ships may come from up to 5000 m. The ground is level within \`flat\` metres of the centre. Outside it there are real hills that can hide things.
- Two actors must not share the same spot. Leave 1.5 m between people and one vehicle length between vehicles.
- Ships need water: choose \`lat\`/\`lon\` at sea, \`"flat": 0\` and \`"plants": 0\`.
- Travel time = distance / speed. People: walk 1.35 m/s, jog 2.6, run 4.2, sprint 6. Vehicles in the field 5 to 12, on a road up to their top speed. Helicopters 30 to 60, jets 150 to 230, ships 5 to 15. Legs, wheels, tracks, suspension, banking and rotors follow the path by themselves.
- Paths are smooth curves through the points; people and vehicles start and stop softly at the ends unless \`rolling\` is true.

## 4. Fields

${part('film', 'film')}

${part('music (film or scene)', 'score')}

${part('scene', 'scene')}

${part('place', 'place')}

${part('sky', 'sky')}

${part('ambience', 'ambience')}

${part('speed', 'speed')}

${part('transition', 'transition')}

${part('actor', 'actor')}

${part('actor.sounds', 'sounds')}

${part('a step of actor.path', 'step')}

${part('camera', 'camera')}

## 5. Actions (\`actor.do\`)

Every action has \`t\` (scene seconds) and \`type\`.

${Object.entries(ACTIONS).map(([k, s]) => `**${k}**\n${table(s)}`).join('\n\n')}

Notes
- People walk, run, turn, crouch-walk, aim and recoil by themselves from path, stance and ready. Use \`clip\` for special movement only.
- Someone who fires turns towards the target alone; give him \`"ready": "aim"\` before that.
- A hand grenade is in the air for 1 to 2 s and explodes about 3 to 4 s after the throw begins; 35 m is the longest throw.
- Bullets and shells really hit: a person who is hit falls with physics, a vehicle burns and explodes. \`"lethal": false\` makes shooting miss, \`invulnerable\` protects an actor. Explosions hurt whoever is near, so keep important people out of range: grenade 6 m, tank shell 12 m, artillery 25 m, bomb 60 m.
- After death an actor does nothing more. Do not give him later actions.
- \`fire\` with a shoulder missile (\`javelin\`, \`kornet\`, \`igla\`) shoots one missile. \`igla\`, \`sam\` and \`aam\` are for aircraft in the air.
- When something fires at a moving target it aims ahead, so the target must keep to its path.

Ordnance (\`fire.weapon\` of vehicles, aircraft and ships)
${guns}

When does it hit? With d the distance in metres: \`cannon\`, \`autocannon\`, \`hmg\` and rifles d / 900 s (nearly at once); \`atgm\` (also javelin and kornet) d / 175; \`agm\` d / 285; \`aam\` d / 540; \`sam\` d / 450, at least 1.6; \`manpads\` (igla) d / 390, at least 1.6; \`cruise\` d / 205; \`rocket\` d / 280; \`kamikaze\` d / 62; \`ballistic\` d / 200; \`howitzer\` 0.42 x the square root of d (1000 m: 13 s); \`mortar\` 0.61 x the square root of d. Vehicles fire at the time you write if their turret is already turned; give a \`look\` at the target 2 s before. Put the camera at the target before the hit. If an explosion must happen exactly on time, use an \`explosion\` event.

Bones for \`pose\`: ${BONES.join(', ')}. The angles are added on top of what the body is doing at that moment, and every bone takes its children along (turning \`lUpperArm\` moves the forearm and hand too). For an arm that hangs down, -x swings it forward and up, and -z (right arm) or +z (left arm) lifts it sideways. Example, an unarmed man raising his right hand: \`"bones": { "rUpperArm": [-150, 0, 0] }\`. For the legs, -x lifts the thigh forward and +x bends the knee.

## 6. Events (\`scene.events\`)

Every event has \`t\` and \`type\`.

${Object.entries(EVENTS).map(([k, s]) => `**${k}**\n${table(s)}`).join('\n\n')}

Engines, footsteps, shots, flying shells, explosions and falling bodies make their own sound with correct distance. Add \`sound\` events only for what is extra.

## 7. Cameras

- The first key of a shot has \`"cut": true\`. Keys after it without \`cut\` move the same camera smoothly. One key alone is a fixed camera (or, with \`follow\`, one that travels along).
- The key at \`t: 0\` must exist, otherwise the first one is moved to 0.
- \`look\` with an actor id keeps the camera on him while he moves. Best for most shots.
- \`follow\` moves the camera with the actor; \`pos\` and \`look\` are then offsets from him: +z ahead of him, -z behind him, +x his left, -x his right. Example over the shoulder: \`{ "t": 4, "cut": true, "follow": "salem", "pos": [-0.7, 1.75, -2.2], "look": [0, 1.5, 8], "fov": 45 }\`. Face close-up: \`"pos": [0.35, 1.65, 1.2], "look": [0, 1.6, 0], "fov": 30\`.
- For close-ups of a standing person look at y 1.6, crouching 1.0, prone 0.3. Keep the camera at least 0.8 m from faces and one vehicle length from vehicles.
- \`shot\` with \`of\` does the framing for you: close, back, side, low, orbit, push, air. Use it when unsure.
- Never place a camera inside an actor or prop, and check that no building or hill stands between camera and subject.

Directing advice: a shot lasts 2 to 6 seconds. Begin a scene wide so the place is understood, then go closer. Vary size and height from shot to shot. Stay on one side of the line between two opponents. Cut on movement. Show cause, then effect: he fires, the missile flies, the target is hit. Use long lenses (fov 15 to 30) for far things and faces, wide ones (50 to 70) for space and speed. Leave a quiet moment after a big one.

## 8. Slow motion, fast motion, freeze

\`speed\` changes how fast scene time runs; you keep writing all times in scene seconds. \`[{ "t": 5, "rate": 0.25, "ease": 0.3 }, { "t": 6.2, "rate": 1, "ease": 0.5 }]\` shows the 1.2 scene seconds from 5 to 6.2 about four times slower, so they take nearly 5 real seconds. Sound slows down too. \`{ "t": 8, "freeze": 1.5 }\` stops the picture. Use it once or twice in a film, around the decisive moment.

## 9. What is available

${kinds}

### Skies
${skies.map((s) => `- \`${s.id}\`${SKY[s.id] ? `: ${SKY[s.id]}` : ''}. ${sun(s)}`).join('\n')}

The direction is counted like \`facing\`; \`turn\` is added to it. An actor whose facing equals the direction of the sun has light on the face; a camera looking that way gets a silhouette. Any sky becomes night with \`night\` 0.85 to 1 (0.5 is dusk).

### Ready-made places for \`place.preset\`
A preset sets soil, slope, plants and sky at once; write the other place fields next to it only to override. The ones marked "builds" also put the buildings, tents or sandbags of that place on the ground by themselves, around the middle of the set (within about the radius given). Those buildings are ordinary props: a camera can stand between them and an explosion can throw them about.

${Object.entries(PRESETS).map(([id, p]) => `- \`${id}\`: ${p.name} — ${p.doc}. soil \`${p.ground}\`, sky \`${p.sky}\`${p.night ? `, night ${p.night}` : ''}${p.set ? `. Builds: ${SETDOC[p.set]}` : ''}`).join('\n')}

### Sounds
${tones}

### Motions for \`clip\`
Those with names like walk, run, strafe are movement cycles; for travelling use \`path\` instead.
${groups}

### Cities for \`place.city\`
${CITIES.map((c) => `${c[0]} (${c[1].toFixed(2)}, ${c[2].toFixed(2)})`).join(', ')}

Any other place on Earth: give \`lat\`, \`lon\` and \`name\`.

## 10. A complete example with two scenes

\`\`\`json
${text(EXAMPLE)}
\`\`\`

## 11. Check before you answer

- Is it valid JSON: double quotes, no comments, no trailing commas, all brackets closed?
- Does every id used in \`target\`, \`look\`, \`follow\`, \`of\` and \`at\` exist among the actors **of the same scene**? Is every actor id unique there?
- Does every asset, weapon, sound, motion and sky id appear in this guide?
- Does each path have rising times and believable speeds?
- Does every scene have a camera at 0, and is the subject where the camera looks at that moment?
- Is \`duration\` long enough for the last action, and is nothing placed after it?
- Up to about 25 people and 12 vehicles per scene run well on a phone.
`;
}
