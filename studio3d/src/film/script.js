/**
 * The film as text. A film script is plain data (see guide.js for the manual given to AI models): what an AI or a person
 * writes is checked here field by field and turned into a project, and any project can be written back as a script.
 * FIELDS is the single description of the format: the reader, the writer and the manual all follow it.
 */
import { clamp, uid } from '../lib/util.js';
import { newProject, ORDNANCE } from './film.js';
import { STANCES, READY } from './soldier.js';
import { EXPRESSIONS } from '../rig/character.js';
import { BI } from '../rig/bones.js';
import { GROUNDS } from '../world/terrain.js';
import { PASSAGES } from './export.js';
import { SHOTS } from './shots.js';
import CITIES from '../world/cities.json';
import { PRESETS, PRESET_NAMES, presetPlace, presetSky, presetSet } from '../world/places.js';

export const FORMAT = 'scenario-studio', DEG = 180 / Math.PI;
export const ASPECTS = { '16:9': 16 / 9, '2.39:1': 2.39, '4:3': 4 / 3, '9:16': 9 / 16, '1:1': 1 };
const N = (min, max, doc, x = {}) => ({ k: 'num', min, max, doc, ...x }), B = (doc, x = {}) => ({ k: 'bool', doc, ...x }), T = (doc, x = {}) => ({ k: 'text', doc, ...x }), E = (of, doc, x = {}) => ({ k: 'enum', of: Array.isArray(of) ? of : Object.keys(of), doc, ...x }), ID = (k, doc, x = {}) => ({ k, doc, ...x }), O = (spec, doc, x = {}) => ({ k: 'obj', spec, doc, ...x }), L = (spec, doc, x = {}) => ({ k: 'list', spec, doc, ...x });
const time = N(0, 3600, 'scene time in seconds', { req: true }), dur = (d) => N(0.02, 3600, 'length in seconds', { def: d }), target = (doc) => ID('point', doc, { ref: true });

