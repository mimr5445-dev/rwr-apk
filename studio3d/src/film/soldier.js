import * as THREE from 'three';
import { Character } from '../rig/character.js';
import { newPose, copyPose, blendPose, addRotation, UPPER_MASK, HAND_MASK } from '../rig/rig.js';
import { BI } from '../rig/bones.js';
import { clamp, smooth, hash } from '../lib/util.js';
import { DT, at, atAngle } from './track.js';

const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0), X = new V(1, 0, 0);
export const STANCES = { stand: 'واقف', crouch: 'قرفصاء', prone: 'منبطح' };
export const READY = { relaxed: 'السلاح على الظهر', ready: 'السلاح جاهز', aim: 'تصويب' };
const C = (n) => 'cmu:' + n + '_Armature';
const SETS = {
  'stand/relaxed': ['idle', 'walk', 'mocap_jog_F@1.7529', 'run', 'sprint'],
  'stand/ready': [C('Rifle idle (low ready)'), 'ready_walk', C('Rifle run'), C('Rifle sprint')],
  'stand/aim': ['aim_idle', C('Rifle walk (aiming)'), 'aim_run', 'aim_sprint'],
  'crouch/relaxed': ['crouch_idle', 'mocap_crouch_F@0.6906'], 'crouch/ready': ['ready_crouch_idle', 'mocap_crouch_F@0.6906'], 'crouch/aim': ['aim_crouch_idle', C('Crouch walk (aiming)')],
  'prone/relaxed': ['prone_idle', 'prone_crawl'], 'prone/ready': ['prone_idle', 'prone_crawl'], 'prone/aim': ['prone_idle', 'prone_crawl'],
};
const q1 = new Q(), q2 = new Q(), q3 = new Q(), v1 = new V(), v2 = new V(), v3 = new V(), m1 = new THREE.Matrix4();

