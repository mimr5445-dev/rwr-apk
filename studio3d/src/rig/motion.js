import * as THREE from 'three';
import { NB, BI } from './bones.js';
import { Rig, newPose } from './rig.js';

const FPS = 30;

/** A clip in canonical space. Drives any character. */
export class Motion {
  constructor(o) { Object.assign(this, o); }

  sample(t, pose, loop = true) {
    const { n, q, h } = this;
    const last = n - 1;
    let f = this.dur > 0 ? (loop ? ((t % this.dur) + this.dur) % this.dur : Math.min(Math.max(t, 0), this.dur)) / this.dur * last : 0;
    const a = Math.min(last, Math.floor(f)), b = Math.min(last, a + 1), k = f - a, u = 1 - k, P = pose.q;
    const A = a * NB * 4, B = b * NB * 4;
    for (let i = 0; i < NB * 4; i += 4) {
      const ax = q[A + i], ay = q[A + i + 1], az = q[A + i + 2], aw = q[A + i + 3];
      const bx = q[B + i], by = q[B + i + 1], bz = q[B + i + 2], bw = q[B + i + 3];
      const s = ax * bx + ay * by + az * bz + aw * bw < 0 ? -k : k;
      const x = ax * u + bx * s, y = ay * u + by * s, z = az * u + bz * s, w = aw * u + bw * s, m = 1 / Math.hypot(x, y, z, w);
      P[i] = x * m; P[i + 1] = y * m; P[i + 2] = z * m; P[i + 3] = w * m;
    }
    for (let c = 0; c < 3; c++) pose.hips[c] = h[a * 3 + c] * u + h[b * 3 + c] * k;
    return pose;
  }

  toJSON() { return { id: this.id, name: this.name, dur: this.dur, n: this.n, speed: this.speed, dir: this.dir, phase: this.phase, loop: this.loop, q: this.q, h: this.h, drift: this.drift }; }
}