const SOUNDS = { move: ID('sound', 'engine or movement loop'), launch: ID('sound', 'each shot'), impact: ID('sound', 'where its shots hit'), destroy: ID('sound', 'when it is destroyed'), die: ID('sound', 'when a person falls') };
export const ACTIONS = {
  fire: { target: target('what to shoot at'), dur: dur(1), count: N(1, 400, 'number of rounds or missiles; without it automatic weapons fire bursts for the whole dur'), weapon: E(ORDNANCE, 'vehicles, aircraft and ships only: which ordnance to use, if not the usual one'), spread: N(0, 20, 'inaccuracy, 1 is normal, 0 is perfect', { def: 1 }), lethal: B('false: bullets never hit the target', { def: true }), kg: N(0.05, 2000, 'warhead of missiles in kg TNT'), speed: N(0.1, 5, 'missile speed factor', { def: 1 }) },
  throw: { target: target('where the hand grenade lands'), kg: N(0.05, 50, 'explosive in kg TNT', { def: 0.35 }), speed: N(0.3, 3, 'speed of the arm', { def: 1 }) },
  clip: { clip: ID('clip', 'motion id', { req: true }), dur: dur(), speed: N(0.1, 5, 'playing speed', { def: 1 }), fade: N(0, 5, 'blend in and out, seconds', { def: 0.25 }), from: N(0, 60, 'start this far into the motion'), part: E(['full', 'upper'], 'upper: arms and torso only, legs keep walking'), hold: B('stay in the last pose') },
  pose: { bones: { k: 'bones', doc: '{ boneName: [x, y, z] } rotations in degrees around the body axes: +x bends forward, +y turns left, +z leans to the right side', req: true }, hips: { k: 'vec', n: 3, doc: 'move the hips [x, y, z] in metres' }, dur: dur(1), fade: N(0, 5, 'blend, seconds', { def: 0.25 }), hold: B('stay in the pose until dur ends without blending out') },
  stance: { stance: E(STANCES, 'body'), ready: E(READY, 'weapon') },
  look: { target: target('person: head turns to it; vehicle: turret turns to it'), dur: dur(3) },
  face: { face: E(EXPRESSIONS, 'expression', { req: true }), dur: dur(2) },
  talk: { dur: dur(2), sound: ID('sound', 'recorded voice; the lips follow it. Without it the lips move silently') },
  sound: { sound: ID('sound', 'sound made by this actor', { req: true }), gain: N(0, 4, 'loudness', { def: 1 }) },
  die: { push: { k: 'vec', n: 3, doc: 'push on the chest [x, y, z] in newton-seconds, about 30 to 120' }, },
  destroy: { cookoff: B('tank turret flies off (true) or stays (false)') },
};
export const EVENTS = {
  explosion: { at: target('where; its height is above the ground'), kg: N(0.05, 5000, 'kg TNT: grenade 0.35, tank shell 6, artillery 11, bomb 220', { def: 10 }), sound: ID('sound', 'another sound than the usual') },
  title: { text: T('the words, any language', { req: true }), sub: T('smaller second line'), style: E(['title', 'sub', 'place'], 'title: middle of the picture; sub: subtitle at the bottom; place: name of the place in the lower corner', { def: 'sub' }), dur: dur(3) },
  sound: { sound: ID('sound', 'sound id', { req: true }), gain: N(0, 4, 'loudness', { def: 1 }), at: target('where it comes from; without it, it is heard everywhere'), dur: N(0.05, 600, 'cut or loop the sound to this length'), pitch: N(0.2, 4, 'playing speed of the sound', { def: 1 }) },
  fade: { dir: E(['in', 'out'], 'in: from the colour to the picture; out: from the picture to the colour, which stays until a later fade in', { def: 'in' }), dur: dur(1), color: ID('color', 'colour', { def: '#000000' }) },
};
export const FIELDS = {
  film: { title: T('name of the film', { req: true }), aspect: E(ASPECTS, 'picture shape', { def: '16:9' }), bars: N(1.4, 3, 'black cinema bars for this ratio, for example 2.39'), music: O('score', 'music through the whole film'), cast: { k: 'cast', doc: '{ id: { asset, weapon, name, ... } } people and machines that appear in several scenes; a scene then needs only { "id": "..." } plus their path and actions' }, scenes: L('scene', 'the scenes in order', { req: true }) },
  score: { sound: ID('sound', 'sound id', { req: true }), gain: N(0, 3, 'loudness', { def: 0.5 }), loop: B('start again when it ends', { def: true }) },
  scene: { title: T('name of the scene'), duration: N(0.5, 1800, 'length in scene seconds; without it, the last thing that happens plus one second'), place: O('place', 'where on Earth'), sky: O('sky', 'sky and light'), ambience: O('ambience', 'background sound'), music: O('score', 'music of this scene only, instead of the film music'), shake: B('explosions shake the camera', { def: true }), speed: L('speed', 'slow motion, fast motion, freeze'), transition: O('transition', 'how this scene begins after the one before it'), actors: L('actor', 'people, vehicles, aircraft, ships, props'), cameras: L('camera', 'camera keys'), events: L('event', 'explosions, titles, sounds, fades') },
  place: { city: T('one of the city names listed below, instead of lat and lon'), lat: N(-85, 85, 'latitude of the centre'), lon: N(-180, 180, 'longitude of the centre'), name: T('name to show'), terrain: E(['real', 'flat'], 'real mountains and coasts of the place, or a neutral plain', { def: 'real' }), preset: E(PRESET_NAMES, 'a ready-made place: it sets soil, sky and plants, and some of them also put buildings and sandbags on the ground. Anything written next to it overrides what it sets'), ground: E(GROUNDS, 'soil', { def: 'gravel_desert' }), rock: E(GROUNDS, 'slopes', { def: 'desert_rock' }), flat: N(0, 1500, 'radius in metres around the centre that is levelled, so that actors stand on even ground', { def: 160 }), relief: N(0.1, 4, 'exaggerates heights', { def: 1 }), plants: N(0, 2, 'amount of plants and stones', { def: 0.4 }), satellite: B('real satellite picture on the ground (needs internet)') },
  sky: { preset: ID('sky', 'sky id', { def: 'desert_day' }), turn: N(-720, 720, 'turns sky and sun, degrees', { def: 0 }), exposure: N(0.2, 4, 'brightness of the picture', { def: 1 }), haze: N(0, 2, 'dust and fog', { def: 0.3 }), night: N(0, 1, '0 day, 1 deep night', { def: 0 }) },
  ambience: { sound: ID('sound', 'sound id, or "" for silence', { req: true, empty: true }), gain: N(0, 3, 'loudness', { def: 0.35 }) },
  speed: { t: time, rate: N(0.02, 16, 'from t on: 1 normal, 0.25 four times slower, 3 three times faster. Stays until the next entry'), ease: N(0, 20, 'scene seconds taken to reach the rate, for a soft speed ramp', { def: 0 }), freeze: N(0.05, 60, 'instead of rate: the picture stands still for so many real seconds') },
  transition: { type: E(PASSAGES, 'cut, fade (through black), white (through white), dissolve, wipe', { def: 'cut' }), dur: N(0.1, 10, 'real seconds', { def: 1 }) },
  actor: { id: T('your own short id, unique in the scene', { req: true }), asset: ID('asset', 'one of the ids in section 9; required unless the cast names it'), name: T('name to show in the app'), weapon: ID('weapon', 'people: weapon id'), stance: E(STANCES, 'people: body at the start', { def: 'stand' }), ready: E(READY, 'people: weapon at the start (relaxed: on the back)', { def: 'ready' }), face: E(EXPRESSIONS, 'people: lasting expression', { def: 'neutral' }), at: { k: 'point', doc: 'position of something that does not travel, instead of path' }, facing: N(-720, 720, 'with at: direction in degrees'), path: L('step', 'the way it travels'), do: L('action', 'what it does'), paint: ID('color', 'vehicles, aircraft, ships: paint colour'), scale: N(0.05, 20, 'size of machines and props', { def: 1 }), enter: N(0, 3600, 'appears at this time'), exit: N(0, 3600, 'disappears at this time'), hidden: B('not shown'), sounds: O('sounds', 'replaces its sounds'), engine: B('false: engine and rotors stand still', { def: true }), reverse: B('vehicle drives backwards'), rolling: B('is already moving at its first point and still moving at its last, instead of starting and stopping there'), hover: B('keeps its facing while it moves (helicopters)'), coast: B('false: aircraft and ships stop at the last point instead of flying on', { def: true }), invulnerable: B('cannot be hurt'), tracer: E(['red', 'green'], 'colour of tracer bullets', { def: 'red' }), recorded: { k: 'raw', doc: 'motion recorded by driving in the app; do not write this yourself' } },
  sounds: SOUNDS,
  step: { t: N(0, 3600, 'arrives here at this scene time'), speed: N(0.05, 1000, 'instead of t: metres per second from the point before'), x: N(-30000, 30000, 'metres east', { req: true }), z: N(-30000, 30000, 'metres south', { req: true }), y: N(-500, 20000, 'height above the ground in metres; aircraft need it', { def: 0 }), facing: N(-720, 720, 'direction in degrees once it stands here'), stop: B('comes to a full stop here before going on') },
  camera: { t: time, cut: B('true: a new shot starts here. false: the camera travels here from the key before'), pos: { k: 'vec', n: 3, doc: '[x, y, z] in metres, y above the ground there. With follow: offset from the actor' }, look: ID('point', 'actor id, or [x, y, z]. With follow: offset from the actor', { ref: true }), follow: ID('actor', 'the camera travels with this actor'), heading: B('with follow: offsets turn with the actor', { def: true }), fov: N(2, 120, 'vertical angle of view in degrees: 60 wide, 38 normal, 18 tele', { def: 40 }), lens: N(8, 400, 'focal length in mm instead of fov'), roll: N(-180, 180, 'tilt in degrees', { def: 0 }), shake: N(0, 5, 'hand-held movement: 0 tripod, 0.4 calm hand, 1.5 running', { def: 0.2 }), stop: B('the camera comes to rest here before going on'), shot: E(SHOTS, 'ready-made shot instead of pos and look: ' + Object.keys(SHOTS).join(', ')), of: ID('actor', 'with shot: its subject'), dur: N(0.1, 600, 'with shot: length, otherwise up to the next key'), absolute: B('heights are measured from the centre of the place, not from the ground below') },
  action: { t: time }, event: { t: time },
};
const ALIAS = { action: { type: ['action', 'act', 'kind'], dur: ['duration'], t: ['time', 'at_time', 'start'] }, event: { type: ['event', 'kind'], dur: ['duration'], t: ['time', 'start'], at: ['pos', 'position', 'target'] }, actor: { do: ['actions', 'acts'], path: ['keys', 'route', 'waypoints'], facing: ['yaw'], at: ['pos', 'position'] }, camera: { t: ['time'], look: ['target', 'lookAt', 'tgt'], shake: ['hand', 'handheld'] }, scene: { cameras: ['cams', 'camera'], duration: ['dur', 'length'], title: ['name'], events: ['effects'] }, film: { title: ['name'] }, step: { t: ['time'], facing: ['yaw', 'heading'] }, transition: { dur: ['duration'] }, place: { flat: ['flatten'], plants: ['scatter'] }, speed: { t: ['time'], rate: ['speed', 'v'] } };

