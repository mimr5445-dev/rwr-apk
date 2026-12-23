import * as THREE from 'three';
import { BONES, BI, NB, PI, mapBones } from './bones.js';

const Q = THREE.Quaternion, V = THREE.Vector3;
const _q = new Q(), _q2 = new Q(), _v = new V(), _m = new THREE.Matrix4(), _s = new V();

function worldRot(o, out = new Q()) { o.matrixWorld.decompose(_v, out, _s); return out; }

/**
 * Binds a node hierarchy to the canonical skeleton.
 * `align` turns model space into character space: +Y up, +Z forward, +X = character's left.
 * `T[b]` is the model bone's rotation when the character stands in the canonical T-pose; a canonical motion is a set of
 * rotations relative to that pose, so  boneRotation = delta * T[b].
 */
export class Rig {
  constructor(root, override) {
    this.root = root;
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert();
    const { map, missing, nodes } = mapBones(root, override);
    this.map = map; this.missing = missing; this.nodes = nodes;
    this.ok = missing.length === 0;
    if (!this.ok) return;
    const P = (b) => map[b] && map[b].getWorldPosition(new V()).applyMatrix4(inv);

    // character axes from anatomy, so models exported Z-up or facing backwards still come in correctly
    const up = P('head').sub(P('hips')).normalize();
    const left = P('lUpperLeg').sub(P('rUpperLeg'));
    if (map.lUpperArm && map.rUpperArm) left.normalize().add(P('lUpperArm').sub(P('rUpperArm')).normalize());
    const ax = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
    const snap = (v) => { let b = null, s = 0; for (const a of ax) { const d = v.dot(a); if (Math.abs(d) > Math.abs(s)) { s = d; b = a; } } return b.clone().multiplyScalar(Math.sign(s)); };
    const U = snap(up);
    left.addScaledVector(U, -left.dot(U)).normalize();
    const L = snap(left), Fw = new V().crossVectors(L, U);
    this.align = new Q().setFromRotationMatrix(_m.makeBasis(L, U, Fw)).invert();

    // bind pose in character space
    const rot = {}, pos = {};
    for (const b of BONES) if (map[b]) {
      pos[b] = P(b).applyQuaternion(this.align);
      rot[b] = this.align.clone().multiply(worldRot(root).invert()).multiply(worldRot(map[b], new Q()));
    }
    this.toe = {};
    const feet = ['lFoot', 'rFoot'].map((f) => pos[f].y);
    this.bindPos = pos;
    const box = new THREE.Box3();
    root.traverse((o) => { if (o.isMesh) { const g = new THREE.Box3().setFromObject(o); box.union(g); } });
    let ground = Math.min(...feet) - 0.09 * (pos.head.y - Math.min(...feet)) / 1.45;
    this.unit = 1;
    if (!box.isEmpty()) {
      box.applyMatrix4(inv).applyMatrix4(_m.makeRotationFromQuaternion(this.align));
      if (box.min.y < Math.min(...feet) && box.min.y > Math.min(...feet) - 0.3 * (pos.head.y - Math.min(...feet))) ground = box.min.y;
    }
    // models authored in centimetres or arbitrary units are normalised to a plausible human height
    const h = pos.head.y - ground;
    if (h < 1.1 || h > 2.4) this.unit = 1.6 / h;
    this.ground = ground;

    this.#tpose(rot, pos);
    this.T = BONES.map((b) => rot[b] || null);
    // torso bones the model does not have still get a joint position, so physics always has a full body
    const col = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'], dflt = { spine: 0.17, chest: 0.36, upperChest: 0.55, neck: 0.83 };
    this.virtual = {};
    for (const b of col) if (!pos[b]) {
      const i = col.indexOf(b); let a = i, c = i; while (!map[col[a]]) a--; while (!map[col[c]]) c++;
      const A = pos[col[a]], C = pos[col[c]], f = (n) => dflt[n] ?? (n === 'hips' ? 0 : 1);
      pos[b] = A.clone().lerp(C, (f(b) - f(col[a])) / (f(col[c]) - f(col[a])));
      this.virtual[b] = { from: col[a], off: pos[b].clone().sub(A) };
    }
    this.pos = pos;
    // The pelvis is tracked at the midpoint of the hip joints: rigs disagree about where the "hips" bone itself sits.
    const mid = pos.lUpperLeg.clone().add(pos.rUpperLeg).multiplyScalar(0.5);
    this.hipHeight = mid.y - ground;
    this.hipsToMid = mid.sub(pos.hips);

    // constant rotation of unmapped nodes sitting between a mapped bone and its nearest mapped ancestor
    const idx = new Map(Object.entries(map).map(([b, o]) => [o, BI[b]]));
    this.links = [];
    const visit = (o, anc, K) => {
      const i = idx.get(o);
      if (i !== undefined) { this.links.push({ i, o, anc, K: K.clone(), rest: o.quaternion.clone(), pos: o.position.clone() }); anc = i; K = new Q(); }
      else K = K.clone().multiply(o.quaternion);
      for (const c of o.children) visit(c, anc, K);
    };
    const K0 = this.align.clone();
    for (const c of root.children) visit(c, -1, K0);
    if (idx.has(root)) this.ok = false;
    this.W = BONES.map(() => new Q());
    this.D = BONES.map(() => new Q());
    this.hipsParentInv = new THREE.Matrix4().copy(map.hips.parent.matrixWorld).invert().multiply(root.matrixWorld)
      .multiply(_m.makeRotationFromQuaternion(_q.copy(this.align).invert()));
    this.lengths();
  }