/** Samples a source AnimationClip through a Rig and stores it canonically. */
export function extractMotion(rig, clip, { id, name, fps = FPS } = {}) {
  const mixer = new THREE.AnimationMixer(rig.root), act = mixer.clipAction(clip);
  act.play();
  const dur = Math.max(clip.duration, 1 / fps), n = Math.max(2, Math.round(dur * fps) + 1);
  const q = new Float32Array(n * NB * 4), h = new Float32Array(n * 3), pose = newPose();
  const feet = ['l', 'r'].map((b) => rig.map[b + 'Toe'] || rig.map[b + 'Foot']), F = new Float32Array(n * 6), v = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    mixer.setTime(Math.min(dur * i / (n - 1), dur - 1e-4));
    rig.root.updateMatrixWorld(true);
    inv.copy(rig.root.matrixWorld).invert();
    rig.read(pose, inv);
    q.set(pose.q, i * NB * 4); h.set(pose.hips, i * 3);
    feet.forEach((f, k) => { f.getWorldPosition(v).applyMatrix4(inv).applyQuaternion(rig.align); F[i * 6 + k * 3] = v.x / rig.hipHeight; F[i * 6 + k * 3 + 1] = (v.y - rig.ground) / rig.hipHeight; F[i * 6 + k * 3 + 2] = v.z / rig.hipHeight; });
  }
  act.stop(); mixer.uncacheRoot(rig.root);
  for (const l of rig.links) { l.o.quaternion.copy(l.rest); l.o.position.copy(l.pos); }

  // Root motion is moved onto the director's path: remove the steady drift, remember its speed.
  const T = dur, dx = (h[(n - 1) * 3] - h[0]) / T, dz = (h[(n - 1) * 3 + 2] - h[2]) / T, trav = Math.hypot(dx, dz);
  const moving = trav > 0.35;
  let mx = 0, mz = 0;
  for (let i = 0; i < n; i++) { const t = T * i / (n - 1); if (moving) { h[i * 3] -= dx * t; h[i * 3 + 2] -= dz * t; } mx += h[i * 3] / n; mz += h[i * 3 + 2] / n; }
  const cx = mx, cz = mz;
  for (let i = 0; i < n; i++) { h[i * 3] -= cx; h[i * 3 + 2] -= cz; }

  // Ground speed of an in-place cycle = how fast the planted foot slides backwards.
  let speed = trav, sx = dx, sz = dz;
  if (!moving && !/idle|death|hit|jump|slide|throw|melee|reload|revive|pickup|interact|heal|shoot|downed/i.test(id || clip.name)) {
    const vs = [];
    for (let i = 1; i < n; i++) {
      const o = i * 6, k = F[o + 1] + F[o - 5] < F[o + 4] + F[o - 2] ? 0 : 3; // lower foot carries the weight
      vs.push([(F[o - 6 + k] - F[o + k]) * (n - 1) / T, (F[o - 4 + k] - F[o + 2 + k]) * (n - 1) / T]);
    }
    let ax = vs.reduce((s, v) => s + v[0], 0), az = vs.reduce((s, v) => s + v[1], 0);
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    const along = vs.map((v) => v[0] * ax + v[1] * az).sort((p, r) => p - r).slice(Math.floor(vs.length * 0.45), Math.ceil(vs.length * 0.95));
    speed = along.reduce((s, v) => s + v, 0) / Math.max(1, along.length);
    if (speed < 0.25 || l / vs.length < 0.12) speed = 0;
    sx = ax * speed; sz = az * speed;
  }
  // phase origin: left foot furthest along the travel direction
  let phase = 0, best = -9;
  const ux = speed ? sx / speed : 0, uz = speed ? sz / speed : 1;
  for (let i = 0; i < n; i++) { const d = (F[i * 6] - F[i * 6 + 3]) * ux + (F[i * 6 + 2] - F[i * 6 + 5]) * uz; if (d > best) { best = d; phase = i / (n - 1); } }
  // does the last frame meet the first?
  let gap = 0;
  for (const b of ['lUpperLeg', 'rUpperLeg', 'lUpperArm', 'rUpperArm', 'chest']) { const o = BI[b] * 4, e = (n - 1) * NB * 4 + o; gap = Math.max(gap, 1 - Math.abs(q[o] * q[e] + q[o + 1] * q[e + 1] + q[o + 2] * q[e + 2] + q[o + 3] * q[e + 3])); }
  // close cycles whose last frame misses the first by easing the tail onto the start
  if (gap >= 0.0005 && (/idle|loop|walk|run|jog|sprint|strafe|crawl|crouch/i.test(id || clip.name)) && !/start|exit|land/i.test(id || clip.name)) {
    const m = Math.max(2, Math.round(n * 0.25));
    for (let i = n - m; i < n; i++) {
      const k = (i - n + m + 1) / m, w = k * k * (3 - 2 * k), A = i * NB * 4;
      for (let j = 0; j < NB * 4; j += 4) {
        const s = q[j] * q[A + j] + q[j + 1] * q[A + j + 1] + q[j + 2] * q[A + j + 2] + q[j + 3] * q[A + j + 3] < 0 ? -w : w;
        let l = 0; for (let c = 0; c < 4; c++) { q[A + j + c] = q[A + j + c] * (1 - w) + q[j + c] * s; l += q[A + j + c] ** 2; }
        l = Math.sqrt(l); for (let c = 0; c < 4; c++) q[A + j + c] /= l;
      }
      for (let c = 0; c < 3; c++) h[i * 3 + c] += (h[c] - h[i * 3 + c]) * w;
    }
    gap = 0;
  }
  return new Motion({ id: id || clip.name, name: name || clip.name, dur, n, q, h, speed, dir: Math.atan2(ux, uz), phase, loop: gap < 0.02, drift: moving ? [dx, dz] : null });
}

/** Lazily converts clips from loaded files. */
export class MotionLibrary {
  constructor() { this.sources = []; this.clips = new Map(); this.meta = new Map(); }
  addSource(root, clips, { prefix = '', label = (n) => n, group = '', override } = {}) {
    const rig = new Rig(root, override);
    if (!rig.ok) return { added: [], missing: rig.missing };
    const src = { rig }, added = [];
    this.sources.push(src);
    for (const c of clips) {
      const id = prefix + c.name;
      this.meta.set(id, { id, name: label(c.name), group, dur: c.duration, src, clip: c });
      added.push(id);
    }
    return { added, missing: [] };
  }
  addMotion(m, group = '') { this.clips.set(m.id, m); this.meta.set(m.id, { id: m.id, name: m.name, group, dur: m.dur }); }
  has(id) { return this.meta.has(id); }
  get(id) {
    let m = this.clips.get(id);
    if (m) return m;
    const s = this.meta.get(id);
    if (!s || !s.src) return null;
    m = extractMotion(s.src.rig, s.clip, { id, name: s.name });
    this.clips.set(id, m);
    return m;
  }
  list() { return [...this.meta.values()].map(({ id, name, group, dur }) => ({ id, name, group, dur })); }
}
