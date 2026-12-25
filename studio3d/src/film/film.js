import * as THREE from 'three';
import { clamp, lerp, smooth, hash, rng, uid } from '../lib/util.js';
import { bakeTrack, hermite, at, atAngle, DT, turn } from './track.js';
import { Soldier } from './soldier.js';
import { Machine } from './assets.js';
import { Phys, Ragdoll, ragdollPose, RAG_STRIDE, STEP, loadPhysics } from '../phys/phys.js';
import { newPose, copyPose } from '../rig/rig.js';
import { waveHeight } from '../world/terrain.js';
import { FX } from '../fx/fx.js';
import { Clock } from './clock.js';
import { shotKeys } from './shots.js';

const V = THREE.Vector3, Q = THREE.Quaternion, G = 9.81;
const v1 = new V(), v2 = new V(), v3 = new V(), q1 = new Q(), q2 = new Q(), eu = new THREE.Euler(0, 0, 0, 'YXZ');

/** Everything that can be fired. kg = TNT equivalent, power = size of the muzzle blast. */
export const ORDNANCE = {
  cannon: { name: 'مدفع دبابة', mode: 'direct', v0: 950, kg: 6, power: 7, sound: 'cannon', hit: 'shell_hit', recoil: 1, gap: 7 },
  autocannon: { name: 'مدفع آلي', mode: 'direct', v0: 900, kg: 0.12, power: 1.3, sound: 'autocannon', hit: 'grenade', recoil: 0.06, gap: 0.2, burst: 6 },
  hmg: { name: 'رشاش ثقيل', mode: 'bullet', v0: 880, power: 0.6, sound: 'hmg', recoil: 0.02, gap: 0.11, burst: 14 },
  howitzer: { name: 'مدفعية ميدان', mode: 'arc', kg: 11, power: 8, sound: 'howitzer', hit: 'boom_large', recoil: 0.9, gap: 6, whistle: true },
  mortar: { name: 'هاون', mode: 'arc', kg: 3, power: 1.5, sound: 'mortar', hit: 'boom_medium', gap: 3, whistle: true },
  rocket: { name: 'راجمة صواريخ', mode: 'missile', style: 'arc', speed: 380, kg: 60, size: 0.5, sound: 'rocket', hit: 'boom_large', gap: 1.4, model: 'missile', len: 3.6 },
  sam: { name: 'صاروخ أرض-جو', mode: 'missile', style: 'sam', speed: 520, kg: 30, size: 0.6, sound: 'missile_launch', hit: 'boom_medium', gap: 2.5, model: 'missile', len: 5.2, air: true },
  ballistic: { name: 'صاروخ باليستي', mode: 'missile', style: 'ballistic', speed: 420, kg: 420, size: 1.1, sound: 'missile_launch', hit: 'boom_tnt', gap: 5, model: 'missile', len: 7.2 },
  cruise: { name: 'صاروخ جوال', mode: 'missile', style: 'cruise', speed: 235, kg: 380, size: 0.5, sound: 'missile_launch', hit: 'boom_bomb', gap: 3, model: 'tomahawk', len: 5.6 },
  aam: { name: 'صاروخ جو-جو', mode: 'missile', style: 'direct', speed: 620, kg: 12, size: 0.35, sound: 'rocket', hit: 'boom_medium', gap: 2, model: 'missile', len: 3.4, air: true },
  agm: { name: 'صاروخ جو-أرض', mode: 'missile', style: 'direct', speed: 330, kg: 11, size: 0.32, sound: 'rocket', hit: 'boom_medium', gap: 1.8, model: 'missile', len: 1.8 },
  bomb: { name: 'قنبلة', mode: 'bomb', kg: 220, sound: 'whistle', hit: 'boom_bomb', gap: 1, model: 'missile', len: 3 },
  atgm: { name: 'صاروخ مضاد للدروع', mode: 'missile', style: 'direct', speed: 200, kg: 7, size: 0.26, sound: 'rocket', hit: 'boom_medium', gap: 4, model: 'missile', len: 1.2, back: true },
  manpads: { name: 'صاروخ كتف مضاد للطائرات', mode: 'missile', style: 'sam', speed: 450, kg: 3, size: 0.24, sound: 'rocket', hit: 'boom_medium', gap: 4, model: 'missile', len: 1.5, air: true, back: true },
  kamikaze: { name: 'انقضاض على الهدف', mode: 'ram', speed: 62, kg: 40, gap: 1, hit: 'boom_large' },
  grenade: { name: 'قنبلة يدوية', mode: 'lob', kg: 0.35, hit: 'grenade' },
  rifle: { name: 'بندقية', mode: 'bullet', v0: 880, power: 0.22, sound: 'rifle', recoil: 1, burst: 3 },
  ak: { name: 'كلاشنيكوف', mode: 'bullet', v0: 850, power: 0.24, sound: 'ak', recoil: 1.1, burst: 4 },
  sniper: { name: 'قناصة', mode: 'bullet', v0: 860, power: 0.35, sound: 'sniper', recoil: 2, burst: 1 },
  lmg: { name: 'رشاش', mode: 'bullet', v0: 870, power: 0.28, sound: 'lmg', recoil: 0.9, burst: 9 },
};

export const newProject = () => ({ v: 1, id: uid('film_'), name: 'فيلم جديد', aspect: 16 / 9, duration: 20, place: { lat: 15.3694, lon: 44.191, name: 'صنعاء', mode: 'real', ground: 'gravel_desert', rock: 'desert_rock', flatten: 90, relief: 1, scatter: 0.4, satellite: false }, sky: { sky: 'desert_day', turn: 0, exposure: 1, haze: 0.3, night: 0 }, ambience: 'amb_desert', actors: [], cams: [], events: [] });

class ActorRT {
  constructor(def) { this.def = def; this.group = new THREE.Group(); this.dead = Infinity; this.shots = []; }
}

export class Film {
  constructor({ scene, lib, terrain }) {
    this.scene = scene; this.lib = lib; this.terrain = terrain; this.rt = new Map(); this.fx = new FX(scene); this.root = new THREE.Group(); scene.add(this.root);
    this.project = newProject(); this.events = []; this.audio = []; this.dyn = new Map(); this.sim = { i: 0, on: false }; this.missiles = []; this.t = 0; this.blasts = []; this.clock = new Clock();
    this.ground = (x, z) => this.terrain.surface(x, z);
    this.ctx = { ground: this.ground, target: (a, t, o) => this.target(a, t, o), voice: null };
  }
  get duration() { return this.project.duration; }