  // Rotate limbs of the bind pose into a true T-pose (arms level, legs straight down, palms down).
  #tpose(rot, pos) {
    const kids = {};
    BONES.forEach((b, i) => { if (PI[i] >= 0) (kids[BONES[PI[i]]] ??= []).push(b); });
    const turn = (b, q) => {
      const o = pos[b];
      if (!o) return;
      const rec = (c) => { if (pos[c]) { rot[c].premultiply(q); if (c !== b) pos[c].sub(o).applyQuaternion(q).add(o); } (kids[c] || []).forEach(rec); };
      rec(b);
    };
    const aim = (b, c, dir) => { if (pos[b] && pos[c]) turn(b, new Q().setFromUnitVectors(_v.copy(pos[c]).sub(pos[b]).normalize(), dir)); };
    for (const s of ['l', 'r']) {
      const X = new V(s === 'l' ? 1 : -1, 0, 0), D = new V(0, -1, 0);
      aim(s + 'UpperArm', s + 'LowerArm', X); aim(s + 'LowerArm', s + 'Hand', X);
      const mid = pos[s + 'Middle1'] ? s + 'Middle1' : pos[s + 'Index1'] ? s + 'Index1' : null;
      if (mid) aim(s + 'Hand', mid, X);
      const a = pos[s + 'Index1'], b = pos[s + 'Pinky1'] || pos[s + 'Ring1'];
      if (a && b) { // index knuckle must sit in front of the little finger
        const k = a.clone().sub(b); k.x = 0;
        if (k.lengthSq() > 1e-8) turn(s + 'Hand', new Q().setFromUnitVectors(k.normalize(), new V(0, 0, 1)));
      }
      for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) { aim(s + f + 1, s + f + 2, X); aim(s + f + 2, s + f + 3, X); }
      aim(s + 'UpperLeg', s + 'LowerLeg', D); aim(s + 'LowerLeg', s + 'Foot', D);
    }
  }

  lengths() {
    const p = this.pos, d = (a, b) => p[a].distanceTo(p[b]);
    this.len = {};
    for (const s of ['l', 'r']) {
      this.len[s + 'UpperLeg'] = d(s + 'UpperLeg', s + 'LowerLeg'); this.len[s + 'LowerLeg'] = d(s + 'LowerLeg', s + 'Foot');
      this.len[s + 'UpperArm'] = d(s + 'UpperArm', s + 'LowerArm'); this.len[s + 'LowerArm'] = d(s + 'LowerArm', s + 'Hand');
    }
    this.ankle = Math.min(p.lFoot.y, p.rFoot.y) - this.ground;
  }

  /** pose.q = local canonical rotations, pose.hips = pelvis position in units of hip-joint height */
  apply(pose) {
    const { D, W, T } = this;
    for (let i = 0; i < NB; i++) {
      const q = D[i].fromArray(pose.q, i * 4);
      if (PI[i] >= 0) q.premultiply(D[PI[i]]);
    }
    for (const l of this.links) {
      W[l.i].copy(D[l.i]).multiply(T[l.i]);
      if (l.anc < 0) _q.copy(l.K); else _q.copy(W[l.anc]).multiply(l.K);
      l.o.quaternion.copy(_q.invert()).multiply(W[l.i]);
    }
    const h = this.hipHeight;
    _v.copy(this.hipsToMid).applyQuaternion(D[0]).negate();
    _v.x += pose.hips[0] * h; _v.y += pose.hips[1] * h + this.ground; _v.z += pose.hips[2] * h;
    this.map.hips.position.copy(_v.applyMatrix4(this.hipsParentInv));
  }

  /** Read the current node transforms back as a canonical pose (used to import clips and to blend out of physics). */
  read(pose, charMatrixInv) {
    const inv = charMatrixInv || _m.copy(this.root.matrixWorld).invert();
    const rq = worldRot(this.root, new Q()).invert();
    for (const l of this.links) {
      worldRot(l.o, _q2).premultiply(rq).premultiply(this.align);
      this.D[l.i].copy(_q2).multiply(_q.copy(this.T[l.i]).invert());
    }
    for (let i = 0; i < NB; i++) if (!this.T[i]) this.D[i].copy(PI[i] >= 0 ? this.D[PI[i]] : _q.identity());
    for (let i = 0; i < NB; i++) { _q.copy(this.D[i]); if (PI[i] >= 0) _q.premultiply(_q2.copy(this.D[PI[i]]).invert()); _q.toArray(pose.q, i * 4); }
    this.map.hips.getWorldPosition(_v).applyMatrix4(inv).applyQuaternion(this.align).add(_s.copy(this.hipsToMid).applyQuaternion(this.D[0]));
    pose.hips[0] = _v.x / this.hipHeight; pose.hips[1] = (_v.y - this.ground) / this.hipHeight; pose.hips[2] = _v.z / this.hipHeight;
    return pose;
  }
}