export class Soldier {
  constructor(gltf, item, motions) {
    this.char = new Character(gltf.scene, { override: item.bones }); this.object = this.char.object; this.it = item; this.motions = motions;
    if (!this.char.ok) return;
    this.pose = this.char.pose; this.tmp = newPose(); this.tmp2 = newPose(); this.sets = {}; this.shots = [];
    this.#calibrate();
  }
  #set(key) {
    if (this.sets[key]) return this.sets[key];
    const hip = this.char.hip, L = SETS[key].map((n) => this.motions.get(n)).filter(Boolean).map((m) => ({ m, v: m.speed * hip }));
    const idle = L.shift(); L.sort((a, b) => a.v - b.v);
    return (this.sets[key] = { idle: idle.m, moves: L.filter((x) => x.v > 0.2) });
  }
  // how this character's right hand holds a weapon, measured from the captured aiming pose
  #calibrate() {
    const c = this.char, m = this.motions.get('aim_idle'); if (!m) return;
    m.sample(0, this.pose); c.object.position.set(0, 0, 0); c.object.quaternion.identity(); c.applyPose(this.pose);
    c.boneDelta('rHand', q1); this.grip = q1.clone().invert().multiply(new Q().setFromRotationMatrix(m1.makeBasis(new V(0, 0, 1), new V(0, 1, 0), new V(-1, 0, 0))));
    this.fingers = newPose(); copyPose(this.fingers, this.pose); this.k = c.hip / 0.92;
  }
  setWeapon(gltf, item) {
    this.weapon?.removeFromParent(); this.weapon = null; this.wi = item; if (!gltf) return;
    const w = new THREE.Group(), g = gltf.scene.clone(true); w.add(g); const b = new THREE.Box3().setFromObject(g);
    // the bore: the thin part at the front of the model is the barrel, so its own centre line is where the bullet leaves
    let y = 0, z = 0, n = 0, y0 = 0, z0 = 0, n0 = 0; const len = Math.max(b.max.x - b.min.x, 0.01);
    g.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = true; const a = o.geometry.attributes.position; o.updateWorldMatrix(true, false);
      for (let i = 0; i < a.count; i += 2) {
        v1.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
        if (v1.x > b.max.x - Math.max(0.05, len * 0.06)) { y += v1.y; z += v1.z; n++; }
        else if (v1.x > b.min.x + len * 0.3 && v1.x < b.min.x + len * 0.55) { y0 += v1.y; z0 += v1.z; n0++; }
      }
    });
    const ty = n ? y / n : b.max.y - 0.02, tz = n ? z / n : 0;
    this.tip = new V(b.max.x, ty, tz); this.fore = new V(clamp(b.max.x * 0.5, 0.2, 0.42), ty - 0.045, tz); this.wbox = b;
    // a barrel that is not quite parallel to the model's own +X (bent or broken imports) still fires along itself
    this.bore = n0 ? new V(b.max.x - (b.min.x + len * 0.42), ty - y0 / n0, tz - z0 / n0).normalize() : new V(1, 0, 0);
    w.matrixAutoUpdate = false; this.weapon = w; this.object.parent?.add(w);
  }
  get armed() { return !!this.weapon; }
  stance(t) {
    let cur = { stance: this.def.stance || 'stand', ready: this.def.ready || 'relaxed', t: -9 }, prev = cur;
    for (const a of this.stanceActs) if (a.t <= t) { prev = cur; cur = { stance: a.stance || cur.stance, ready: a.ready || cur.ready, t: a.t }; }
    return { cur, prev };
  }
  key(s) { return `${s.stance}/${this.armed || s.ready !== 'aim' ? (this.armed ? s.ready : 'relaxed') : 'relaxed'}`; }

  /** bakes locomotion phase so that feet advance exactly as far as the body travels */
  bake(def, track) {
    this.lp = undefined; this.def = def; this.track = track; this.seed = hash(def.id); this.stanceActs = def.acts.filter((a) => a.type === 'stance').sort((a, b) => a.t - b.t);
    this.clips = def.acts.filter((a) => a.type === 'clip' || a.type === 'pose' || a.type === 'throw').sort((a, b) => a.t - b.t);
    const ph = (this.phase = new Float32Array(track.N)); let p = (this.seed % 100) / 100;
    for (let i = 0; i < track.N; i++) { ph[i] = p; const S = this.#set(this.key(this.stance(i * DT).cur)), v = track.speed[i]; if (S.moves.length && v > 0.05) p += v * DT / this.#stride(S, v); }
  }
  /** advances the gait while the unit is being steered live */
  live(t, v, dt) { const S = this.#set(this.key(this.stance(t).cur)), i = Math.floor(t / DT); this.lp ??= at(this.phase, t); if (S.moves.length && v > 0.05) this.lp += v * dt / this.#stride(S, v); for (let j = Math.max(0, i - 1); j < Math.min(this.phase.length, i + 5); j++) this.phase[j] = this.lp; }
  #stride(S, v) { const L = S.moves; if (v <= L[0].v) return Math.max(L[0].v * L[0].m.dur * (0.45 + 0.55 * v / L[0].v), 0.25); for (let i = 1; i < L.length; i++) if (v <= L[i].v) { const k = (v - L[i - 1].v) / (L[i].v - L[i - 1].v); return L[i - 1].v * L[i - 1].m.dur * (1 - k) + L[i].v * L[i].m.dur * k; } const e = L[L.length - 1]; return e.v * e.m.dur * Math.min(1.35, v / e.v) ** 0.6; }
  #gait(S, t, v, phase, out) {
    const L = S.moves, tm = (m) => (phase + m.phase) * m.dur;
    if (v < 0.05 || !L.length) return S.idle.sample(t + (this.seed % 700) / 100, out);
    if (v <= L[0].v) { L[0].m.sample(tm(L[0].m), out); const k = smooth(0, L[0].v * 0.55, v); if (k < 1) { S.idle.sample(t + (this.seed % 700) / 100, this.tmp2); copyPose(this.tmp3 ??= newPose(), out); copyPose(out, this.tmp2); blendPose(out, this.tmp3, k); } return out; }
    for (let i = 1; i < L.length; i++) if (v <= L[i].v) { L[i - 1].m.sample(tm(L[i - 1].m), out); L[i].m.sample(tm(L[i].m), this.tmp2); return blendPose(out, this.tmp2, smooth(0.15, 0.85, (v - L[i - 1].v) / (L[i].v - L[i - 1].v))); }
    return L[L.length - 1].m.sample(tm(L[L.length - 1].m), out);
  }

  /** targets(act,t,out) resolves a director target to a world point */
  evaluate(t, ctx) {
    const { track: T, char: c, pose } = this, o = this.object;
    o.position.set(at(T.x, t), at(T.y, t), at(T.z, t)); const yaw = atAngle(T.yaw, t); o.quaternion.setFromAxisAngle(Y, yaw);
    const v = at(T.speed, t), phase = at(this.phase, t), { cur, prev } = this.stance(t);
    this.#gait(this.#set(this.key(cur)), t, v, phase, pose);
    const tr = cur.stance === 'prone' || prev.stance === 'prone' ? 0.95 : 0.45, k = smooth(0, tr, t - cur.t);
    if (k < 1 && prev !== cur) { this.#gait(this.#set(this.key(prev)), t, v, phase, this.tmp); blendPose(this.tmp, pose, k); copyPose(pose, this.tmp); }
    let aimW = (cur.ready === 'aim' ? k : 0) + (prev.ready === 'aim' && prev !== cur ? 1 - k : 0), slung = !(cur.ready !== 'relaxed'), feet = cur.stance === 'prone' ? 0 : 1, busy = 0, full = 0;

    // firing brings the weapon up on its own
    let act = null; for (const a of this.def.acts) if ((a.type === 'fire' || a.type === 'look') && t >= a.t - 0.6 && t <= a.t + (a.dur || 1) + 0.45) { act = a; if (a.type === 'fire') break; }
    if (act?.type === 'fire' && this.armed) {
      const w = smooth(act.t - 0.6, act.t - 0.1, t) * (1 - smooth(act.t + (act.dur || 1) + 0.1, act.t + (act.dur || 1) + 0.45, t));
      if (cur.ready !== 'aim' && cur.stance !== 'prone') { const S = this.#set(cur.stance + '/aim'); this.#gait(S, t, v, phase, this.tmp); blendPose(pose, this.tmp, w * (1 - aimW), v > 0.3 ? UPPER_MASK : null); }
      aimW = Math.max(aimW, w); if (w > 0.15) slung = false;
    }
    for (const a of this.clips) {
      const m = a.type === 'pose' ? null : this.motions.get(a.type === 'throw' ? 'throw' : a.clip), sp = a.speed || 1, len = a.dur || (m ? m.dur / sp : 1);
      if (t < a.t || t > a.t + len) continue;
      const f = Math.min(a.fade ?? 0.25, len / 2), w = smooth(0, f, t - a.t) * (a.hold ? 1 : 1 - smooth(len - f, len, t - a.t));
      if (a.type === 'pose') { for (const b in a.bones) { q1.fromArray(a.bones[b]); addRotation(pose, b, q2.identity().slerp(q1, w)); } if (a.hips) for (let i = 0; i < 3; i++) pose.hips[i] += a.hips[i] * w; continue; }
      if (!m) continue;
      const loop = a.dur && a.dur > m.dur / sp + 0.05; m.sample((t - a.t) * sp + (a.from || 0), this.tmp, loop); const up = a.part === 'upper' || (a.part !== 'full' && v > 0.4);
      blendPose(pose, this.tmp, w, up ? UPPER_MASK : null); busy = Math.max(busy, w); if (!up) { full = Math.max(full, w); if (/death|downed|prone|heal/.test(m.id)) feet = Math.min(feet, 1 - w); }
    }
    // breathing keeps a still soldier alive
    const br = Math.sin(t * 1.7 + this.seed) * 0.008; addRotation(pose, 'chest', q1.setFromAxisAngle(X, br));

    // turn the torso (and head) towards the target
    const has = act && ctx.target(act, t, v3); let ty = 0, tp = 0; aimW *= 1 - busy;
    if (has) {
      v1.set(0, this.char.height * (cur.stance === 'prone' ? 0.15 : cur.stance === 'crouch' ? 0.55 : 0.82), 0).add(o.position); v2.copy(v3).sub(v1); const L = Math.hypot(v2.x, v2.z);
      ty = Math.atan2(v2.x, v2.z) - yaw; ty = Math.atan2(Math.sin(ty), Math.cos(ty)); tp = -Math.atan2(v2.y, L);
    }
    const w = act ? smooth(act.t - 0.6, act.t - 0.05, t) * (1 - smooth(act.t + (act.dur || 1), act.t + (act.dur || 1) + 0.45, t)) : 0;
    if (has && act.type === 'fire') { const a = clamp(ty, -1.35, 1.35) * w, p = clamp(tp, -0.9, 0.7) * w; if (Math.abs(ty) > 1 && v < 0.2 && w > 0) { const e = (ty - clamp(ty, -1, 1)) * w; o.quaternion.setFromAxisAngle(Y, yaw + e); this.#twist(pose, a - e, p); } else this.#twist(pose, a, p); }
    else if (has) { const a = clamp(ty, -1.2, 1.2) * w; q1.setFromEuler(new THREE.Euler(clamp(tp, -0.6, 0.6) * w * 0.8, a * 0.65, 0, 'YXZ')); addRotation(pose, 'head', q1); addRotation(pose, 'neck', q2.setFromAxisAngle(Y, a * 0.3)); }
    // recoil from the shots already fired
    let rec = 0; for (const s of this.shots) { const d = t - s.t; if (d >= 0 && d < 0.35) rec += s.k * Math.exp(-d * 17) * Math.min(1, d * 90); }
    if (rec) addRotation(pose, 'upperChest', q1.setFromAxisAngle(X, -rec * 0.05));
    if (this.armed && !slung) blendPose(pose, this.fingers, 1 - busy * 0.6, HAND_MASK);
    c.applyPose(pose);
    if (feet > 0) { let l = o.position.y - ctx.ground(o.position.x, o.position.z); if (Math.abs(l) < 0.05) l = 0; c.plantFeet((x, z) => ctx.ground(x, z) + l, feet); }
    if (this.armed) this.#hold(slung, aimW, has && act.type === 'fire' ? v3 : null, w, rec, busy);
    this.#face(t, ctx);
  }
  #twist(pose, yaw, pitch) { for (const b of ['spine', 'chest', 'upperChest']) addRotation(pose, b, q1.setFromEuler(new THREE.Euler(pitch / 3, yaw / 3, 0, 'YXZ'))); }

  #hold(slung, aim, target, tw, rec, busy) {
    const c = this.char, w = this.weapon, k = this.k;
    if (slung) { c.bonePos(c.rig.map.upperChest ? 'upperChest' : 'chest', v1); c.boneDelta(c.rig.map.upperChest ? 'upperChest' : 'chest', q1); q2.setFromRotationMatrix(m1.makeBasis(v2.set(0.55, -0.83, 0).normalize(), new V(0.83, 0.55, 0).normalize(), new V(0, 0, -1))); q3.copy(q1).multiply(q2); v1.add(v2.set(0.02 * k, 0.06 * k, -0.2 * k).applyQuaternion(q1)); w.matrix.compose(v1, q3, v2.setScalar(1)); w.matrixWorldNeedsUpdate = true; return; }
    const place = () => { c.boneDelta('rHand', q1); q3.copy(q1).multiply(this.grip); c.bonePos('rHand', v1); v1.add(v2.set(-0.075 * k, -0.025 * k, 0.012 * k).applyQuaternion(q1)); };
    place();
    if (this.wi.shoulder && aim > 0.3) v1.y += 0.02;
    if (aim > 0.02) { // final precise alignment by swinging the shooting arm
      const dir = target && tw > 0 ? v2.copy(target).sub(v1).normalize() : v2.set(0, 0, 1).applyQuaternion(this.object.quaternion);
      const cur = new V(1, 0, 0).applyQuaternion(q3), d = new Q().setFromUnitVectors(cur, dir), ang = 2 * Math.acos(clamp(d.w, -1, 1)); const lim = Math.min(1, (target || aim < 0.99 ? 0.9 : 1.6) / Math.max(ang, 1e-3)) * aim * (target ? Math.max(tw, 0.5) : 1);
      q2.identity().slerp(d, lim); c.rotateWorld(c.rig.map.rHand, q2); c.rig.map.rHand.updateMatrixWorld(true); place();
      const up = new V(0, 1, 0).applyQuaternion(q3), f = new V(1, 0, 0).applyQuaternion(q3), want = new V(0, 1, 0).addScaledVector(f, -f.y).normalize(); if (want.lengthSq() > 0.1) { const r = new Q().setFromUnitVectors(up, want); q3.premultiply(q2.identity().slerp(r, aim)); }
    }
    if (rec) v1.addScaledVector(v2.set(1, 0, 0).applyQuaternion(q3), -0.018 * rec);
    w.matrix.compose(v1, q3, v2.setScalar(1)); w.matrixWorldNeedsUpdate = true; w.updateMatrixWorld(true);
    if (busy < 0.5) { const p = this.fore.clone().applyMatrix4(w.matrix); c.boneDelta('lHand', q1); p.sub(v2.set(0.075 * k, -0.02 * k, 0).applyQuaternion(q1)); c.bonePos('lHand', v1); if (p.distanceTo(v1) < 0.55) c.ik('lUpperArm', 'lLowerArm', 'lHand', p, new V(0.5, -1, 0).applyQuaternion(this.object.quaternion), 1 - busy); }
  }
  muzzle(p, d) {
    if (this.weapon) { p.copy(this.tip).applyMatrix4(this.weapon.matrix); d.copy(this.bore || v1.set(1, 0, 0)).transformDirection(this.weapon.matrix).normalize(); }
    else { this.char.bonePos('rHand', p); d.set(0, 0, 1).applyQuaternion(this.object.quaternion); }
    return p;
  }

  #face(t, ctx) {
    if (!this.char.hasFace) return; let ex = this.def.face || 'neutral', amt = 0.8, talk = 0;
    for (const a of this.def.acts) if (a.type === 'face' && t >= a.t && t < a.t + (a.dur || 2)) { ex = a.face; amt = smooth(0, 0.25, t - a.t) * (1 - smooth((a.dur || 2) - 0.25, a.dur || 2, t - a.t)); }
    for (const a of this.def.acts) if (a.type === 'talk' && t >= a.t && t < a.t + (a.dur || 2)) talk = ctx.voice?.(a, t - a.t) ?? Math.abs(Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1));
    const b = (t * 0.31 + (this.seed % 97) / 97) % 1, blink = b < 0.045 ? Math.sin(b / 0.045 * Math.PI) : 0;
    this.char.setFace({ expression: ex, amount: amt, talk, blink, viseme: t * 8.3 });
  }
  corpseFace() { this.char.setFace({ expression: 'neutral', blink: 1 }); }
  dispose() { this.object.removeFromParent(); this.weapon?.removeFromParent(); }
}