  async setProject(p) { for (const r of this.rt.values()) this.#drop(r); this.rt.clear(); this.project = p; await this.sync(); }
  #drop(r) { r.unit?.dispose(); }
  /** bring the runtime in line with the project (loads missing models) */
  async sync(onStatus) {
    const ids = new Set(this.project.actors.map((a) => a.id));
    for (const [id, r] of this.rt) if (!ids.has(id)) { this.#drop(r); this.rt.delete(id); }
    const jobs = [];
    for (const def of this.project.actors) {
      let r = this.rt.get(def.id);
      if (r && r.asset !== def.asset) { this.#drop(r); this.rt.delete(def.id); r = null; }
      if (!r) { r = new ActorRT(def); this.rt.set(def.id, r); }
      r.def = def;
      if (!r.unit && !r.loading) {
        const it = this.lib.item(def.asset); r.asset = def.asset; if (!it) { r.error = 'الأصل غير موجود'; continue; }
        r.it = it; onStatus?.(it.name);
        r.loading = this.lib.model(def.asset).then((g) => {
          if (!ids.has(def.id) || this.rt.get(def.id) !== r) return;
          if (it.kind === 'characters') { const s = new Soldier(g, it, this.lib.motions); if (!s.char.ok) { r.error = 'عظام ناقصة: ' + s.char.rig.missing.join('، '); return; } r.unit = s; r.type = 'soldier'; }
          else { r.unit = new Machine(g, it); r.type = 'machine'; r.unit.object.scale.setScalar(def.scale || 1); }
          this.root.add(r.unit.object); r.unit.object.userData.actor = def.id;
        }).catch((e) => { r.error = String(e.message || e); }).finally(() => { r.loading = null; });
      }
      jobs.push(Promise.resolve(r.loading).then(async () => {
        if (!r.unit) return; if (r.type === 'machine') r.unit.object.scale.setScalar(r.def.scale || 1);
        if (r.type === 'soldier') { const w = r.def.weapon || ''; if (r.weapon !== w) { r.weapon = w; const wi = w && this.lib.item(w); const g = wi && await this.lib.model(w).catch(() => null); r.unit.setWeapon(g, wi); if (r.unit.weapon) this.root.add(r.unit.weapon); } }
        else if (r.paint !== r.def.paint) { r.paint = r.def.paint; r.unit.paint(r.def.paint || ''); }
      }));
    }
    for (const m of ['missile', 'tomahawk']) jobs.push(this.lib.model(m).then((g) => ((this.mm ??= {})[m] = g)).catch(() => {}));
    await Promise.all(jobs); this.#shots(); this.compile();
  }

  /** ready-made shots asked for by name become ordinary camera keys once the size of their subject is known */
  #shots() {
    const P = this.project; if (!P.cams.some((c) => c.shot)) return; const out = [], ks = [...P.cams].sort((a, b) => a.t - b.t);
    ks.forEach((c, i) => { if (!c.shot) return void out.push(c); const r = this.rt.get(c.of), next = ks[i + 1], end = Math.min(c.t + (c.dur || (next ? next.t - c.t : P.duration - c.t)), P.duration, next ? next.t - 0.01 : Infinity); if (r?.unit) out.push(...shotKeys(c.shot, c.of, r, c.t, Math.max(end, c.t + 0.1), (o) => ({ id: uid('c'), ...o, ...(c.fov && { fov: c.fov }), ...(c.hand !== undefined && { hand: c.hand }), ...(c.roll && { roll: c.roll }) }))); });
    P.cams = out;
  }

  // --- targets ------------------------------------------------------------------------------------------------------
  targetOf(spec, t, out) {
    if (!spec) return null;
    if (spec.a) { const r = this.rt.get(spec.a); if (!r || !r.track) return null; this.position(r, Math.min(t, r.dead), out); out.y += r.type === 'soldier' ? r.unit.char.height * 0.62 : r.it.kind === 'aircraft' ? 0 : Math.min(r.unit.center[1], 2.2); return out; }
    if (spec.p) { out.fromArray(spec.p); if (spec.agl) out.y += this.ground(out.x, out.z); return out; } return null;
  }
  target(act, t, out) { return this.targetOf(act.target, act.type === 'fire' ? Math.max(t, Math.min(act.t, t)) : t, out); }
  position(r, t, out) { const T = r.track; out.set(at(T.x, t), at(T.y, t), at(T.z, t)); if (r.it.drive === 'ship') out.y += 0.5 * (waveHeight(out.x, out.z, t)); return out; }

  // --- compile: script -> tracks -> shots -> impacts -> effects, sound and physics cues ---------------------------------------------
  compile() {
    this._camDirty = true;
    const P = this.project, dur = P.duration + 6; this.clock = new Clock(P.speed, P.duration); this.events = []; this.audio = []; this.missiles.forEach((m) => m.obj?.removeFromParent()); this.missiles = []; this.blasts = []; this.fx.clear(); this.resetSim();
    const dustCol = { sand: [0.74, 0.6, 0.42], temperate_grass: [0.42, 0.38, 0.28], temperate_mud: [0.4, 0.33, 0.25] }[P.place.ground] || [0.64, 0.54, 0.41]; this.dust = dustCol;
    const live = [...this.rt.values()].filter((r) => r.unit);
    for (const r of live) {
      r.def.acts ??= []; r.def.keys ??= []; r.dead = Infinity; r.shots = []; r.crash = null; r.launches = [];
      const half = r.type === 'soldier' ? [0.3, 0.9, 0.3] : r.unit.half.map((h) => h * (r.def.scale || 1));
      r.track = bakeTrack(r.def, { drive: r.it.drive || '', half, terrain: this.terrain, duration: dur, sea: this.terrain.seaLevel });
      if (r.type === 'soldier') { r.unit.bake(r.def, r.track); r.unit.shots = r.shots; }
    }
    for (const r of live) { r.gone = Infinity; if (r.it.kind === 'aircraft') this.#dive(r, dur); }
    for (const r of live) if (r.type === 'machine') this.#bakeAim(r);
    // queue of things that happen, resolved in time order so that casualties stop shooting
    const q = []; const push = (e) => { let i = q.length; while (i > 0 && q[i - 1].t > e.t) i--; q.splice(i, 0, e); };
    for (const r of live) for (const a of r.def.acts) {
      if (a.type === 'fire') this.#fire(r, a, push); else if (a.type === 'die') push({ t: a.t, k: 'die', r, f: a.force, act: a }); else if (a.type === 'destroy') push({ t: a.t, k: 'destroy', r, act: a });
      else if (a.type === 'throw') push({ t: a.t + 0.62 / (a.speed || 1), k: 'lob', r, a }); else if (a.type === 'talk' && a.sound) this.audio.push({ t: a.t, id: a.sound, r, g: 1, voice: true }); else if (a.type === 'sound') this.audio.push({ t: a.t, id: a.sound, r, g: a.gain ?? 1 });
    }
    for (const e of P.events) if (e.type === 'explosion') { const x = this.rt.get(e.a), q = x?.track ? this.position(x, e.t, new V()) : e.p && new V(...e.p); if (q) push({ t: e.t, k: 'boom', p: new V(q.x, x?.track ? q.y + (e.h || 0) : this.ground(q.x, q.z) + (e.h || 0), q.z), kg: e.kg || 10, by: null, snd: e.sound }); } else if (e.type === 'sound') { const x = this.rt.get(e.a); this.audio.push({ t: e.t, id: e.sound, g: e.gain ?? 1, flat: !e.p && !x?.track, p: e.p && new V(e.p[0], e.p[1] + (e.agl ? this.ground(e.p[0], e.p[2]) : 0), e.p[2]), r: x?.track ? x : undefined, cut: e.dur, loop: !!e.dur, rate: e.pitch }); }
    const E = this.fx.emitter(); let guard = 0;
    while (q.length && guard++ < 6000) { const e = q.shift(); if (e.t > dur) break; this['on_' + e.k]?.(e, push, E); }
    this.fx.commit(E);
    for (const r of live) this.#ambient(r, dur);
    this.fx.buildDecals((x, z) => this.terrain.height(x, z)); this.audio.sort((a, b) => a.t - b.t); this.blasts.sort((a, b) => a.t - b.t); this.version = (this.version || 0) + 1;
  }

  #bakeAim(r) {
    const u = r.unit, T = r.track, N = T.N, A = (r.aim = { yaw: new Float32Array(N), pitch: new Float32Array(N) }); if (!u.n.turret && !u.n.gun) return;
    const acts = r.def.acts.filter((a) => (a.type === 'fire' || a.type === 'look') && a.target).sort((a, b) => a.t - b.t); let y = 0, p = 0; const kind = r.it.weapon, tg = new V(), me = new V();
    const lift = { sam: 0.9, ballistic: 1.25 }[kind];
    for (let i = 0; i < N; i++) {
      const t = i * DT, a = acts.find((x) => t >= x.t - 4 && t <= x.t + (x.dur || 1) + 0.8); let wy = y, wp = a || !acts.length || t < 1 ? 0 : p;
      if (a && this.targetOf(a.target, Math.max(t, a.t), tg)) { this.position(r, t, me); me.y += u.center[1]; v1.copy(tg).sub(me); const L = Math.hypot(v1.x, v1.z); wy = turn(Math.atan2(v1.x, v1.z) - T.yaw[i]); const o = ORDNANCE[a.weapon || kind]; wp = lift ?? (o?.mode === 'arc' ? clamp(Math.atan2(0.5 * G * this.#arcT(L, o) ** 2 + v1.y, L), 0.2, 1.15) : o?.style === 'arc' ? 0.75 : clamp(Math.atan2(v1.y, L), -0.12, 1.2)); if (a.type === 'look' && !lift) wp = clamp(Math.atan2(v1.y, L), -0.12, 1); if (kind === 'ballistic') wy = 0; }
      const ry = (kind === 'autocannon' || kind === 'hmg' ? 1.5 : 0.85) * DT, rp = 0.55 * DT; y += clamp(turn(wy - y), -ry, ry); p += clamp(wp - p, -rp, rp); A.yaw[i] = y; A.pitch[i] = p;
    }
  }
  #arcT(L, o) { return clamp(Math.sqrt(2 * L / G) * (o === ORDNANCE.mortar ? 1.35 : 0.92), 1.2, 30); }

  /** One-way drones: from the moment of the attack the flight path leads into the target, wherever it will be by then. */
  #dive(r, dur) {
    const a = r.def.acts.filter((x) => x.type === 'fire' && (x.weapon || r.it.weapon) === 'kamikaze').sort((x, y) => x.t - y.t)[0]; r.ram = null; if (!a) return; const o = ORDNANCE.kamikaze, t = a.t, p = this.position(r, t, new V()), g = new V(), sp = Math.max(o.speed, (r.it.speed || 50) * 1.2) * (a.speed || 1); if (!this.targetOf(a.target, t, g)) return;
    let T = 1; for (let i = 0; i < 5; i++) { this.targetOf(a.target, t + T, g); T = Math.max(p.distanceTo(g) / sp, 0.4); } const up = (x, y, z) => y - this.ground(x, z), mx = p.x + (g.x - p.x) * 0.55, mz = p.z + (g.z - p.z) * 0.55, my = p.y + (g.y - p.y) * 0.32;
    const keys = [...r.def.keys].sort((x, y) => x.t - y.t).filter((k) => k.t < t - 0.2); keys.push({ t, x: p.x, z: p.z, y: up(p.x, p.y, p.z) }, { t: t + T * 0.55, x: mx, z: mz, y: up(mx, my, mz) }, { t: t + T, x: g.x, z: g.z, y: up(g.x, g.y, g.z) });
    r.track = bakeTrack({ ...r.def, keys, rolling: true }, { drive: r.it.drive, half: r.unit.half.map((h) => h * (r.def.scale || 1)), terrain: this.terrain, duration: dur, sea: this.terrain.seaLevel }); r.ram = { t: t + T, p: g.clone(), kg: a.kg || o.kg, a };
  }
  on_ram(e, push) { const { r, t } = e; if (t >= r.dead) return; r.dead = r.gone = t; push({ t, k: 'boom', p: r.ram.p.clone(), kg: r.ram.kg, by: r, hit: r.ram.a.target?.a, snd: r.def.sounds?.impact || ORDNANCE.kamikaze.hit }); }

  #fire(r, a, push) {
    if ((a.weapon || r.it?.weapon) === 'kamikaze') { if (r.ram?.a === a) push({ t: r.ram.t, k: 'ram', r }); return; }
    const w = r.type === 'soldier' ? r.unit.wi : null, key = a.weapon || (w ? w.shot : r.it.weapon) || (r.type === 'soldier' ? null : 'cannon'), o = ORDNANCE[key]; if (!o || (r.type === 'soldier' && !w)) return;
    const gap = w?.rpm ? 60 / w.rpm : o.gap, R = rng(hash(a.id)), n = clamp(a.count || (o.burst && a.dur ? 999 : 1), 1, 400), end = a.t + (a.dur || 1); let t = a.t, k = 0, b = 0;
    while (k < n && t <= end + 0.001 || k === 0) { push({ t, k: 'shot', r, a, o, key, n: k, seed: hash(a.id + k) }); k++; b++; if (o.burst && b >= o.burst && !w?.rpm) { t += gap * 4; b = 0; } else if (o.burst && w && b >= o.burst) { t += Math.max(gap, 0.28 + R() * 0.4); b = 0; } else t += gap; if (n < 999 && !a.dur && k >= n) break; }
  }

  on_shot(e, push, E) {
    const { r, a, o, t } = e; if (t >= r.dead) return;
    this.pose(r, t); const p = new V(), d = new V(); r.unit.muzzle(p, d, o); const seed = e.seed, R = rng(seed), tg = new V(), has = this.targetOf(a.target, t, tg); if (!has) tg.copy(p).addScaledVector(d, 300);
    // nothing starts inside the barrel: the shot begins where the bore ends, a missile with its nose already clear of the tube
    p.addScaledVector(d, o.mode === 'missile' ? Math.max(0.2, o.len || 1) : o.mode === 'bomb' ? (o.len || 1) * 0.5 : o.mode === 'bullet' ? 0.06 : 0.25);
    const dist = p.distanceTo(tg), own = r.def.sounds || {}; r.shots.push({ t, k: o.recoil || 0 });
    if (o.sound && !(o.mode === 'bomb')) this.audio.push({ t, id: own.launch || o.sound, p: p.clone(), g: o.mode === 'bullet' ? 0.8 : 1.15, loud: o.power > 3 ? 3 : 1, rate: 0.96 + R() * 0.08 });
    // what the gun itself does afterwards: the case is thrown out, the breech closes again
    if (!own.launch && r.type === 'soldier' && o.mode === 'bullet') this.audio.push({ t: t + 0.3 + R() * 0.25, id: 'brass', p: p.clone(), g: 0.3, near: 22 });
    else if (!own.launch && o.mode !== 'missile' && o.power > 3) this.audio.push({ t: t + 0.45 + R() * 0.2, id: 'breech', p: p.clone(), g: 0.5, near: 45 });
    else if (!own.launch && o.mode === 'missile') this.audio.push({ t: t + 0.06, id: 'rocket_whoosh', p: p.clone(), g: 0.5, near: 90, cut: 1.4 });
    if (o.power) this.fx.muzzle(E, t, p, d, o.power * (r.type === 'soldier' ? 1 : 1), seed); if (o.power > 3) this.fx.dustKick(E, t, { x: p.x, y: this.ground(p.x, p.z), z: p.z }, 3.2, seed, this.dust);
    const lead = (sp) => { let T = dist / sp; for (let i = 0; i < 4; i++) { this.targetOf(a.target, t + T, tg) || 0; T = Math.max(p.distanceTo(tg) / sp, 0.02); } return T; };
    if (o.mode === 'bullet') {
      const spread = (r.type === 'soldier' ? 0.0045 : 0.006) * (a.spread ?? 1), T = lead(o.v0), hitN = 2 + Math.floor(R() * 3), straight = has && a.target?.a && a.lethal !== false && (e.n + 1) % hitN === 0;
      const to = tg.clone(); if (!straight) to.add(v1.set((R() - 0.5), (R() - 0.35) * 0.7, (R() - 0.5)).multiplyScalar(dist * spread * 4 + 0.5));
      const gy = this.ground(to.x, to.z); let hitGround = false; if (!straight && a.target?.a) { const u = v2.copy(to).sub(p).normalize(); to.addScaledVector(u, 14 + R() * 25); const gy2 = this.ground(to.x, to.z); if (u.y < 0 || to.y < gy2 + 0.6) { to.y = gy2; hitGround = true; } } else if (!straight) { to.y = Math.max(gy, to.y - 0.5); hitGround = to.y - gy < 0.6; if (hitGround) to.y = gy; }
      const Tt = Math.max(p.distanceTo(to) / o.v0, 0.02); if (e.n % (o === ORDNANCE.lmg || o === ORDNANCE.hmg ? 3 : 5) === 0 && dist > 15) this.#trace(E, t + 0.006, Tt * 0.98, p, d, to, r.def.tracer === 'green' ? [1.2, 6, 1.6] : [6, 2.4, 0.8], 0.045);
      push({ t: t + Tt, k: 'bullet', p: to, r: straight ? this.rt.get(a.target.a) : null, dir: v1.copy(to).sub(p).normalize().clone(), seed, dirt: hitGround, heavy: o === ORDNANCE.hmg });
    } else if (o.mode === 'direct') {
      const T = lead(o.v0), to = tg.clone(); if (o.kg < 1) to.add(v1.set(R() - 0.5, (R() - 0.4) * 0.5, R() - 0.5).multiplyScalar(1 + dist * 0.006)); to.y = Math.max(to.y, this.ground(to.x, to.z));
      this.#trace(E, t + 0.01, T, p, d, to, [7, 3, 1], o.kg > 1 ? 0.16 : 0.08); push({ t: t + T, k: 'boom', p: to, kg: o.kg, by: r, hit: a.target?.a, snd: own.impact || o.hit, seed });
    } else if (o.mode === 'arc') {
      let T = this.#arcT(Math.hypot(tg.x - p.x, tg.z - p.z), o); this.targetOf(a.target, t + T, tg); const to = tg.clone().add(v1.set(R() - 0.5, 0, R() - 0.5).multiplyScalar((a.spread ?? 1) * (6 + dist * 0.008))); to.y = this.ground(to.x, to.z); T = this.#arcT(Math.hypot(to.x - p.x, to.z - p.z), o);
      if (o.whistle && T > 1.6) this.audio.push({ t: t + T - 1.5, id: 'incoming', p: to.clone(), g: 0.8, cut: 1.5 }); this.#shell(t, T, p.clone(), to, 'missile', 0.75, null); push({ t: t + T, k: 'boom', p: to, kg: o.kg, by: r, snd: own.impact || o.hit, seed });
    } else if (o.mode === 'bomb') {
      const T0 = r.track, vx = (at(T0.x, t + DT) - at(T0.x, t)) / DT, vz = (at(T0.z, t + DT) - at(T0.z, t)) / DT; const h = p.y - this.ground(p.x + vx * 4, p.z + vz * 4), T = Math.sqrt(2 * Math.max(h, 2) / G), to = has ? tg.clone() : new V(p.x + vx * T, 0, p.z + vz * T); to.y = this.ground(to.x, to.z);
      this.#shell(t, T, p.clone(), to, 'missile', o.len, null, true); this.audio.push({ t: Math.max(t, t + T - 2), id: 'incoming', p: to.clone(), g: 1, cut: 2 }); push({ t: t + T, k: 'boom', p: to, kg: o.kg, by: r, snd: own.impact || o.hit, seed });
    } else if (o.mode === 'missile') {
      let T = Math.max(dist / o.speed * (o.style === 'ballistic' ? 2.1 : o.style === 'arc' ? 1.35 : 1.15), 0.5); const sp = a.speed || 1;
      for (let i = 0; i < 4; i++) { this.targetOf(a.target, t + T, tg); T = Math.max(p.distanceTo(tg) / (o.speed * sp) * (o.style === 'ballistic' ? 2.1 : o.style === 'arc' ? 1.35 : 1.15), o.style === 'direct' ? 0.35 : 1.6); }
      const to = tg.clone(); if (!a.target?.a) to.y = Math.max(to.y, this.ground(to.x, to.z)); if (!o.air && a.spread) to.add(v1.set(R() - 0.5, 0, R() - 0.5).multiplyScalar(a.spread * 20));
      const path = this.#route(o, p.clone(), d.clone(), to, r), obj = this.#shell(t, T, path, to, o.model, o.len, r, false, true); r.launches.push(t);
      // it leaves the tube under its own power: the motor burns at the nozzle from the first frame, the tube blows out behind
      const blast = o.back ? 1.1 : clamp((o.len || 1) * 0.55, 1, 3);
      this.fx.muzzle(E, t, p, d, clamp((o.size || 0.4) * 2.6, 0.7, 3.2), seed); // the tongue of flame that comes out of the tube first
      this.fx.nozzle(E, t, t + Math.min(T, o.style === 'ballistic' ? 4 : 2.2), obj.tail, o.size, o.size);
      if (o.back) { this.fx.backblast(E, t, p, d, blast, seed); this.fx.dustKick(E, t, { x: p.x - d.x * 2.4, y: this.ground(p.x, p.z), z: p.z - d.z * 2.4 }, 1.6, seed, this.dust, 12); }
      else if (r.it.kind !== 'aircraft') { this.fx.backblast(E, t, p, d, blast * 1.4, seed); this.fx.dustKick(E, t, { x: p.x - d.x * 5, y: this.ground(p.x, p.z), z: p.z - d.z * 5 }, 4.5, seed, this.dust, 34); }
      this.fx.trail(t, t + T, obj.tail, o.size, seed, o.style === 'cruise' ? 3 : o.style === 'ballistic' ? T * 0.6 : 1e9); this.audio.push({ t: t + 0.12, id: 'rocket_burn', follow: obj.pos, dur: T - 0.12, g: 0.8, loop: true, loud: 2 });
      push({ t: t + T, k: 'boom', p: to, kg: a.kg || o.kg, by: r, hit: a.target?.a, snd: own.impact || o.hit, seed, air: o.air });
    }
  }
  /** a tracer that leaves along the bore and only then comes round onto the line of sight */
  #trace(E, t, T, p, d, to, col, w) {
    const L = p.distanceTo(to); if (L < 1e-3) return;
    const k = d.dot(v1.copy(to).sub(p).multiplyScalar(1 / L)), bend = Math.acos(clamp(k, -1, 1));
    if (bend < 0.035 || L < 2) { this.fx.tracer(E, t, t + T, p, to, col, w); return; }
    const m = p.clone().addScaledVector(d, Math.min(L * 0.22, 2.5 + L * 0.03)), T1 = Math.max(p.distanceTo(m) * T / L, 0.012);
    this.fx.tracer(E, t, t + T1, p, m, col, w * 1.25); this.fx.tracer(E, t + T1, t + T, m, to, col, w);
  }
  #route(o, p0, d, p3, r) {
    const L = p0.distanceTo(p3), p1 = p0.clone(), p2 = p3.clone(), dir = p3.clone().sub(p0).normalize();
    if (o.style === 'sam') { p1.addScaledVector(r.type === 'soldier' ? d.lerp(dir, 0.4).normalize() : d.y > 0.3 ? d : v1.set(d.x * 0.3, 1, d.z * 0.3).normalize(), L * 0.38); p2.addScaledVector(dir, -L * 0.3); }
    else if (o.style === 'ballistic') { const h = Math.max(L * 0.75, 350); p1.add(v1.set(dir.x * L * 0.04, h, dir.z * L * 0.04)); p2.add(v1.set(-dir.x * L * 0.22, h * 0.9, -dir.z * L * 0.22)); }
    else if (o.style === 'arc') { p1.add(v1.set(d.x, Math.max(d.y, 0.75), d.z).multiplyScalar(L * 0.42)); p2.add(v1.set(-dir.x * L * 0.28, L * 0.38, -dir.z * L * 0.28)); }
    else if (o.style === 'cruise') { p1.add(v1.set(dir.x * L * 0.12, Math.min(140, L * 0.28), dir.z * L * 0.12)); p2.add(v1.set(-dir.x * L * 0.45, Math.min(38, L * 0.12) - (p3.y - p0.y) * 0.2, -dir.z * L * 0.45)); }
    else { p1.addScaledVector(d, L * 0.3); p2.addScaledVector(dir, -L * 0.3); }
    return new THREE.CubicBezierCurve3(p0, p1, p2, p3);
  }
  /** visible projectile; path = curve (powered flight) or start point (free fall) */
  #shell(t, T, path, to, model, len, by, bomb, accel) {
    const g = this.mm?.[model], obj = new THREE.Group(); let L = 1;
    if (g) { const m = g.scene.clone(true), b = new THREE.Box3().setFromObject(m), s = b.getSize(new V()), c = b.getCenter(new V()); L = Math.max(s.x, s.y, s.z); m.position.sub(c); const h = new THREE.Group(); h.add(m); if (s.x === L) h.rotation.y = -Math.PI / 2; else if (s.y === L) h.rotation.x = Math.PI / 2; h.scale.setScalar(len / L); obj.add(h); }
    const pos = path.isCurve || path.getPoint ? (s, o = new V()) => { const u = clamp((s - t) / T, 0, 1); return path.getPoint(clamp(accel ? 0.1 * u + 0.9 * u * u : (u + 1.1 * u * u) / 2.1, 0, 1), o); } : (s, o = new V()) => { const u = clamp((s - t) / T, 0, 1), k = s - t; return bomb ? o.set(lerp(path.x, to.x, u), path.y + (to.y - path.y) * u * u, lerp(path.z, to.z, u)) : o.set(lerp(path.x, to.x, u), lerp(path.y, to.y, u) + 0.5 * G * clamp(k, 0, T) * (T - clamp(k, 0, T)), lerp(path.z, to.z, u)); };
    // the back end of the projectile: where the motor burns and the smoke starts
    const tail = (s, o = new V()) => { pos(s, o); if (len) { const a = pos(Math.min(s + 0.02, t + T), new V()), b = pos(Math.max(s - 0.02, t), new V()); a.sub(b); if (a.lengthSq() > 1e-10) o.addScaledVector(a.normalize(), -len); } return o; };
    obj.visible = false; this.root.add(obj); const m = { t0: t, t1: t + T, pos, tail, obj, by, len: len || 0 }; this.missiles.push(m); return m;
  }
  on_lob(e, push) { const { r, a, t } = e; if (t >= r.dead) return; this.pose(r, t); const p = r.unit.char.bonePos('rHand', new V()), to = new V(); if (!this.targetOf(a.target, t, to)) to.copy(p).add(v1.set(0, 0, 18).applyQuaternion(r.unit.object.quaternion)); to.y = this.ground(to.x, to.z); const T = 1 + p.distanceTo(to) * 0.045; this.#shell(t, T, p, to, 'missile', 0.14, r); push({ t: t + T + 0.9, k: 'boom', p: to, kg: a.kg || 0.35, by: r, snd: r.def.sounds?.impact || 'grenade' }); }

  on_bullet(e, push, E) {
    const { r, t, p, dir, seed } = e; this.audio.push({ t: t - 0.02, id: 'crack', p: p.clone(), g: 0.25, near: 40 });
    if (r && t < r.dead) {
      if (r.type === 'soldier') { this.fx.impact(E, t, p, seed, false, [0.32, 0.1, 0.08], 0.5); this.audio.push({ t, id: 'pain', r, g: 0.6 }); this.#kill(r, t, dir.clone().multiplyScalar(e.heavy ? 85 : 34), 'chest'); }
      else if (r.it.kind === 'aircraft' && e.heavy) { r.hits = (r.hits || 0) + 1; if (r.hits > 6) push({ t: t + 0.01, k: 'destroy', r, act: {} }); }
      else { this.fx.impact(E, t, p, seed, true); this.audio.push({ t, id: 'ricochet', p, g: 0.5, near: 70 }); }
    } else if (e.dirt) { this.fx.impact(E, t, p, seed, false, this.dust, e.heavy ? 1.5 : 1); this.audio.push({ t, id: 'bullet_dirt', p, g: 0.5, near: 70 }); }
  }

  on_boom(e, push) {
    const { t, p, kg } = e, gy = this.ground(p.x, p.z), h = p.y - gy, sea = this.terrain.seaLevel > this.terrain.height(p.x, p.z), kind = h > Math.cbrt(kg) * 2.2 ? 'air' : sea ? 'water' : 'ground', seed = e.seed ?? hash('b' + t + p.x);
    if (e.air && e.hit) { const r = this.rt.get(e.hit); if (r && t >= r.dead) return; }
    this.fx.explosion(t, p, kg, kind, seed, this.dust, gy); this.blasts.push({ t, p: p.clone(), kg });
    this.audio.push({ t, id: e.snd || (kg > 150 ? 'boom_tnt' : kg > 25 ? 'boom_large' : kg > 2 ? 'boom_medium' : 'grenade'), p: p.clone(), g: clamp(0.55 + Math.cbrt(kg) * 0.22, 0.5, 2.2), loud: 1 + Math.cbrt(kg), boom: true }); if (kg > 2 && kind === 'ground') this.audio.push({ t: t + 0.35, id: 'debris', p: p.clone(), g: 0.5, near: 160 });
    const w3 = Math.cbrt(kg);
    for (const r of this.rt.values()) {
      if (!r.unit || t >= r.dead || r.def.invulnerable) continue; this.position(r, t, v1); const d = v1.distanceTo(p);
      if (r.type === 'soldier') { if (d < w3 * 3.6 + 0.6) { const f = v1.clone().sub(p); f.y = Math.max(f.y, 0) + d * 0.5 + 0.3; this.#kill(r, t, null, null, { p, kg }); } }
      else if (r.it.kind === 'props') continue;
      else { const reach = Math.max(0, d - r.unit.radius * 0.75); const armour_ = r.it.drive === 'tracked' ? 1 : r.it.kind === 'ships' ? 40 : 0.35; const direct = e.hit === r.def.id || reach < 1.2; if ((direct && kg >= 2 * armour_) || (reach < w3 * 1.1 && kg > 8 * armour_)) push({ t: t + 0.03, k: 'destroy', r, act: {}, from: p }); }
    }
  }
  #kill(r, t, force, bone, blast) { if (t >= r.dead || r.def.invulnerable) return; r.dead = t; r.why = { force, bone, blast }; this.dyn.set(r.def.id, { r, t0: t, kind: 'rag', buf: [], n: 0 }); this.audio.push({ t: t + 0.05, id: r.def.sounds?.die || 'death', r, g: 0.7 }); this.audio.push({ t: t + 0.75, id: 'body_fall', r, g: 0.7, near: 60 }); }
  on_die(e) { const a = e.act, d = a.force ? new V(...a.force) : a.target && this.targetOf(a.target, e.t, v1) ? v1.clone().sub(this.position(e.r, e.t, new V())).multiplyScalar(-1).setY(0.1).normalize().multiplyScalar(60) : null; if (e.r.type === 'soldier') this.#kill(e.r, e.t, d, 'chest'); }
  on_destroy(e, push) {
    const { r, t } = e; if (t >= r.dead || r.type === 'soldier') return; const u = r.unit, own = r.def.sounds || {}; this.pose(r, t); const p = this.position(r, t, new V()); r.dead = t;
    const size = clamp(Math.cbrt(u.half[0] * u.half[1] * u.half[2] * 8) * 0.55, 0.8, 5.5);
    if (r.it.kind === 'aircraft') {
      const T = r.track, v = new V((at(T.x, t + DT) - at(T.x, t - DT)) / (2 * DT), (at(T.y, t + DT) - at(T.y, t - DT)) / (2 * DT), (at(T.z, t + DT) - at(T.z, t - DT)) / (2 * DT)), c = 0.16, fall = (s, o) => { const k = Math.min(s, r.crash?.t ?? 1e9) - t, x = (1 - Math.exp(-c * k)) / c; return o.set(p.x + v.x * x, p.y + v.y * x - 0.5 * G * 0.8 * k * k / (1 + 0.05 * k), p.z + v.z * x); };
      let s = t; const o = new V(); while (s < t + 60) { fall(s, o); if (o.y <= this.ground(o.x, o.z) + 0.5) break; s += 0.04; } r.crash = { t: s, fall, spin: (hash(r.def.id) % 2 ? 1 : -1) * (r.it.drive === 'heli' ? 3.4 : 1.6) }; fall(s, o); r.crash.p = o.clone(); r.crash.p.y = this.ground(o.x, o.z) + u.half[1] * 0.4;
      if (s - t > 0.4) { this.fx.explosion(t, p, 9, 'air', hash(r.def.id)); this.audio.push({ t, id: own.destroy || 'boom_medium', p: p.clone(), g: 1.2, loud: 3, boom: true }); this.fx.burn(t, s, (x) => fall(x, new V()), size * 0.55, hash(r.def.id + 'f'), -1e6); }
      push({ t: s, k: 'boom', p: r.crash.p.clone(), kg: r.it.drive === 'jet' ? 160 : 60, by: r, snd: own.destroy }); this.fx.burn(s + 0.3, this.duration + 6, () => r.crash.p, size, hash(r.def.id + 'g'), this.ground(r.crash.p.x, r.crash.p.z) - 0.1); return;
    }
    const c = p.clone(); c.y += u.center[1]; const kg = r.it.kind === 'ships' ? 220 : r.it.drive === 'tracked' ? 22 : 12;
    this.fx.explosion(t, c, kg, 'ground', hash(r.def.id), this.dust, p.y); this.blasts.push({ t, p: e.from ? e.from.clone() : c.clone().setY(p.y), kg: kg * 0.6, own: r.def.id }); this.audio.push({ t, id: own.destroy || 'boom_large', p: c, g: 1.5, loud: 3.5, boom: true }); this.audio.push({ t: t + 0.05, id: 'metal_heavy', p: c, g: 0.8, near: 200 });
    this.fx.burn(t + 0.4, this.duration + 6, (s) => { const m = this.dynPos(r, s, new V()); return m || p; }, size, hash(r.def.id + 'b'), p.y - 0.1);
    if (r.it.kind === 'vehicles') this.dyn.set(r.def.id, { r, t0: t, kind: 'hull', buf: [], n: 0, turret: !!u.n.turret && (r.it.drive === 'tracked' || e.act?.cookoff) && e.act?.cookoff !== false });
    for (const x of this.rt.values()) if (x.type === 'soldier' && t < x.dead && this.position(x, t, v2).distanceTo(c) < 6 + u.radius * 0.3) this.#kill(x, t + 0.02, null, null, { p: c, kg });
  }
  dynPos(r, t, out) { const d = this.dyn.get(r.def.id); if (!d || !d.n) return null; const i = clamp(Math.floor((t - d.t0) / STEP), 0, d.n - 1); return out.fromArray(d.buf[i]); }

  #ambient(r, dur) {
    if (r.type === 'soldier' || !r.track || r.it.kind === 'props') return; const T = r.track, veh = r.it.kind === 'vehicles', stop = Math.min(r.dead, dur), S = [];
    if (veh && !(this.terrain.seaLevel > this.terrain.height(T.x[0], T.z[0]))) for (let t = 0; t < stop; t += 0.07) { const v = at(T.speed, t); if (v < 1.6) continue; const yaw = atAngle(T.yaw, t); S.push({ t, speed: v, p: { x: at(T.x, t) - Math.sin(yaw) * r.unit.half[2] * 0.8, y: at(T.y, t), z: at(T.z, t) - Math.cos(yaw) * r.unit.half[2] * 0.8 } }); }
    if (r.it.drive === 'heli') for (let t = 0; t < stop; t += 0.09) { const h = at(T.y, t) - this.ground(at(T.x, t), at(T.z, t)); if (h < 16) { const a = t * 47; S.push({ t, speed: 13 * (1 - h / 17), p: { x: at(T.x, t) + Math.cos(a) * 6, y: at(T.y, t) - h, z: at(T.z, t) + Math.sin(a) * 6 } }); } }
    this.fx.wheelDust(S.slice(0, 2500), veh ? r.unit.half[0] * 1.5 : 5, hash(r.def.id), this.dust);
  }

  // --- pose the world at time t ---------------------------------------------------------------------------------------------
  pose(r, t) {
    if (!r.unit || !r.track) return; const u = r.unit;
    if (r.type === 'soldier') return void u.evaluate(t, this.ctx);
    const T = r.track, o = u.object, d = r.it.drive; this.position(r, t, o.position); let yaw = atAngle(T.yaw, t), p = at(T.pitch, t), rl = at(T.roll, t);
    if (T.free && t >= T.free.t0) { const F = T.free.d, k = clamp((t - T.free.t0) * 30, 0, F.length - 1.001), i = Math.floor(k), A = F[i], B = F[i + 1] || A; o.quaternion.set(A[4], A[5], A[6], A[7]).slerp(q1.set(B[4], B[5], B[6], B[7]), k - i); }
    else { o.quaternion.setFromEuler(eu.set(p, yaw, rl)); }
    if (d === 'ship') { const L = u.half[2] * 0.6, s = Math.sin(yaw), c = Math.cos(yaw), k = clamp(120 / (u.half[2] * 2), 0.12, 1), f = waveHeight(o.position.x + s * L, o.position.z + c * L, t), b = waveHeight(o.position.x - s * L, o.position.z - c * L, t), l = waveHeight(o.position.x + c * u.half[0], o.position.z - s * u.half[0], t), m = waveHeight(o.position.x - c * u.half[0], o.position.z + s * u.half[0], t); o.quaternion.setFromEuler(eu.set(-Math.atan2(f - b, 2 * L) * k * 0.8 + p, yaw, rl + Math.atan2(l - m, 2 * u.half[0]) * k * 0.4)); }
    if (d === 'tracked' || d === 'wheeled') {
      let sp = at2(T.sway, t, 0), sr = at2(T.sway, t, 1); for (const s of r.shots) { const x = t - s.t; if (x >= 0 && x < 1.6 && s.k > 0.05) { const k = s.k * Math.exp(-x * 3.6) * Math.sin(x * 9) * clamp(20000 / (r.it.mass || 20000), 0.2, 1.2), y = r.aim ? atAngle(r.aim.yaw, s.t) : 0; sp -= k * 0.055 * Math.cos(y); sr += k * 0.055 * Math.sin(y); } }
      if (d === 'wheeled' || d === 'tracked') u.body.quaternion.setFromEuler(eu.set(sp, 0, sr));
      const dist = at(T.dist, t), y1 = atAngle(T.yaw, t + 0.15), y0 = atAngle(T.yaw, t - 0.15), v = Math.max(at(T.speed, t), 0.5), steer = clamp(Math.atan(turn(y1 - y0) / 0.3 * u.half[2] * 1.3 / v), -0.55, 0.55) * (v > 0.6 ? 1 : 0), rev = r.def.reverse ? -1 : 1;
      o.updateMatrixWorld(true); this.#wheels(r, dist * rev, d === 'wheeled' ? steer : 0, t);
    }
    if (u.rotors.length) for (const w of u.rotors) { const on = r.def.engine === false && at(T.speed, t) < 0.5 ? 0 : 1, sp = w.axis === 'y' ? 27 : w.axis === 'x' ? 90 : 70; w.o.quaternion.setFromAxisAngle(w.axis === 'y' ? v3.set(0, 1, 0) : w.axis === 'x' ? v3.set(1, 0, 0) : v3.set(0, 0, 1), t * sp * on).premultiply(w.rest); }
    if (u.n.aaradarbar) u.n.aaradarbar.rotation.y = t * 3; if (r.aim) { let pi = at(r.aim.pitch, t); u.aim(atAngle(r.aim.yaw, t), pi); }
    if (u.n.gun && u.gunLocal) { let k = 0; for (const s of r.shots) { const x = t - s.t; if (x >= 0 && x < 1.2) k = Math.max(k, s.k * (x < 0.05 ? x / 0.05 : Math.exp(-(x - 0.05) * 4))); } u.n.gun.position.copy(u.gunLocal); if (k > 0.001 && r.it.drive !== 'wheeled' || k > 0.01) u.n.gun.position.add(v3.set(0, 0, -0.42 * k).applyQuaternion(u.n.gun.quaternion)); }
    const b = r.dead < Infinity ? smooth(0, 2.5, t - r.dead) : 0; u.st.burn.value = t > r.dead ? 0.55 + 0.45 * b : 0;
    if (r.it.kind === 'aircraft') { o.visible = true; if (r.crash && t > r.dead) { r.crash.fall(t, o.position); const k = Math.min(t, r.crash.t) - r.dead; q1.setFromEuler(eu.set(Math.min(k * 0.4, 1.1), r.it.drive === 'heli' ? k * r.crash.spin : 0, r.it.drive === 'heli' ? 0.2 * Math.sin(k * 3) : k * r.crash.spin)); this.#frozen(r, o.quaternion); o.quaternion.multiply(q1); if (t >= r.crash.t) { o.position.copy(r.crash.p); eu.setFromQuaternion(o.quaternion); o.quaternion.setFromEuler(eu.set(0.12, eu.y, 0.25)); } } }
    else if (r.it.kind === 'ships' && t > r.dead) { const k = t - r.dead; o.position.y -= Math.min(k * k * 0.02, u.half[1] * 2.4); this.position(r, r.dead, v3); o.position.x = v3.x; o.position.z = v3.z; o.quaternion.multiply(q1.setFromEuler(eu.set(Math.min(k * 0.006, 0.2), 0, Math.min(k * 0.012, 0.45)))); }
  }
  #frozen(r, q) { q.setFromEuler(eu.set(at(r.track.pitch, r.dead), atAngle(r.track.yaw, r.dead), at(r.track.roll, r.dead))); }
  #wheels(r, dist, steer, t) {
    const u = r.unit; for (const w of u.wheels) {
      w.o.quaternion.copy(w.rest); q1.setFromAxisAngle(v3.set(1, 0, 0), dist / w.r); if (steer && w.c.z > u.zMid + 0.1) q1.premultiply(q2.setFromAxisAngle(v3.set(0, 1, 0), steer));
      w.o.quaternion.premultiply(q1); if (t !== undefined && t < r.dead) { v3.set(w.c.x, 0, w.c.z).applyMatrix4(u.object.matrixWorld); w.o.position.copy(w.pos); w.o.position.y += clamp(this.terrain.surface(v3.x, v3.z) - v3.y, -0.14, 0.16); }
    }
  }

  evaluate(t) {
    this.t = t;
    for (const r of this.rt.values()) {
      if (!r.unit || !r.track) continue; const d = this.dyn.get(r.def.id), born = r.def.enter || 0; const vis = t >= born && !(r.def.exit && t > r.def.exit) && !r.def.hidden && t < r.gone; r.unit.object.visible = vis; if (r.unit.weapon) r.unit.weapon.visible = vis;
      if (!vis) continue; if (d && t >= d.t0 && d.n) this.#applyDyn(d, t); else { if (r.type === 'machine' && r.popped) this.#unpop(r); this.pose(r, Math.min(t, d ? d.t0 : Infinity)); }
    }
    for (const [id, d] of this.dyn) if (d.kind === 'prop' && d.n && t >= d.t0) { /* handled above */ }
    for (const m of this.missiles) {
      const on = t >= m.t0 && t < m.t1; m.obj.visible = on; if (!on) continue;
      m.pos(t, m.obj.position); m.pos(Math.min(t + 0.02, m.t1), v1); m.pos(Math.max(t - 0.02, m.t0), v2); v1.sub(v2);
      if (v1.lengthSq() > 1e-8) { v1.normalize(); m.obj.quaternion.setFromUnitVectors(v3.set(0, 0, 1), v1); } // the nose leads, the tail trails
      // pos() follows the nose, so the body of the projectile hangs behind it: at the moment of firing it is just clear of the tube
      m.obj.position.addScaledVector(v1, -(m.len || 0) * 0.5);
    }
  }
  #sample(d, t, out) { const f = clamp((t - d.t0) / STEP, 0, d.n - 1), i = Math.floor(f), k = f - i, A = d.buf[i], B = d.buf[Math.min(i + 1, d.n - 1)]; if (k < 0.01 || A === B) return A; for (let j = 0; j < A.length; j += 7) { for (let c = 0; c < 3; c++) out[j + c] = A[j + c] + (B[j + c] - A[j + c]) * k; q1.fromArray(A, j + 3).slerp(q2.fromArray(B, j + 3), k).toArray(out, j + 3); } return out; }
  #applyDyn(d, t) {
    const r = d.r, S = this.#sample(d, t, (d.tmp ??= new Float32Array(RAG_STRIDE + 7)));
    if (d.kind === 'rag') {
      if (r.posedAt !== d.t0 || d.rev !== this.version) { this.pose(r, d.t0); copyPose((d.base ??= newPose()), r.unit.pose); r.posedAt = d.t0; d.rev = this.version; d.root = { p: r.unit.object.position.clone(), q: r.unit.object.quaternion.clone() }; }
      const c = r.unit.char; c.object.position.copy(d.root.p); c.object.quaternion.copy(d.root.q); ragdollPose(c, S, 0, d.base, c.pose); c.applyPose(c.pose); if (t - d.t0 > 0.5) r.unit.corpseFace(); else c.setFace({ expression: 'pain', amount: 1 });
      if (r.unit.weapon) { const w = r.unit.weapon; w.matrix.compose(v1.fromArray(S, RAG_STRIDE), q1.fromArray(S, RAG_STRIDE + 3), v2.setScalar(1)); w.matrixWorldNeedsUpdate = true; }
    } else {
      const o = r.unit.object; if (d.kind === 'hull') { this.pose(r, d.t0); r.unit.st.burn.value = 0.55 + 0.45 * smooth(0, 2.5, t - d.t0); r.unit.body.quaternion.identity(); } else this.pose(r, d.t0);
      o.position.fromArray(S, 0); o.quaternion.fromArray(S, 3); o.updateMatrixWorld(true);
      if (d.turret && S.length > 7) { const T = r.unit.n.turret; r.popped ??= { p: T.position.clone(), q: T.quaternion.clone() }; T.parent.updateWorldMatrix(true, false); const M = new THREE.Matrix4().copy(T.parent.matrixWorld).invert().multiply(new THREE.Matrix4().compose(v1.fromArray(S, 7), q1.fromArray(S, 10), T.getWorldScale(v2))); M.decompose(T.position, T.quaternion, T.scale); }
    }
  }
  #unpop(r) { const T = r.unit.n.turret; T.position.copy(r.popped.p); T.quaternion.copy(r.popped.q); r.popped = null; }

  // --- physics: recorded once from the first blow onwards, replayed on every scrub ------------------------------------------------------
  resetSim() { this.phys?.dispose(); this.phys = null; for (const r of this.rt.values()) if (r.popped) this.#unpop(r); this.dyn.clear(); this.sim = { i: 0 }; }
  get needsSim() { return this.dyn.size > 0 || (this.blasts.length > 0 && [...this.rt.values()].some((r) => r.it?.dynamic)); }
  simulated(t) { return !this.needsSim || this.sim.i * STEP >= t - 1e-6; }
  #world() {
    const P = (this.phys = new Phys()); P.heightfield(this.terrain.field()); this.kin = [];
    for (const r of this.rt.values()) {
      if (!r.unit || r.type === 'soldier') continue; const u = r.unit, s = r.def.scale || 1; this.pose(r, 0); u.object.updateMatrixWorld(true);
      if (r.it.kind === 'props') {
        if (/tent|camo|bush|helipad|tree|palm/.test(r.it.id)) continue; const pts = u.points().map((p) => p.multiplyScalar(s));
        if (r.it.dynamic) { const b = P.body(P.hull(pts), u.object.position, u.object.quaternion, { mass: r.it.dynamic, friction: 0.6 }); P.bi.DeactivateBody(b.GetID()); const d = { r, t0: 0, kind: 'prop', buf: [], n: 0, body: b, live: true }; this.dyn.set(r.def.id, d); }
        else P.body(P.offsetShape(P.box(...u.half.map((h) => Math.max(h * s, 0.03))), { x: u.center[0] * s, y: u.center[1] * s, z: u.center[2] * s }, { x: 0, y: 0, z: 0, w: 1 }), u.object.position, u.object.quaternion, { type: 'static' });
      } else if (r.it.kind === 'vehicles') { const b = P.body(P.offsetShape(P.box(u.half[0] * s, u.half[1] * s, u.half[2] * s), { x: 0, y: u.center[1] * s, z: u.center[2] * s }, { x: 0, y: 0, z: 0, w: 1 }), u.object.position, u.object.quaternion, { type: 'kinematic' }); this.kin.push({ r, b }); }
    }
    P.step();
  }
  #begin(d) {
    const P = this.phys, r = d.r, t = d.t0;
    if (d.kind === 'rag') {
      const c = r.unit.char; this.pose(r, Math.max(0, t - STEP)); const a = Ragdoll.capture(c), wa = r.unit.weapon && new V().setFromMatrixPosition(r.unit.weapon.matrix); this.pose(r, t); const b = Ragdoll.capture(c); d.rag = new Ragdoll(P, c); d.rag.start(b, a, STEP); d.pose0 = b; d.rag.muscles(0.5, b);
      const w = r.why || {}; if (w.force) { const k = { chest: 2, head: 3, hips: 0 }[w.bone] ?? 2; P.impulse(d.rag.bodies[k], w.force, { x: b[k].p.x, y: b[k].p.y + 0.2, z: b[k].p.z }); } if (w.blast) P.blast(w.blast.p, w.blast.kg, d.rag.bodies);
      if (r.unit.weapon) { const m = r.unit.weapon.matrix, p = new V(), q = new Q(), s = new V(); m.decompose(p, q, s); const bx = r.unit.wbox, h = bx.getSize(new V()).multiplyScalar(0.5), ce = bx.getCenter(new V()); d.gun = P.body(P.offsetShape(P.box(h.x, Math.max(h.y * 0.6, 0.02), Math.max(h.z, 0.02), 0.01), ce, { x: 0, y: 0, z: 0, w: 1 }), p, q, { mass: 4, friction: 0.5, ccd: true }); P.setVel(d.gun, p.clone().sub(wa).divideScalar(STEP).clampLength(0, 8).add(v1.set(0, 0.8, 0)), { x: 1.5, y: 1, z: 2 }); if (w.blast) P.blast(w.blast.p, w.blast.kg * 0.4, [d.gun]); }
    } else if (d.kind === 'hull') {
      const u = r.unit, k = this.kin.findIndex((x) => x.r === r); if (k >= 0) { P.remove(this.kin[k].b); this.kin.splice(k, 1); } this.pose(r, Math.max(0, t - STEP)); const p0 = u.object.position.clone(); this.pose(r, t); u.object.updateMatrixWorld(true); const s = r.def.scale || 1, T = u.n.turret, vel = u.object.position.clone().sub(p0).divideScalar(STEP).clampLength(0, 35);
      let pts = []; if (d.turret) { const tp = T.parent, i = tp.children.indexOf(T); T.removeFromParent(); pts = u.points(); tp.children.splice(i, 0, T); T.parent = tp; } else pts = u.points(); pts = pts.map((p) => p.multiplyScalar(s));
      d.body = P.body(P.hull(pts), u.object.position, u.object.quaternion, { mass: r.it.mass || 15000, friction: 0.8, angDamp: 0.4 }); P.setVel(d.body, vel); const lift = clamp(14000 / (r.it.mass || 15000), 0.05, 2.2); P.setVel(d.body, vel.clone().add(v1.set(0, lift * 1.7, 0)), { x: lift * 0.5, y: 0.1, z: lift * ((hash(r.def.id) % 2) ? 0.8 : -0.8) });
      if (d.turret) { T.updateWorldMatrix(true, true); const p = T.getWorldPosition(new V()), q = T.getWorldQuaternion(new Q()), inv = new THREE.Matrix4().compose(p, q, new V(1, 1, 1)).invert(), tp = []; T.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 120)); for (let i = 0; i < a.count; i += st) tp.push(new V().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); }); d.tb = P.body(P.hull(tp), p.add(v1.set(0, 0.35, 0)), q, { mass: (r.it.mass || 40000) * 0.22, friction: 0.7, ccd: true, angDamp: 0.1 }); const R = rng(hash(r.def.id + 't')); P.setVel(d.tb, { x: vel.x + (R() - 0.5) * 5, y: 8.5 + R() * 3.5, z: vel.z + (R() - 0.5) * 5 }, { x: (R() - 0.5) * 4, y: (R() - 0.5) * 2, z: (R() - 0.5) * 4 }); }
    }
    d.live = true; this.#record(d, true);
  }
  #record(d, force) {
    const P = this.phys, prev = d.buf[d.n - 1]; const on = d.kind === 'rag' ? d.rag.awake || (d.gun && P.active(d.gun)) : P.active(d.body) || (d.tb && P.active(d.tb));
    if (!on && prev && !force) { d.buf.push(prev); d.n++; return; }
    let f; if (d.kind === 'rag') { f = new Float32Array(RAG_STRIDE + (d.gun ? 7 : 0)); d.rag.write(f); if (d.gun) { P.get(d.gun, v1, q1); v1.toArray(f, RAG_STRIDE); q1.toArray(f, RAG_STRIDE + 3); } } else { f = new Float32Array(d.tb ? 14 : 7); P.get(d.body, v1, q1); v1.toArray(f, 0); q1.toArray(f, 3); if (d.tb) { P.get(d.tb, v1, q1); v1.toArray(f, 7); q1.toArray(f, 10); } }
    d.buf.push(f); d.n++;
  }
  /** advance the recording up to t. Returns false if the time budget ran out first. */
  simTo(t, budget = Infinity) {
    if (this.simulated(t)) return true; const s = this.sim, end = Math.ceil(t / STEP - 1e-6), t0 = performance.now(); if (!this.phys) this.#world();
    let wake = Infinity; for (const d of this.dyn.values()) if (!d.live) wake = Math.min(wake, d.t0); if (this.blasts.length) wake = Math.min(wake, this.blasts[0].t);
    if (s.i === 0 && wake > 0.1) { const skip = Math.min(end, Math.max(0, Math.floor(wake / STEP) - 8)); if (skip > 0) { s.i = skip; for (const d of this.dyn.values()) if (d.kind === 'prop') { d.t0 = skip * STEP; } for (const k of this.kin) { this.pose(k.r, skip * STEP); this.phys.place(k.b, k.r.unit.object.position, k.r.unit.object.quaternion); } } }
    while (s.i < end) {
      const a = s.i * STEP, b = a + STEP; for (const d of [...this.dyn.values()]) if (!d.live && d.t0 < b) { d.t0 = Math.max(d.t0, a); this.#begin(d); }
      for (const x of this.blasts) if (x.t >= a && x.t < b) { const set = []; for (const d of this.dyn.values()) if (d.live) { if (d.kind === 'rag' && Math.abs(d.t0 - x.t) > STEP * 2) set.push(...d.rag.bodies); else if (d.kind === 'prop') set.push(d.body); else if (d.kind === 'hull' && x.own !== d.r.def.id) set.push(d.body); } if (set.length) this.phys.blast(x.p, x.kg, set); }
      for (const k of this.kin) { this.pose(k.r, b); this.phys.moveKinematic(k.b, k.r.unit.object.position, k.r.unit.object.quaternion); }
      for (const d of this.dyn.values()) if (d.live && d.rag) { const x = b - d.t0; if (x < 0.7) d.rag.muscles(0.42 * (1 - x / 0.7) ** 2 + 0.002, null); else if (!d.limp) { d.limp = true; d.rag.muscles(0, null); } }
      this.phys.step(); s.i++; for (const d of this.dyn.values()) if (d.live) this.#record(d);
      if (performance.now() - t0 > budget) return s.i >= end;
    }
    return true;
  }

  // --- camera ------------------------------------------------------------------------------------------------------------
  cameraDirty() { this._camDirty = true; }
  camera(t, cam) {
    const K = this.project.cams;
    if (this._camArray !== K || this._camDirty || !this._camSorted) { this._camArray = K; this._camSorted = [...K].sort((a, b) => a.t - b.t); this._camDirty = false; }
    const ks = this._camSorted; if (!ks.length) return false; let s = 0; for (let i = 0; i < ks.length; i++) if (ks[i].t <= t + 1e-4 && (i === 0 || ks[i].cut)) s = i; let e = s + 1; while (e < ks.length && !ks[e].cut) e++; const seg = ks.slice(s, e), one = seg.length === 1;
    const o = [0, 0, 0], g = [0, 0, 0], f = [0, 0], k = one ? seg[0] : null; let i = 0; while (i < seg.length - 1 && seg[i + 1].t <= t) i++; const A = seg[i], B = seg[Math.min(i + 1, seg.length - 1)], u = A === B ? 0 : clamp((t - A.t) / (B.t - A.t), 0, 1);
    const base = (x, out) => { if (!x.follow) return null; const r = this.rt.get(x.follow); if (!r?.track) return null; const d = this.dyn.get(x.follow); if (!(d && t >= d.t0 && this.dynPos(r, t, out))) this.position(r, r.type === 'machine' && t > r.dead && !r.crash ? r.dead : t, out); if (r.crash && t > r.dead) r.crash.fall(t, out); return x.heading ? atAngle(r.track.yaw, Math.min(t, r.dead)) : 0; };
    const world = (x, w) => { const b = new V(), y = base(x, b), p = new V(...x[w]); if (y === null && x.agl) p.y += this.ground(p.x, p.z); if (y !== null) p.applyAxisAngle(v3.set(0, 1, 0), y).add(b); return p; };
    // way-points are resolved to world space at the current instant, so a follow shot stays glued to its subject
    const aim = (x) => { if (!x.look || !this.targetOf({ a: x.look }, t, v1)) return null; const r = this.rt.get(x.look); if (r.crash && t > r.dead) r.crash.fall(t, v1); return v1.clone(); };
    const W = seg.map((x) => ({ t: x.t, stop: x.stop, p: world(x, 'pos').toArray(), g: (aim(x) || world(x, 'tgt')).toArray(), f: [x.fov || 40, x.roll || 0] }));
    hermite(W, t, (x) => x.p, 3, o); hermite(W, t, (x) => x.g, 3, g); hermite(W, t, (x) => x.f, 2, f);
    cam.position.fromArray(o); const T = new V(...g);
    const gy = this.terrain.surface(cam.position.x, cam.position.z) + 0.25; if (cam.position.y < gy) cam.position.y = gy;
    const h = lerp(A.hand || 0, B.hand || 0, u); let sx = 0, sy = 0, sr = 0; if (h) { const n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.3 + b * 1.7) * 0.3 + Math.sin(t * a * 5.1 + b) * 0.1; sx += n(1.1, 1) * h * 0.012; sy += n(0.93, 4) * h * 0.01; sr += n(0.7, 2) * h * 0.008; }
    if (this.project.shake !== false) for (const b of this.blasts) { const d = cam.position.distanceTo(b.p), x = t - b.t - d / 343 * 0.6; if (x < 0 || x > 1.6) continue; const a = Math.min(0.035, b.kg ** 0.42 / (d + 4) * 0.075) * Math.exp(-x * 3.6); sx += a * Math.sin(x * 61 + b.kg); sy += a * Math.sin(x * 73 + 1); sr += a * 0.5 * Math.sin(x * 47); }
    cam.up.set(0, 1, 0); cam.lookAt(T); cam.rotateY(sx); cam.rotateX(sy); cam.rotateZ(sr + f[1] * Math.PI / 180); cam.fov = f[0]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.focus = T; return true;
  }
  titles(t) { return this.project.events.filter((e) => e.type === 'title' && t >= e.t && t < e.t + (e.dur || 3)).map((e) => ({ ...e, a: Math.min(1, (t - e.t) / 0.5, (e.t + (e.dur || 3) - t) / 0.5) })); }
  /** the colour laid over the picture: [strength, colour] */
  fade(t) {
    let f = null; for (const e of this.project.events) if (e.type === 'fade' && e.t <= t + 1e-6 && (!f || e.t >= f.t)) f = e; if (!f) return [0, '#000']; const k = clamp((t - f.t) / (f.dur || 1), 0, 1); return [f.dir === 'in' ? 1 - k : k, f.color || '#000'];
  }
}
const at2 = (a, t, c) => { const f = clamp(t / DT, 0, a.length / 2 - 1.001), i = Math.floor(f); return a[i * 2 + c] + (a[i * 2 + 2 + c] - a[i * 2 + c]) * (f - i); };
export { loadPhysics };