export function newPose() {
  const q = new Float32Array(NB * 4);
  for (let i = 0; i < NB; i++) q[i * 4 + 3] = 1;
  return { q, hips: new Float32Array([0, 1, 0]) };
}
export function copyPose(a, b) { a.q.set(b.q); a.hips.set(b.hips); return a; }

/** a = lerp(a, b, w), optionally weighted per bone */
export function blendPose(a, b, w, mask) {
  if (w <= 0) return a;
  const A = a.q, B = b.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w;
    if (k <= 0) continue;
    const o = i * 4;
    let x = A[o], y = A[o + 1], z = A[o + 2], s = A[o + 3];
    const bx = B[o], by = B[o + 1], bz = B[o + 2], bw = B[o + 3];
    const sg = x * bx + y * by + z * bz + s * bw < 0 ? -k : k, u = 1 - k;
    x = x * u + bx * sg; y = y * u + by * sg; z = z * u + bz * sg; s = s * u + bw * sg;
    const n = 1 / Math.hypot(x, y, z, s);
    A[o] = x * n; A[o + 1] = y * n; A[o + 2] = z * n; A[o + 3] = s * n;
  }
  const h = mask ? w * mask[0] : w;
  for (let i = 0; i < 3; i++) a.hips[i] += (b.hips[i] - a.hips[i]) * h;
  return a;
}
const UP = new Set(['spine', 'chest', 'upperChest', 'neck', 'head']);
export const UPPER_MASK = Float32Array.from(BONES, (b) => (b === 'spine' ? 0.4 : b === 'chest' ? 0.8 : UP.has(b) || /Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Pinky/.test(b) ? 1 : 0));
export const HAND_MASK = Float32Array.from(BONES, (b) => (/Thumb|Index|Middle|Ring|Pinky/.test(b) ? 1 : 0));

/** Multiply a rotation (in the bone's parent canonical space) onto a pose bone. */
export function addRotation(pose, bone, q) {
  const o = BI[bone] * 4;
  _q.fromArray(pose.q, o).premultiply(q).toArray(pose.q, o);
}