const near = (w, list) => { const d = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }; const a = String(w).toLowerCase(), g = list.map((x) => [x, String(x).toLowerCase().includes(a) && a.length > 2 ? 0.5 : d(a, String(x).toLowerCase())]).sort((x, y) => x[1] - y[1])[0]; return g && g[1] <= Math.max(2, a.length * 0.4) ? g[0] : null; };
const show = (v) => { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.length > 40 ? s.slice(0, 38) + '…' : s; };

class Reader {
  constructor(lib, skies) { this.lib = lib; this.skies = skies; this.errors = []; this.notes = []; }
  bad(path, m) { if (this.errors.length < 60 && !this.errors.some((e) => e.path === path)) this.errors.push({ path, m }); return undefined; }
  note(path, m) { if (this.notes.length < 60) this.notes.push({ path, m }); }
  hint(w, list) { const n = near(w, list); return n ? ` هل تقصد "${n}"؟` : ''; }
  /** one object against its description; actors is the set of ids that may be referred to */
  obj(v, name, path, actors, spec = FIELDS[name]) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return void this.bad(path, `المتوقع كائن { } والموجود ${show(v)}`);
    const o = {}, al = ALIAS[name] || {}, src = { ...v };
    for (const k in al) if (src[k] === undefined && spec[k]) for (const a of al[k]) if (src[a] !== undefined && !spec[a]) { src[k] = src[a]; delete src[a]; break; }
    for (const k in src) if (!spec[k]) { if (!['type', '$schema', 'comment', 'note', 'notes'].includes(k)) this.note(`${path}.${k}`, `حقل غير معروف، تُجوهل.${this.hint(k, Object.keys(spec))}`); }
    for (const k in spec) { const s = spec[k]; if (src[k] === undefined || src[k] === null) { if (s.req) this.bad(`${path}.${k}`, 'حقل مطلوب ناقص'); continue; } const r = this.val(src[k], s, `${path}.${k}`, actors); if (r !== undefined) o[k] = r; }
    return o;
  }
  val(v, s, path, actors) {
    const lib = this.lib;
    switch (s.k) {
      case 'num': { const n = typeof v === 'string' && v.trim() !== '' ? +v : v; if (typeof n !== 'number' || !Number.isFinite(n)) return this.bad(path, `المتوقع رقم والموجود ${show(v)}`); if (n < s.min || n > s.max) { this.note(path, `${n} خارج المدى ${s.min} إلى ${s.max}، فقُرّب إليه`); return clamp(n, s.min, s.max); } return n; }
      case 'bool': return typeof v === 'boolean' ? v : v === 1 || v === 'true' ? true : v === 0 || v === 'false' ? false : this.bad(path, `المتوقع true أو false والموجود ${show(v)}`);
      case 'text': return typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 600) : this.bad(path, `المتوقع نص والموجود ${show(v)}`);
      case 'enum': if (s.of.includes(v)) return v; return this.bad(path, `القيمة ${show(v)} غير موجودة.${this.hint(v, s.of)} المتاح: ${s.of.join(', ')}`);
      case 'color': { if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase(); if (typeof v === 'string' && /^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1).toLowerCase()].map((c) => c + c).join(''); const n = typeof v === 'string' && NAMED[v.toLowerCase()]; return n || this.bad(path, `المتوقع لون مثل "#8a7d5a" والموجود ${show(v)}`); }
      case 'vec': return Array.isArray(v) && v.length === s.n && v.every((x) => typeof x === 'number' && Number.isFinite(x)) ? v : this.bad(path, `المتوقع ${s.n} أرقام مثل [0, 1.7, 5] والموجود ${show(v)}`);
      case 'obj': return s.spec === 'ambience' || s.spec === 'score' ? this.obj(typeof v === 'string' ? { sound: v } : v, s.spec, path, actors) : s.spec === 'transition' && typeof v === 'string' ? this.obj({ type: v }, s.spec, path) : this.obj(v, s.spec, path, actors);
      case 'list': return v; // read by the caller, which knows the actors
      case 'cast': return v && typeof v === 'object' && !Array.isArray(v) ? v : this.bad(path, 'المتوقع كائن { }');
      case 'raw': return v;
      case 'bones': { if (!v || typeof v !== 'object') return this.bad(path, 'المتوقع كائن { }'); const o = {}; for (const b in v) { if (BI[b] === undefined) { this.bad(`${path}.${b}`, `لا يوجد عظم بهذا الاسم.${this.hint(b, Object.keys(BI))}`); continue; } const r = this.val(v[b], { k: 'vec', n: 3 }, `${path}.${b}`); if (r) o[b] = r; } return o; }
      case 'sound': { if (v === '' && s.empty) return ''; if (lib.sounds.has(v)) return v; return this.bad(path, `لا يوجد صوت ${show(v)}.${this.hint(v, [...lib.sounds.keys()])}`); }
      case 'clip': { const M = lib.motions; if (M.has(v)) return v; const all = M.list().map((m) => m.id), m = all.find((x) => x.split('@')[0] === v || x.replace(/^cmu:|_Armature$/g, '') === v); return m || this.bad(path, `لا توجد حركة ${show(v)}.${this.hint(v, all)} قائمة الحركات في دليل المخرج.`); }
      case 'sky': { const ids = this.skies.map((x) => x.id); return ids.includes(v) ? v : this.bad(path, `لا توجد سماء ${show(v)}. المتاح: ${ids.join(', ')}`); }
      case 'asset': case 'weapon': { const it = lib.item(v), ok = it && (s.k === 'weapon' ? it.kind === 'weapons' : it.kind !== 'motions'); if (ok) return v; if (s.k === 'weapon' && (v === '' || v === 'none')) return ''; const ids = [...lib.items.values()].filter((i) => (s.k === 'weapon' ? i.kind === 'weapons' : i.kind !== 'motions')).map((i) => i.id); return this.bad(path, `لا يوجد أصل ${show(v)}.${this.hint(v, ids)}`); }
      case 'actor': return actors?.has(v) ? v : this.bad(path, `لا يوجد عنصر باسم ${show(v)} في هذا المشهد.${this.hint(v, [...(actors || [])])}`);
      case 'point': { // actor id, [x, z], [x, y, z] or { point, absolute }
        if (typeof v === 'string') return s.ref ? (actors?.has(v) ? { a: v } : this.bad(path, `لا يوجد عنصر باسم ${show(v)} في هذا المشهد.${this.hint(v, [...(actors || [])])}`)) : this.bad(path, 'المتوقع موضع [x, z]');
        const q = Array.isArray(v) ? v : v?.point || (typeof v?.x === 'number' && [v.x, v.y ?? 0, v.z]); if (!Array.isArray(q) || (q.length !== 3 && q.length !== 2) || !q.every((x) => typeof x === 'number' && Number.isFinite(x))) return this.bad(path, `المتوقع ${s.ref ? 'اسم عنصر أو ' : ''}[x, y, z] والموجود ${show(v)}`);
        return { p: q.length === 2 ? [q[0], 0, q[1]] : [...q], abs: !!v.absolute };
      }
    }
  }
  list(v, name, path, f) { if (v === undefined) return []; if (!Array.isArray(v)) { this.bad(path, 'المتوقع قائمة [ ]'); return []; } return v.map((x, i) => f(x, `${path}[${i}]`, i)).filter(Boolean); }
}
const NAMED = { black: '#000000', white: '#ffffff', red: '#a33a2f', green: '#4b5a3a', sand: '#b79f74', tan: '#a8926a', olive: '#4d5236', grey: '#7a7f82', gray: '#7a7f82', brown: '#5c4a35', blue: '#3b5468', navy: '#26323d' };

