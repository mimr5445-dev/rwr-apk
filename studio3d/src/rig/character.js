import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { BI, BONES } from './bones.js';
import { Rig, newPose } from './rig.js';

const V = THREE.Vector3, Q = THREE.Quaternion;
const a = new V(), b = new V(), c = new V(), d = new V(), e = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), sc = new V();

// Puts skinned models back into their bind pose (files often arrive frozen in the first animation frame).
export function toBindPose(root) {
  const rot = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const m = new THREE.Matrix4();
    o.skeleton.bones.forEach((bo, i) => { if (!rot.has(bo)) { m.copy(o.skeleton.boneInverses[i]).invert().decompose(a, q1, sc); rot.set(bo, q1.clone()); } });
  });
  if (!rot.size) return;
  const top = [...rot.keys()].find((k) => !rot.has(k.parent)); // geometry space may be rotated against the scene
  top.matrixWorld.decompose(a, q1, sc);
  const G = q1.clone().multiply(rot.get(top).clone().invert());
  root.traverse((o) => {
    if (!rot.has(o) || o === top) return;
    o.parent.updateWorldMatrix(false, false); o.parent.matrixWorld.decompose(a, q1, sc);
    o.quaternion.copy(q1.invert().multiply(q2.copy(G).multiply(rot.get(o))));
    o.updateWorldMatrix(false, false);
  });
  root.updateMatrixWorld(true);
}

const EXPR = {
  neutral: {}, angry: { BrowDownLeft: 1, BrowDownRight: 1, NoseSneerLeft: 0.5, NoseSneerRight: 0.5, EyeSquintLeft: 0.5, EyeSquintRight: 0.5, MouthFrownLeft: 0.4, MouthFrownRight: 0.4 },
  fear: { BrowInnerUp: 1, EyeWideLeft: 1, EyeWideRight: 1, JawOpen: 0.25 }, smile: { MouthSmileLeft: 0.8, MouthSmileRight: 0.8, EyeSquintLeft: 0.3, EyeSquintRight: 0.3 },
  pain: { BrowDownLeft: 0.8, BrowDownRight: 0.8, EyeSquintLeft: 1, EyeSquintRight: 1, NoseSneerLeft: 0.7, NoseSneerRight: 0.7, JawOpen: 0.35 },
  sad: { BrowInnerUp: 0.9, MouthFrownLeft: 0.7, MouthFrownRight: 0.7 },
};
export const EXPRESSIONS = { neutral: 'محايد', angry: 'غضب', fear: 'خوف', smile: 'ابتسام', pain: 'ألم', sad: 'حزن' };