// --- text -> data ------------------------------------------------------------------------------------------------------------
/** An AI answers with prose around the code: take the code. */
export function extract(text) {
  let s = text.replace(/^\uFEFF/, '').trim(); const F = [...s.matchAll(/```[^\n`]*\n([\s\S]*?)```/g)].map((m) => m[1].trim()); if (F.length) return F.sort((a, b) => b.length - a.length)[0];
  const open = /```[^\n`]*\n([\s\S]*)$/.exec(s); if (open) return open[1].trim();
  if (!/^[[{]/.test(s) && !/\b(film|scene|const|let|var|function|export|return|for|while)\b\s*[\w({[]/.test(s)) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a >= 0 && b > a) s = s.slice(a, b + 1); } return s;
}

/** Runs in a worker of its own without network, storage, page or Android bridge; stopped after eight seconds. */
const WORKER = `(() => { const post = self.postMessage.bind(self), listen = self.addEventListener.bind(self);
for (let o = self; o; o = Object.getPrototypeOf(o)) for (const k of ['fetch','XMLHttpRequest','WebSocket','WebSocketStream','WebTransport','EventSource','importScripts','indexedDB','caches','Worker','SharedWorker','BroadcastChannel','navigator','Request','Response','postMessage','createImageBitmap','Notification','FileReaderSync','webkitRequestFileSystem','webkitRequestFileSystemSync','cookieStore','RTCPeerConnection','OffscreenCanvas']) { try { delete o[k]; } catch {} try { if (k in o) Object.defineProperty(o, k, { value: undefined }); } catch {} }
listen('message', (e) => { let seed = 1, v; const log = [], scenes = [];
  const random = (a = 1, b) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
  const H = { film: (x) => (v = x), scene: (x) => (scenes.push(x), x), random, range: (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n)), formation: (kind, n, { x = 0, z = 0, gap = 3, facing = 0 } = {}) => Array.from({ length: n }, (_, i) => { const m = (n - 1) / 2, c = Math.ceil(Math.sqrt(n)), [a, b] = kind === 'column' ? [0, -i * gap] : kind === 'wedge' ? [(i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap, -Math.ceil(i / 2) * gap] : kind === 'grid' ? [(i % c - (c - 1) / 2) * gap, -Math.floor(i / c) * gap] : kind === 'circle' ? [Math.sin(i / n * 6.283185) * gap * n / 6.283185, Math.cos(i / n * 6.283185) * gap * n / 6.283185] : [(i - m) * gap, 0], r = facing * Math.PI / 180, s = Math.sin(r), k = Math.cos(r); return { x: +(x + a * k + b * s).toFixed(2), z: +(z - a * s + b * k).toFixed(2) }; }) };
  const con = { log: (...a) => log.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')) }; con.info = con.warn = con.error = con.debug = con.log;
  try { const code = e.data, names = [...Object.keys(H), 'console', 'module'], module = { exports: undefined }, args = [...Object.values(H), con, module]; let f; try { f = new Function(...names, '"use strict"; return (\\n' + code.replace(/;\\s*$/, '') + '\\n)'); } catch { f = new Function(...names, '"use strict";\\n' + code.replace(/^\\s*export\\s+default\\s+/m, 'module.exports = ')); }
    let r = f(...args); if (typeof r === 'function') r = r(); r = module.exports ?? v ?? (r && typeof r === 'object' ? r : undefined) ?? (scenes.length ? { title: 'فيلم', scenes } : undefined); if (typeof r === 'function') r = r(); if (r === undefined) throw new Error('الكود لم يُنتج فيلماً. يجب أن ينتهي باستدعاء film({ ... })');
    post(JSON.stringify({ ok: r, log: log.slice(0, 20) }));
  } catch (x) { const l = /<anonymous>:(\\d+):/.exec(x.stack || ''); post(JSON.stringify({ err: String(x.message || x) + (l && +l[1] > 3 ? ' (السطر ' + (+l[1] - 3) + ')' : ''), log })); } }); })();`;
function script(code) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })), w = new Worker(u), end = (f, x) => { clearTimeout(t); w.terminate(); URL.revokeObjectURL(u); f(x); }, t = setTimeout(() => end(no, new Error('توقف الكود: استغرق أكثر من ثماني ثوانٍ، وقد تكون فيه حلقة لا تنتهي.')), 8000); w.onmessage = (e) => { const r = JSON.parse(e.data); r.err ? end(no, new Error(r.err)) : end(ok, r.ok); }; w.onerror = (e) => end(no, new Error(e.message || 'خطأ في الكود')); w.postMessage(code); });
}
/** Code in any of the accepted forms -> plain data. JSON first; anything else runs as a script. */
export async function evaluate(text) {
  const code = extract(text); if (!code) throw new Error('لا يوجد كود.'); let why; try { return JSON.parse(code); } catch (e) { why = e; }
  const cut = /Unexpected end|Unterminated/i.test(why.message) ? ' يبدو الكود مقطوعاً من آخره. اطلب من النموذج إرساله كاملاً.' : '';
  try { return await script(code); } catch (e) { if (/^\s*[[{]/.test(code)) { if (/[“”„]/.test(code)) try { return JSON.parse(code.replace(/[“”„]/g, '"')); } catch { /* report the first problem */ } throw new Error((/Unexpected|Invalid|missing|Unterminated/i.test(e.message) ? 'خطأ في كتابة الكود: ' + why.message + '.' : e.message) + cut); } throw e; }
}

// --- data -> film --------------------------------------------------------------------------------------------------------------
const FLY = ['jet', 'heli', 'prop'], r3 = (v) => +(+v).toFixed(3);
/** Reads a script. Returns { movie, errors, notes }; movie is null when there are errors. */
export function read(data, lib, skies) {
  const R = new Reader(lib, skies); let d = data; if (Array.isArray(d)) d = { title: 'فيلم', scenes: d }; else if (d?.film && !d.scenes) d = d.film; else if (d?.scene && !d.scenes) d = { title: d.scene.title || 'مشهد', scenes: [d.scene] };
  if (d && typeof d === 'object' && !d.scenes && (d.actors || d.cameras || d.cams) && !(d.actors && d.place?.mode)) d = { title: d.title || 'مشهد', aspect: d.aspect, scenes: [d] };
  if (d?.actors && d.place?.mode && Array.isArray(d.cams)) return { movie: asMovie({ ...d, id: uid('film_') }), errors: [], notes: [] }; // a project file saved by earlier versions
  if (d?.v === 2 && d.scenes?.[0]?.cams) return { movie: { ...d, id: uid('film_') }, errors: [], notes: [] };
  if (d && typeof d === 'object') { d = { ...d }; for (const k of ['format', 'version', 'studio']) delete d[k]; if (!d.title && !d.name) d.title = 'فيلم'; }
  const f = R.obj(d, 'film', 'film', null) || {}, scenes = R.list(f.scenes, 'scene', 'scenes', (s, p, i) => scene(R, s, p, i, f)); if (Array.isArray(f.scenes) && !f.scenes.length) R.bad('scenes', 'القائمة فارغة');
  if (R.errors.length || !scenes.length) return { movie: null, errors: R.errors.length ? R.errors : [{ path: 'film', m: 'لا توجد مشاهد' }], notes: R.notes };
  const aspect = ASPECTS[f.aspect || '16:9']; for (const s of scenes) { s.aspect = aspect; if (f.bars) s.bars = f.bars; }
  return { movie: { v: 2, id: uid('film_'), name: f.title, scenes, ...(f.music && { music: f.music.sound, musicGain: f.music.gain ?? 0.5, musicLoop: f.music.loop ?? true }) }, errors: [], notes: R.notes };
}

function scene(R, raw, path, index, film) {
  const s = R.obj(raw, 'scene', path, null); if (!s) return null; const p = newProject(), lib = R.lib; p.name = s.title || `المشهد ${index + 1}`; p.events = [];
  const cast = film.cast || {}, ids = new Set(); let end = 0; const upto = (t) => { end = Math.max(end, t || 0); };
  const rawActors = R.list(s.actors, 'actor', path + '.actors', (a, q) => { if (!a || typeof a !== 'object') return void R.bad(q, 'المتوقع كائن { }'); const id = String(a.id ?? ''); if (id && ids.has(id)) R.bad(q + '.id', `الاسم "${id}" مكرر في المشهد`); ids.add(id); return { a: cast[id] ? { ...cast[id], ...a } : a, q: `${q}${id ? `(${id})` : ''}` }; });
  // place, sky, sound
  if (s.place) { const l = s.place; let c = null; if (l.city) { const e = CITIES.find((x) => x[0] === l.city) || CITIES.find((x) => x[0].includes(l.city) || l.city.includes(x[0])); if (e) c = e; else if (l.lat === undefined) R.bad(path + '.place.city', `المدينة "${l.city}" ليست في القائمة.${R.hint(l.city, CITIES.map((x) => x[0]))} اكتب lat و lon بدلاً منها.`); } if ((l.lat === undefined) !== (l.lon === undefined)) R.bad(path + '.place', 'يجب كتابة lat و lon معاً'); Object.assign(p.place, { name: l.name || l.city || (c ? c[0] : l.lat !== undefined ? '' : p.place.name), lat: l.lat ?? c?.[1] ?? p.place.lat, lon: l.lon ?? c?.[2] ?? p.place.lon, mode: l.terrain || 'real', ground: l.ground || 'gravel_desert', rock: l.rock || 'desert_rock', flatten: l.flat ?? 160, relief: l.relief ?? 1, scatter: l.plants ?? 0.4, satellite: !!l.satellite }); } else p.place.flatten = 160;
  if (s.place?.preset) { const id = s.place.preset; p.place = presetPlace(id, p.place); Object.assign(p.sky, presetSky(id, p.sky)); if (!s.ambience && PRESETS[id].ambience) p.ambience = PRESETS[id].ambience; }
  if (s.sky) Object.assign(p.sky, { sky: s.sky.preset || 'desert_day', turn: (s.sky.turn || 0) / DEG, exposure: s.sky.exposure ?? 1, haze: s.sky.haze ?? 0.3, night: s.sky.night ?? 0 });
  if (s.ambience) { p.ambience = s.ambience.sound; p.ambienceGain = s.ambience.gain ?? 0.35; } if (s.music) { p.music = s.music.sound; p.musicGain = s.music.gain ?? 0.5; } if (s.shake === false) p.shake = false; if (s.transition && s.transition.type !== 'cut') p.passage = { type: s.transition.type || 'cut', dur: s.transition.dur ?? 1 };
  const speed = R.list(s.speed, 'speed', path + '.speed', (k, q) => { const o = R.obj(k, 'speed', q); if (o && o.rate === undefined && o.freeze === undefined) R.bad(q, 'يلزم rate أو freeze'); return o; }).sort((a, b) => a.t - b.t); if (speed.length) p.speed = speed;
  // actors
  const def = new Map(); p.actors = rawActors.map(({ a, q }) => {
    const o = R.obj(a, 'actor', q, ids); if (!o) return null; if (!o.asset) { if (a.asset === undefined) R.bad(q + '.asset', 'حقل مطلوب ناقص'); return null; } const it = lib.item(o.asset), man = it.kind === 'characters', fly = FLY.includes(it.drive), d = { id: o.id, asset: o.asset, keys: [], acts: [] }; def.set(o.id, d);
    for (const k of ['name', 'face', 'enter', 'exit', 'sounds', 'rolling', 'hover', 'reverse', 'invulnerable', 'hidden']) if (o[k]) d[k] = o[k]; if (o.tracer === 'green') d.tracer = 'green'; if (o.engine === false) d.engine = false; if (o.coast === false) d.coast = false; if (o.scale && o.scale !== 1) d.scale = o.scale; if (o.paint) d.paint = o.paint; if (o.recorded) d.path = o.recorded; if (o.facing !== undefined && o.path?.length) R.note(q + '.facing', 'يعمل مع at فقط؛ اكتب facing داخل نقاط path'); upto(o.exit); upto(o.enter);
    if (man) { d.weapon = o.weapon === undefined ? it.weapon ?? 'm4a1' : o.weapon || undefined; d.stance = o.stance || 'stand'; d.ready = o.ready || (d.weapon ? 'ready' : 'relaxed'); }
    // path
    if (o.at) d.keys = [{ t: 0, x: o.at.p[0], z: o.at.p[2], ...(o.at.p[1] && { y: o.at.p[1] }), ...(o.facing !== undefined && { yaw: o.facing / DEG }) }];
    const pace = man ? 1.35 : (it.speed || 15) * 0.55; let last = null; const steps = R.list(o.path, 'step', q + '.path', (k, w) => { const n = R.obj(k, 'step', w); if (!n || n.x === undefined || n.z === undefined) return null; const len = last ? Math.hypot(n.x - last.x, n.z - last.z, (n.y || 0) - (last.y || 0)) : 0; let t = n.t; if (t === undefined) t = last ? r3(last.t + Math.max(len / (n.speed || pace), 0.05)) : 0; else if (last && t <= last.t) { R.bad(w + '.t', `الزمن ${t} يجب أن يكون بعد النقطة السابقة (${last.t})`); return null; }
      if (last && len > 0.5) { const v = len / (t - last.t), top = man ? 8 : (it.speed || 20) * 1.5; if (v > top) R.note(w, `سرعة غير واقعية: ${(v * 3.6).toFixed(0)} كم/س والممكن نحو ${(top * 3.6 / (man ? 1 : 1.5)).toFixed(0)} كم/س`); }
      const y = n.y || (fly && last?.y) || 0; return (last = { t, x: n.x, z: n.z, ...((y || fly) && { y }), ...(n.facing !== undefined && { yaw: n.facing / DEG }), ...(n.stop && { stop: true }) }); });
    if (steps.length) d.keys = steps; if (!d.keys.length) { d.keys = [{ t: 0, x: 0, z: 0 }]; if (!o.recorded) R.bad(q, 'يلزم at أو path ليُعرف مكانه'); } if (steps.length && !(fly && steps.length > 1)) upto(d.keys[d.keys.length - 1].t); else if (steps.length) upto(d.keys[d.keys.length - 1].t - 1); if (fly && d.keys.every((k) => !k.y) && it.drive !== 'heli') R.note(q, 'طائرة على ارتفاع صفر: أضف y');
    // actions
    d.acts = R.list(o.do, 'action', q + '.do', (x, w) => { const type = x?.type ?? x?.action ?? x?.act, sp = ACTIONS[type]; if (!sp) return void R.bad(w + '.type', `الفعل ${show(type)} غير موجود.${R.hint(type, Object.keys(ACTIONS))} المتاح: ${Object.keys(ACTIONS).join(', ')}`); const y = R.obj(x, 'action', w, ids, { t: time, ...sp }); return y && act(R, y, type, w, d, it, lib); }).sort((m, n) => m.t - n.t); for (const x of d.acts) upto(x.t + (x.dur || (x.type === 'throw' ? 3 : 0.5))); return d;
  }).filter(Boolean);
  // the buildings, tents and sandbags a ready-made place stands on the ground
  if (s.place?.preset) for (const a of presetSet(s.place.preset, lib, p.id)) if (!p.actors.some((x) => x.id === a.id)) { p.actors.push({ ...a, id: 'set_' + a.id, name: undefined, acts: [] }); ids.add('set_' + a.id); }
  // cameras
  const K = R.list(s.cameras, 'camera', path + '.cameras', (k, q) => { const o = R.obj(k, 'camera', q, ids); return o && o.t !== undefined ? { o, q } : null; }).sort((a, b) => a.o.t - b.o.t); let after = true;
  p.cams = K.map(({ o, q }) => { upto(o.t + (o.dur || 0)); const c = { id: uid('c'), t: o.t }; if (o.shot) { if (!o.of) return void R.bad(q + '.of', 'اللقطة الجاهزة تحتاج of: اسم العنصر'); after = true; return Object.assign(c, { shot: o.shot, of: o.of, cut: true }, o.dur && { dur: o.dur }, o.fov && { fov: o.fov }, o.shake !== undefined && { hand: o.shake }, o.roll && { roll: o.roll }); }
    if (!o.pos) return void R.bad(q + '.pos', 'يلزم pos: [x, y, z] أو shot'); if (!o.look && !o.follow) return void R.bad(q + '.look', 'يلزم look: إلى أين تنظر الكاميرا'); Object.assign(c, { pos: o.pos, tgt: o.look?.p || (o.follow ? [0, 1, 0] : [0, 1, 0]), fov: o.lens ? r3(Math.atan(12 / o.lens) * 2 * DEG) : o.fov ?? 40, hand: o.shake ?? 0.2 }); if (o.look?.a) c.look = o.look.a; else if (!o.look) c.look = o.follow; if (o.follow) { c.follow = o.follow; if (o.heading !== false) c.heading = true; } else if (!o.absolute) c.agl = true; if (o.roll) c.roll = o.roll; if (o.stop) c.stop = true; if (o.cut || after) c.cut = true; after = false; return c; }).filter(Boolean);
  if (!p.cams.length) R.note(path + '.cameras', 'لا توجد كاميرات، فسيظهر المشهد من زاوية حرة'); else if (p.cams[0].t > 0.01) p.cams[0].t = 0;
  // events
  p.events = R.list(s.events, 'event', path + '.events', (x, w) => { const type = x?.type ?? x?.event, sp = EVENTS[type]; if (!sp) return void R.bad(w + '.type', `الحدث ${show(type)} غير موجود.${R.hint(type, Object.keys(EVENTS))} المتاح: ${Object.keys(EVENTS).join(', ')}`); const o = R.obj(x, 'event', w, ids, { t: time, ...sp }); if (!o || o.t === undefined) return null; upto(o.t + (type === 'explosion' ? 2.5 : o.dur || 0.5)); const e = { id: uid('e'), type, t: o.t };
    if (type === 'explosion') { if (!o.at) return void R.bad(w + '.at', 'يلزم at: موضع الانفجار'); if (o.at.a) e.a = o.at.a; else { e.p = o.at.p; if (o.at.p[1]) e.h = o.at.p[1]; } e.kg = o.kg ?? 10; if (o.sound) e.sound = o.sound; }
    else if (type === 'title') Object.assign(e, { dur: o.dur ?? 3, text: o.text, style: o.style || 'sub', ...(o.sub && { sub: o.sub }) }); else if (type === 'fade') Object.assign(e, { dur: o.dur ?? 1, dir: o.dir || 'in', ...(o.color && o.color !== '#000000' && { color: o.color }) });
    else { Object.assign(e, { sound: o.sound, gain: o.gain ?? 1, ...(o.dur && { dur: o.dur }), ...(o.pitch && o.pitch !== 1 && { pitch: o.pitch }) }); if (o.at?.a) e.a = o.at.a; else if (o.at) { e.p = o.at.p; e.agl = !o.at.abs; } } return e; }).filter(Boolean).sort((a, b) => a.t - b.t);
  p.duration = s.duration ?? Math.max(3, Math.ceil(end + 1)); for (const [what, list] of [['cameras', p.cams], ['events', p.events], ...p.actors.map((d) => [`actors(${d.id}).do`, d.acts])]) for (const x of list) if (x.t > p.duration) R.note(`${path}.${what}`, `شيء عند الثانية ${x.t} بعد نهاية المشهد (${p.duration})، فلن يظهر`);
  if (s.speed) for (const k of speed) if (k.t >= p.duration) R.note(path + '.speed', `تغيير السرعة عند ${k.t} بعد نهاية المشهد`);
  return p;
}

const point = (o) => (o.a ? { a: o.a } : { p: o.p, ...(!o.abs && { agl: true }) });
function act(R, o, type, path, d, it, lib) {
  if (o.t === undefined) return null; const man = it.kind === 'characters', a = { id: uid('t'), type, t: o.t }, only = (ok, who) => ok || (R.bad(path, `الفعل "${type}" ل${who} فقط، و"${d.id}" ${man ? 'شخصية' : 'ليس كذلك'}`), false);
  if (['throw', 'clip', 'pose', 'stance', 'face', 'talk', 'die'].includes(type) && !only(man, 'لشخصيات')) return null; if (type === 'destroy' && !only(!man, 'لآليات')) return null;
  if (['fire', 'throw', 'look'].includes(type)) { if (!o.target) return void R.bad(path + '.target', 'يلزم target'); a.target = point(o.target); if (o.target.a === d.id) R.bad(path + '.target', 'لا يمكن أن يستهدف نفسه'); }
  if (type === 'fire') { a.dur = o.dur ?? 1; if (man) { if (!d.weapon) return void R.bad(path, `"${d.id}" بلا سلاح`); if (lib.item(d.weapon)?.shoulder) a.count = o.count || 1; else if (o.count) a.count = o.count; if (o.weapon) R.note(path + '.weapon', 'سلاح الشخص يُحدَّد في weapon الخاص به، لا في الفعل'); } else { const w = o.weapon || it.weapon || (['vehicles', 'aircraft', 'ships'].includes(it.kind) ? null : 'x'); if (!ORDNANCE[w]) return void R.bad(path + '.weapon', `"${d.asset}" بلا سلاح معروف. حدد weapon: ${Object.keys(ORDNANCE).join(', ')}`); a.weapon = w; if (o.count) { a.count = o.count; a.dur = Math.max(a.dur, o.count * (ORDNANCE[w].gap || 1) + 0.1); } else if (!ORDNANCE[w].burst) a.count = 1; } if (o.spread !== undefined) a.spread = o.spread; if (o.lethal === false) a.lethal = false; if (o.kg) a.kg = o.kg; if (o.speed) a.speed = o.speed; }
  else if (type === 'throw') { if (o.kg) a.kg = o.kg; if (o.speed) a.speed = o.speed; }
  else if (type === 'clip') { const m = lib.motions.meta.get(o.clip); Object.assign(a, { clip: o.clip, dur: o.dur ?? r3(Math.min((m?.dur || 1) / (o.speed || 1), 60)) }); for (const k of ['speed', 'fade', 'from', 'part', 'hold']) if (o[k] !== undefined) a[k] = o[k]; }
  else if (type === 'pose') { a.dur = o.dur ?? 1; a.bones = {}; for (const b in o.bones) a.bones[b] = quat(o.bones[b]); if (o.hips) a.hips = o.hips; if (o.fade !== undefined) a.fade = o.fade; if (o.hold) a.hold = true; }
  else if (type === 'stance') { if (!o.stance && !o.ready) return void R.bad(path, 'يلزم stance أو ready'); if (o.stance) a.stance = o.stance; if (o.ready) a.ready = o.ready; }
  else if (type === 'look') a.dur = o.dur ?? 3; else if (type === 'face') Object.assign(a, { face: o.face, dur: o.dur ?? 2 }); else if (type === 'talk') { a.dur = o.dur ?? 2; if (o.sound) a.sound = o.sound; } else if (type === 'sound') Object.assign(a, { sound: o.sound, gain: o.gain ?? 1 }); else if (type === 'die') { if (o.push) a.force = o.push; } else if (type === 'destroy' && o.cookoff !== undefined) a.cookoff = o.cookoff;
  return a;
}
// degrees around x, y, z (turned in the order x, y, z) <-> quaternion
function quat([x, y, z]) { const c = [x, y, z].map((v) => Math.cos(v / DEG / 2)), s = [x, y, z].map((v) => Math.sin(v / DEG / 2)); return [s[0] * c[1] * c[2] - c[0] * s[1] * s[2], c[0] * s[1] * c[2] + s[0] * c[1] * s[2], c[0] * c[1] * s[2] - s[0] * s[1] * c[2], c[0] * c[1] * c[2] + s[0] * s[1] * s[2]].map((v) => +v.toFixed(6)); }
function euler([x, y, z, w]) { return [Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y)), Math.asin(clamp(2 * (w * y - z * x), -1, 1)), Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))].map((v) => +(v * DEG).toFixed(2)); }

// --- film -> data ---------------------------------------------------------------------------------------------------------------
/** A project of one scene, or a film: always a film of scenes. */
export function asMovie(x) { if (x.scenes) return x; const { id, name } = x; return { v: 2, id, name, scenes: [x] }; }
/** ground(x, z) is given only for the scene that is on stage, so that heights can be written above the ground. */
export function write(movie, { only = null, ground = null, at = 0 } = {}) {
  const list = only === null ? movie.scenes : [movie.scenes[only]], P = list[0], near = Object.entries(ASPECTS).find(([, v]) => Math.abs(v - P.aspect) < 0.01), clean = (o, spec) => { const q = {}; for (const k in o) { const v = o[k]; if (v === undefined || v === null || v === false && spec?.[k]?.def !== true || (spec?.[k]?.def !== undefined && v === spec[k].def)) continue; q[k] = typeof v === 'number' ? r3(v) : Array.isArray(v) && typeof v[0] === 'number' ? v.map(r3) : v; } return q; };
  const vec = (v) => v.map(r3);
  const one = (p, i) => {
    const g = (only ?? i) === at ? ground : null, target = (s) => (s?.a ? s.a : s?.agl ? vec(s.p) : s?.p ? (g ? vec([s.p[0], s.p[1] - g(s.p[0], s.p[2]), s.p[2]]) : { point: vec(s.p), absolute: true }) : undefined);
    const out = { title: p.name, duration: r3(p.duration), place: clean({ name: p.place.name, lat: p.place.lat, lon: p.place.lon, terrain: p.place.mode === 'flat' ? 'flat' : 'real', preset: p.place.preset, ground: p.place.ground, rock: p.place.rock, flat: p.place.flatten, relief: p.place.relief, plants: p.place.scatter, satellite: p.place.satellite }), sky: clean({ preset: p.sky.sky, turn: r3((p.sky.turn || 0) * DEG), exposure: p.sky.exposure, haze: p.sky.haze, night: p.sky.night }), ambience: { sound: p.ambience || '', gain: r3(p.ambienceGain ?? 0.35) } };
    out.place.flat = p.place.flatten; out.sky.preset = p.sky.sky; if (p.music) out.music = { sound: p.music, gain: p.musicGain ?? 0.5 }; if (p.shake === false) out.shake = false; if (p.speed?.length) out.speed = p.speed.map((k) => clean(k)); if (p.passage) out.transition = { ...p.passage };
    out.actors = p.actors.filter((d) => !(p.place.preset && /^set_/.test(d.id))).map((d) => { const o = { id: d.id, asset: d.asset }; Object.assign(o, clean({ name: d.name, weapon: d.weapon, stance: d.stance, ready: undefined, face: d.face, paint: d.paint, scale: d.scale, enter: d.enter, exit: d.exit, hidden: d.hidden, reverse: d.reverse, rolling: d.rolling, hover: d.hover, invulnerable: d.invulnerable, tracer: d.tracer }, FIELDS.actor)); if (d.ready) o.ready = d.ready; if (d.engine === false) o.engine = false; if (d.coast === false) o.coast = false; if (d.sounds) { const q = {}; for (const k in d.sounds) if (d.sounds[k]) q[k] = d.sounds[k]; if (Object.keys(q).length) o.sounds = q; }
      const ks = [...d.keys].sort((a, b) => a.t - b.t); if (ks.length === 1 && !ks[0].stop) { const k = ks[0]; o.at = k.y ? vec([k.x, k.y, k.z]) : vec([k.x, k.z]); if (k.yaw !== undefined) o.facing = r3(k.yaw * DEG); } else o.path = ks.map((k) => ({ t: r3(k.t), x: r3(k.x), z: r3(k.z), ...(k.y && { y: r3(k.y) }), ...(k.yaw !== undefined && { facing: r3(k.yaw * DEG) }), ...(k.stop && { stop: true }) })); if (d.path?.length) o.recorded = d.path.map((r) => r.map((v) => +v.toFixed(4)));
      if (!d.weapon && d.stance) o.weapon = '';
      if (d.acts?.length) o.do = d.acts.map((a) => { const x = { t: r3(a.t), type: a.type }; for (const k of Object.keys(ACTIONS[a.type] || {})) { let v = a[k]; if (k === 'target') v = target(a.target); else if (k === 'bones') { v = {}; for (const b in a.bones) v[b] = euler(a.bones[b]); } else if (k === 'push') v = a.force && vec(a.force); if (v !== undefined && v !== null && v !== '') x[k] = typeof v === 'number' ? r3(v) : v; } if (a.type === 'die' && !a.force && a.target) { /* pushed away from a point: falls the same way without it */ } return x; }); return o; });
    out.cameras = p.cams.map((c) => { if (c.shot) return clean({ t: c.t, shot: c.shot, of: c.of, dur: c.dur, fov: c.fov, shake: c.hand, roll: c.roll }); const free = !c.follow && !c.agl, up = (v) => (free && g ? vec([v[0], v[1] - g(v[0], v[2]), v[2]]) : vec(v)); return { ...clean({ t: c.t, cut: !!c.cut || undefined, follow: c.follow }), ...(c.follow && !c.heading && { heading: false }), pos: up(c.pos), look: c.look || up(c.tgt), fov: r3(c.fov || 40), ...(c.roll && { roll: r3(c.roll) }), shake: r3(c.hand || 0), ...(c.stop && { stop: true }), ...(free && !g && { absolute: true }) }; });
    out.events = p.events.map((e) => { const x = { t: r3(e.t), type: e.type }; if (e.type === 'explosion') Object.assign(x, { at: e.a || vec([e.p[0], e.h || 0, e.p[2]]), kg: r3(e.kg || 10), ...(e.sound && { sound: e.sound }) }); else { for (const k of Object.keys(EVENTS[e.type] || {})) if (k !== 'at' && e[k] !== undefined && e[k] !== '') x[k] = typeof e[k] === 'number' ? r3(e[k]) : e[k]; if (e.a || e.p) x.at = e.a || (e.agl ? vec(e.p) : { point: vec(e.p), absolute: true }); } return x; }); return out;
  };
  const o = { format: FORMAT, version: 1, title: only === null ? movie.name : P.name, aspect: near ? near[0] : '16:9' }; if (P.bars) o.bars = P.bars; if (movie.music && only === null) o.music = { sound: movie.music, gain: movie.musicGain ?? 0.5, ...(movie.musicLoop === false && { loop: false }) }; o.scenes = list.map(one); return o;
}
/** JSON that people can read: short things on one line. */
export function text(v, pad = '') {
  if (v === null || typeof v !== 'object') return JSON.stringify(v); const flat = JSON.stringify(v), one = flat.length < 150 ? (Array.isArray(v) ? '[' + v.map((x) => text(x)).join(', ') + ']' : '{ ' + Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${text(x)}`).join(', ') + ' }') : null; if (one && !one.includes('\n') && one.length < 170) return one === '{  }' ? '{}' : one;
  const p2 = pad + '  ', long = Array.isArray(v) && typeof v[0]?.[0] === 'number'; if (long) return '[' + v.map((x) => JSON.stringify(x)).join(',') + ']'; return Array.isArray(v) ? `[\n${v.map((x) => p2 + text(x, p2)).join(',\n')}\n${pad}]` : `{\n${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${p2}${JSON.stringify(k)}: ${text(x, p2)}`).join(',\n')}\n${pad}}`;
}