export class Character {
  /** template: loaded model root (left untouched) */
  constructor(template, { override } = {}) {
    this.object = new THREE.Group();
    this.scaler = new THREE.Group(); this.alignG = new THREE.Group();
    const root = this.model = cloneSkinned(template);
    toBindPose(root);
    this.rig = new Rig(root, override);
    if (!this.rig.ok) return;
    this.alignG.quaternion.copy(this.rig.align); this.alignG.position.y = -this.rig.ground;
    this.scaler.scale.setScalar(this.rig.unit);
    this.alignG.add(root); this.scaler.add(this.alignG); this.object.add(this.scaler);
    this.pose = newPose();
    this.faces = [];
    root.traverse((o) => {
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.morphTargetDictionary) this.faces.push(o); }
    });
    this.height = (this.rig.bindPos.head.y - this.rig.ground) * this.rig.unit * 1.1;
    this.hip = this.rig.hipHeight * this.rig.unit;
  }
  get ok() { return this.rig.ok; }
  get hasFace() { return this.faces.length > 0; }

  applyPose(pose) { this.rig.apply(pose); this.object.updateMatrixWorld(true); }

  bonePos(name, out) {
    const vb = this.rig.virtual[name];
    if (vb) { this.bonePos(vb.from, out); return out.add(a.copy(vb.off).multiplyScalar(this.rig.unit).applyQuaternion(this.rig.D[BI[vb.from]]).applyQuaternion(this.object.quaternion)); }
    const o = this.rig.map[name]; return o ? out.setFromMatrixPosition(o.matrixWorld) : out.setFromMatrixPosition(this.object.matrixWorld);
  }
  boneRot(name, out) { this.rig.map[name].matrixWorld.decompose(a, out, sc); return out; }
  /** canonical delta of a bone in world space: rotation of the bone relative to the T-pose of a character facing +Z */
  boneDelta(name, out) { if (!this.rig.map[name]) return out.copy(this.object.quaternion).multiply(this.rig.D[BI[name]]); return this.boneRot(name, out).multiply(q3.copy(this.rig.T[BI[name]]).invert()); }

  // two-bone IK in world space. pole = direction the middle joint should bend towards
  ik(up, mid, end, target, pole, weight = 1) {
    const m = this.rig.map, U = m[up], M = m[mid], E = m[end];
    this.bonePos(up, a); this.bonePos(mid, b); this.bonePos(end, c);
    const t = d.copy(target); if (weight < 1) t.lerpVectors(c, target, weight);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const dir = e.copy(t).sub(a); const L = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995); dir.normalize();
    // bend plane: keep the animated knee/elbow direction, fall back to the pole when the limb is straight
    const bend = new V().copy(b).sub(a); bend.addScaledVector(dir, -bend.dot(dir));
    if (bend.length() < l1 * 0.12) bend.addScaledVector(pole, l1 * 0.12);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize();
    const cos = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    const nb = new V().copy(a).addScaledVector(dir, l1 * cos).addScaledVector(bend, l1 * sin), nc = new V().copy(a).addScaledVector(dir, L);
    this.#swing(U, a, b, nb);
    U.updateMatrixWorld(true);
    this.bonePos(mid, b); this.bonePos(end, c);
    this.#swing(M, b, c, nc);
    M.updateMatrixWorld(true);
    return E;
  }
  #swing(o, origin, from, to) {
    q1.setFromUnitVectors(from.clone().sub(origin).normalize(), to.clone().sub(origin).normalize());
    this.rotateWorld(o, q1);
  }
  rotateWorld(o, q) {
    o.matrixWorld.decompose(sc.clone(), q2, sc);
    o.parent.matrixWorld.decompose(new V(), q3, sc);
    o.quaternion.copy(q3.invert().multiply(q).multiply(q2));
  }

  /** Plants feet on uneven ground: lowers the pelvis, moves each ankle by the ground offset and tilts the foot. */
  plantFeet(ground, weight = 1) {
    if (weight <= 0) return;
    const y0 = this.object.position.y, off = {}, m = this.rig.map;
    let low = 0;
    for (const s of ['l', 'r']) { this.bonePos(s + 'Foot', a); const g = ground(a.x, a.z); off[s] = THREE.MathUtils.clamp(g - y0, -0.55, 0.55); low = Math.min(low, off[s]); }
    if (Math.abs(off.l) < 0.004 && Math.abs(off.r) < 0.004) return;
    const hp = m.hips; a.set(0, low * weight, 0);
    hp.parent.matrixWorld.decompose(b, q1, sc); a.applyQuaternion(q1.invert()).divideScalar(sc.x); hp.position.add(a); hp.updateMatrixWorld(true);
    const fwd = new V(0, 0, 1).applyQuaternion(this.object.quaternion), tgt = new V(), n = new V();
    for (const s of ['l', 'r']) {
      this.bonePos(s + 'Foot', tgt); tgt.y += (off[s] - low) * weight;
      const h = tgt.y - y0 - off[s], F = m[s + 'Foot'];
      F.matrixWorld.decompose(a, q1, sc); const keep = q1.clone();
      this.ik(s + 'UpperLeg', s + 'LowerLeg', s + 'Foot', tgt, fwd, 1);
      const eps = 0.12; n.set(ground(tgt.x - eps, tgt.z) - ground(tgt.x + eps, tgt.z), eps * 2, ground(tgt.x, tgt.z - eps) - ground(tgt.x, tgt.z + eps)).normalize();
      const contact = THREE.MathUtils.clamp(1 - (h - this.rig.ankle * this.rig.unit) / 0.18, 0, 1) * weight;
      q2.setFromUnitVectors(b.set(0, 1, 0), n); q1.identity().slerp(q2, contact).multiply(keep);
      F.parent.matrixWorld.decompose(a, q3, sc); F.quaternion.copy(q3.invert().multiply(q1)); F.updateMatrixWorld(true);
    }
  }

  setFace({ expression = 'neutral', amount = 1, talk = 0, blink = 0, viseme = 0 } = {}) {
    if (!this.faces.length) return;
    const w = {}, ex = EXPR[expression] || {};
    for (const k in ex) w[k] = ex[k] * amount;
    w.EyeBlinkLeft = Math.max(w.EyeBlinkLeft || 0, blink); w.EyeBlinkRight = Math.max(w.EyeBlinkRight || 0, blink);
    if (talk > 0) { w.JawOpen = Math.max(w.JawOpen || 0, talk * 0.55); const v = ['aa', 'E', 'O', 'I', 'U', 'FF', 'DD', 'PP'][Math.floor(viseme) % 8]; w[v] = talk; }
    for (const f of this.faces) for (const k in f.morphTargetDictionary) f.morphTargetInfluences[f.morphTargetDictionary[k]] = w[k] || 0;
  }
  dispose() { this.object.removeFromParent(); }
}
export { BONES };
