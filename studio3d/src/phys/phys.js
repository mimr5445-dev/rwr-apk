import * as THREE from 'three';
import initJolt from 'jolt-physics/wasm-compat';
import { BI, PI, NB, BONES } from '../rig/bones.js';

let J = null, ready = null;
export const loadPhysics = () => (ready ??= initJolt().then((m) => (J = m)));
export const STEP = 1 / 60;
const L = { STATIC: 0, MOVING: 1, BODY: 2 };
const D2R = Math.PI / 180;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

/** Segment table of the human body: mass share (Winter / de Leva), joint type and anatomical limits. */
const SEG = [
  { b: 'hips', m: 0.112 },
  { b: 'spine', p: 'hips', m: 0.139, swing: [28, 24], twist: 22, axis: [0, 1, 0], plane: [0, 0, 1], str: 260 },
  { b: 'chest', p: 'spine', m: 0.216, swing: [22, 18], twist: 26, axis: [0, 1, 0], plane: [0, 0, 1], str: 240 },
  { b: 'head', p: 'chest', m: 0.081, swing: [45, 35], twist: 60, axis: [0, 1, 0], plane: [0, 0, 1], str: 40 },
  ...['l', 'r'].flatMap((s) => {
    const x = s === 'l' ? 1 : -1;
    return [
      { b: s + 'UpperArm', p: 'chest', m: 0.028, swing: [82, 70], twist: 70, axis: [x, 0, 0], neutral: [0.72 * x, -0.42, 0.52], plane: [0, 1, 0], str: 70 },
      { b: s + 'LowerArm', p: s + 'UpperArm', m: 0.016, hinge: [0, -x, 0], normal: [x, 0, 0], lim: [0, 148], str: 45 },
      { b: s + 'Hand', p: s + 'LowerArm', m: 0.006, swing: [65, 30], twist: 70, axis: [x, 0, 0], plane: [0, 1, 0], str: 10 },
      { b: s + 'UpperLeg', p: 'hips', m: 0.1416, swing: [68, 34], twist: 35, axis: [0, -1, 0], neutral: [0.12 * x, -0.72, 0.66], plane: [0, 0.66, 0.72], str: 230 },
      { b: s + 'LowerLeg', p: s + 'UpperLeg', m: 0.0433, hinge: [1, 0, 0], normal: [0, -1, 0], lim: [0, 142], str: 170 },
      { b: s + 'Foot', p: s + 'LowerLeg', m: 0.0137, swing: [38, 18], twist: 16, axis: [0, -1, 0], plane: [0, 0, 1], str: 60 },
    ];
  }),
];
export const SEGMENTS = SEG.map((s) => s.b);
const SI = Object.fromEntries(SEG.map((s, i) => [s.b, i]));
/** Which body carries each skeleton bone */
const CARRIER = BONES.map((b, i) => { let k = i; while (k >= 0 && SI[BONES[k]] === undefined) k = PI[k]; return k < 0 ? 0 : SI[BONES[k]]; });

export class Phys {
  constructor() {
    const s = new J.JoltSettings();
    s.mMaxBodies = 2048; s.mMaxBodyPairs = 8192; s.mMaxContactConstraints = 4096; s.mMaxWorkerThreads = 0;
    const olp = new J.ObjectLayerPairFilterTable(3);
    olp.EnableCollision(0, 1); olp.EnableCollision(0, 2); olp.EnableCollision(1, 1); olp.EnableCollision(1, 2); olp.EnableCollision(2, 2);
    const BPS = new J.BroadPhaseLayer(0), BPM = new J.BroadPhaseLayer(1);
    const bpi = new J.BroadPhaseLayerInterfaceTable(3, 2);
    bpi.MapObjectToBroadPhaseLayer(0, BPS); bpi.MapObjectToBroadPhaseLayer(1, BPM); bpi.MapObjectToBroadPhaseLayer(2, BPM);
    s.mObjectLayerPairFilter = olp; s.mBroadPhaseLayerInterface = bpi;
    s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bpi, 2, olp, 3);
    this.jolt = new J.JoltInterface(s); J.destroy(s);
    this.sys = this.jolt.GetPhysicsSystem(); this.bi = this.sys.GetBodyInterface();
    this.v = new J.Vec3(); this.v2 = new J.Vec3(); this.r = new J.RVec3(); this.q = new J.Quat(0, 0, 0, 1);
    this.bodies = new Set(); this.cons = []; this.groups = 0; this.steppers = new Set();
  }
  V(x, y, z) { this.v.Set(x, y, z); return this.v; }
  RV(p) { this.r.Set(p.x, p.y, p.z); return this.r; }
  QQ(q) { this.q.Set(q.x, q.y, q.z, q.w); return this.q; }

  body(shape, pos, quat, { type = 'dynamic', mass = 1, friction = 0.7, restitution = 0.05, layer, ccd = false, group, sub, linDamp = 0.05, angDamp = 0.15 } = {}) {
    const motion = type === 'static' ? J.EMotionType_Static : type === 'kinematic' ? J.EMotionType_Kinematic : J.EMotionType_Dynamic;
    const c = new J.BodyCreationSettings(shape, this.RV(pos), this.QQ(quat), motion, layer ?? (type === 'static' ? L.STATIC : L.MOVING));
    c.mFriction = friction; c.mRestitution = restitution; c.mLinearDamping = linDamp; c.mAngularDamping = angDamp;
    if (type === 'dynamic') { c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = mass; }
    if (ccd) c.mMotionQuality = J.EMotionQuality_LinearCast;
    if (group) { c.mCollisionGroup.SetGroupFilter(group.filter); c.mCollisionGroup.SetGroupID(group.id); c.mCollisionGroup.SetSubGroupID(sub); }
    const b = this.bi.CreateBody(c); J.destroy(c);
    b.mass = mass;
    this.bi.AddBody(b.GetID(), type === 'static' ? J.EActivation_DontActivate : J.EActivation_Activate);
    this.bodies.add(b);
    return b;
  }
  remove(b) { if (!this.bodies.delete(b)) return; this.bi.RemoveBody(b.GetID()); this.bi.DestroyBody(b.GetID()); }

  box(hx, hy, hz, r = 0.02) { return new J.BoxShape(new J.Vec3(hx, hy, hz), Math.min(r, hx, hy, hz), null); }
  /** Convex hull from vertices; falls back to a box when the hull is degenerate */
  hull(points, offset = _v.set(0, 0, 0)) {
    const s = new J.ConvexHullShapeSettings();
    for (const p of points) s.mPoints.push_back(this.V(p.x - offset.x, p.y - offset.y, p.z - offset.z));
    const r = s.Create();
    if (r.HasError()) { J.destroy(s); const b = new THREE.Box3().setFromPoints(points), e = b.getSize(new THREE.Vector3()).multiplyScalar(0.5); return this.box(Math.max(e.x, 0.03), Math.max(e.y, 0.03), Math.max(e.z, 0.03)); }
    const sh = r.Get(); sh.AddRef(); J.destroy(s); return sh;
  }
  offsetShape(shape, p, q) {
    const a = new J.Vec3(p.x, p.y, p.z), b = new J.Quat(q.x, q.y, q.z, q.w), s = new J.StaticCompoundShapeSettings();
    s.AddShapeShape(a, b, shape, 0); // Jolt collapses a single child into a translated shape
    const r = s.Create().Get(); r.AddRef(); J.destroy(a); J.destroy(b); J.destroy(s); return r;
  }

  heightfield({ n, cell, data, x0, z0 }) {
    const s = new J.HeightFieldShapeSettings();
    s.mOffset.Set(x0, 0, z0); s.mScale.Set(cell, 1, cell); s.mSampleCount = n; s.mBlockSize = 4; s.mBitsPerSample = 8;
    s.mHeightSamples.resize(n * n);
    J.HEAPF32.set(data, J.getPointer(s.mHeightSamples.data()) >> 2);
    const r = s.Create();
    if (r.HasError()) throw new Error('heightfield: ' + r.GetError().c_str());
    const b = this.body(r.Get(), { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, { type: 'static', friction: 0.85 });
    J.destroy(s); return b;
  }

  step(dt = STEP) { for (const s of this.steppers) s.pre?.(dt); this.jolt.Step(dt, 1); for (const s of this.steppers) s.post?.(dt); }
  get(b, p, q) { const a = b.GetPosition(), r = b.GetRotation(); p.set(a.GetX(), a.GetY(), a.GetZ()); q.set(r.GetX(), r.GetY(), r.GetZ(), r.GetW()); }
  place(b, p, q) { this.bi.SetPositionAndRotation(b.GetID(), this.RV(p), this.QQ(q), J.EActivation_Activate); }
  moveKinematic(b, p, q, dt = STEP) { this.bi.MoveKinematic(b.GetID(), this.RV(p), this.QQ(q), dt); }
  setVel(b, v, w) { b.SetLinearVelocity(this.V(v.x, v.y, v.z)); if (w) b.SetAngularVelocityClamped(this.V(w.x, w.y, w.z)); this.bi.ActivateBody(b.GetID()); }
  impulse(b, v, at) { if (at) b.AddImpulse(this.V(v.x, v.y, v.z), this.RV(at)); else b.AddImpulse(this.V(v.x, v.y, v.z)); this.bi.ActivateBody(b.GetID()); }
  active(b) { return b.IsActive(); }
  speed(b) { return b.GetLinearVelocity().Length(); }

  /** Blast wave: impulse follows Hopkinson-Cranz scaling (Z = R / W^(1/3)) times the exposed area of each body. */
  blast(centre, kgTNT, bodies = this.bodies) {
    const w3 = Math.cbrt(kgTNT), p = new THREE.Vector3(), q = new THREE.Quaternion();
    for (const b of bodies) {
      if (!b.IsDynamic()) continue;
      const c = b.GetCenterOfMassPosition(); p.set(c.GetX(), c.GetY(), c.GetZ()).sub(centre);
      const r = Math.max(p.length(), 0.4), Z = r / w3;
      if (Z > 14) continue;
      const is = 200 * w3 / Math.max(Z, 0.35); // specific impulse, Pa*s
      const e = b.GetWorldSpaceBounds(), ext = e.GetExtent(), area = 4 * Math.max(ext.GetX() * ext.GetY(), ext.GetZ() * ext.GetY(), 0.01);
      let dv = Math.min(is * area * 1.1 / b.mass, 26);
      p.normalize(); p.y = Math.max(p.y, 0.1) + 0.32; p.normalize();
      this.impulse(b, p.multiplyScalar(dv * b.mass));
      const h = (c.GetX() * 12.9898 + c.GetZ() * 78.233) % 1; q.set(0, 0, 0, 1);
      b.AddAngularImpulse(this.V((h - 0.5) * dv * b.mass * 0.12, 0, (0.5 - h) * dv * b.mass * 0.12));
    }
  }

  constraint(c) { this.sys.AddConstraint(c); this.cons.push(c); return c; }
  removeConstraint(c) { const i = this.cons.indexOf(c); if (i >= 0) { this.cons.splice(i, 1); this.sys.RemoveConstraint(c); } }
  dispose() {
    for (const s of [...this.steppers]) s.dispose?.();
    for (const c of [...this.cons]) this.removeConstraint(c);
    for (const b of [...this.bodies]) this.remove(b);
    J.destroy(this.jolt); this.jolt = null;
  }
}

/** Active ragdoll: one rigid body per limb segment, joints with human limits and muscles that can hold or lose tension. */
export class Ragdoll {
  constructor(phys, char, { mass = 88 } = {}) {
    this.phys = phys; this.char = char; this.bodies = []; this.cons = [];
    const rig = char.rig, u = rig.unit, P = (b) => rig.pos[b].clone().multiplyScalar(u);
    const N = SEG.length, filter = new J.GroupFilterTable(N);
    for (let i = 1; i < N; i++) { const p = SI[SEG[i].p]; filter.DisableCollision(i, p); for (let k = 1; k < N; k++) if (k !== i && SEG[k].p === SEG[i].p) filter.DisableCollision(i, k); }
    for (const s of ['l', 'r']) { filter.DisableCollision(SI[s + 'UpperArm'], SI.spine); filter.DisableCollision(SI[s + 'UpperLeg'], SI.spine); filter.DisableCollision(SI[s + 'UpperArm'], SI.head); }
    const group = { filter, id: ++phys.groups };
    const I = new THREE.Quaternion(), O = new THREE.Vector3(0, 60, 0); // assembled in T-pose high above the set, then moved into the pose
    SEG.forEach((s, i) => {
      const shape = this.#shape(s, P), at = P(s.b).add(O);
      const b = phys.body(shape, at, I, { mass: s.m * mass, friction: 0.55, restitution: 0.02, layer: L.BODY, ccd: s.b === 'head' || s.b === 'chest', group, sub: i, linDamp: 0.06, angDamp: 0.25 });
      this.bodies.push(b);
    });
    for (let i = 1; i < N; i++) {
      const s = SEG[i], a = this.bodies[SI[s.p]], b = this.bodies[i], at = P(s.b).add(O);
      const V = (x, d) => (d.Set(...x), d);
      let c, hinge = !!s.hinge;
      if (hinge) {
        const h = new J.HingeConstraintSettings(); h.mPoint1 = h.mPoint2 = phys.RV(at);
        h.mHingeAxis1 = h.mHingeAxis2 = V(s.hinge, phys.v); h.mNormalAxis1 = h.mNormalAxis2 = V(s.normal, phys.v2);
        h.mLimitsMin = s.lim[0] * D2R; h.mLimitsMax = s.lim[1] * D2R; h.mMaxFrictionTorque = s.str * 0.009;
        const m = h.mMotorSettings; m.mSpringSettings.mFrequency = 7; m.mSpringSettings.mDamping = 1; m.mMinTorqueLimit = -s.str; m.mMaxTorqueLimit = s.str;
        c = J.castObject(phys.constraint(h.Create(a, b)), J.HingeConstraint); J.destroy(h);
      } else {
        const n = new THREE.Vector3(...(s.neutral || s.axis)).normalize(), ax = new THREE.Vector3(...s.axis), pl = new THREE.Vector3(...s.plane);
        const rot = new THREE.Quaternion().setFromUnitVectors(n, ax);
        pl.addScaledVector(n, -pl.dot(n)).normalize(); const pl2 = pl.clone().applyQuaternion(rot);
        const t = new J.SwingTwistConstraintSettings(); t.mPosition1 = t.mPosition2 = phys.RV(at);
        t.mTwistAxis1 = V(n.toArray(), phys.v); t.mPlaneAxis1 = V(pl.toArray(), phys.v2); t.mTwistAxis2 = V(ax.toArray(), phys.v); t.mPlaneAxis2 = V(pl2.toArray(), phys.v2);
        t.mPlaneHalfConeAngle = s.swing[0] * D2R; t.mNormalHalfConeAngle = s.swing[1] * D2R; t.mTwistMinAngle = -s.twist * D2R; t.mTwistMaxAngle = s.twist * D2R; t.mMaxFrictionTorque = s.str * 0.008;
        for (const m of [t.mSwingMotorSettings, t.mTwistMotorSettings]) { m.mSpringSettings.mFrequency = 6; m.mSpringSettings.mDamping = 1; m.mMinTorqueLimit = -s.str; m.mMaxTorqueLimit = s.str; }
        c = J.castObject(phys.constraint(t.Create(a, b)), J.SwingTwistConstraint); J.destroy(t);
      }
      this.cons.push({ c, hinge, s });
    }
    this.keep = char.pose ? { q: char.pose.q.slice(), hips: char.pose.hips.slice() } : null;
    this.tension = 0; this.pp = SEG.map(() => new THREE.Vector3()); this.qq = SEG.map(() => new THREE.Quaternion());
  }

  #shape(s, P) {
    const o = P(s.b), k = this.char.rig.unit * this.char.rig.hipHeight / 0.92, S = (v) => v * k;
    const cap = (to, r) => {
      const d = to.clone().sub(o), l = Math.max(d.length() - r * 1.2, 0.02);
      return this.phys.offsetShape(new J.CapsuleShape(l / 2, r), d.clone().multiplyScalar(0.5), _q.setFromUnitVectors(_v.set(0, 1, 0), d.normalize()));
    };
    const box = (x, y, z, c) => this.phys.offsetShape(this.phys.box(S(x), S(y), S(z), S(0.04)), c, _q.identity());
    const side = s.b[0], b = s.b.slice(1), at = (n) => P(n);
    if (s.b === 'hips') return box(0.165, 0.09, 0.115, _v.set(0, 0, 0));
    if (s.b === 'spine') { const h = P('chest').sub(o).length() / 2; return this.phys.offsetShape(this.phys.box(S(0.15), Math.max(h, S(0.06)), S(0.105), S(0.04)), _v.set(0, h, 0).clone(), _q.identity()); }
    if (s.b === 'chest') { const h = Math.max((P('head').y - o.y) * 0.42, S(0.1)); return this.phys.offsetShape(this.phys.box(S(0.17), h, S(0.13), S(0.05)), new THREE.Vector3(0, h, 0), _q.identity()); }
    if (s.b === 'head') return this.phys.offsetShape(new J.CapsuleShape(S(0.045), S(0.105)), new THREE.Vector3(0, S(0.1), S(0.02)), _q.identity());
    if (b === 'UpperArm') return cap(at(side + 'LowerArm'), S(0.052));
    if (b === 'LowerArm') return cap(at(side + 'Hand'), S(0.042));
    if (b === 'Hand') return box(0.085, 0.022, 0.045, new THREE.Vector3((side === 'l' ? 1 : -1) * S(0.09), 0, 0));
    if (b === 'UpperLeg') return cap(at(side + 'LowerLeg'), S(0.078));
    if (b === 'LowerLeg') return cap(at(side + 'Foot'), S(0.056));
    const ank = this.char.rig.ankle * this.char.rig.unit;
    return this.phys.offsetShape(this.phys.box(S(0.048), Math.max(ank * 0.48, 0.025), S(0.135), 0.02), new THREE.Vector3(0, -ank * 0.52, S(0.065)), _q.identity());
  }

  /** Place the bodies on the character's current pose; prev = body states a moment earlier, used for momentum. */
  static capture(char) {
    return SEG.map((s) => { const p = char.bonePos(s.b, new THREE.Vector3()), q = char.boneDelta(s.b, new THREE.Quaternion()).clone(); return { p, q }; });
  }
  start(now, prev, dt) {
    const w = new THREE.Vector3();
    now.forEach((s, i) => {
      const b = this.bodies[i]; this.phys.place(b, s.p, s.q);
      if (!prev) return;
      _v.copy(s.p).sub(prev[i].p).divideScalar(dt).clampLength(0, 25);
      _q.copy(s.q).multiply(_q2.copy(prev[i].q).invert()); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      const a = 2 * Math.acos(Math.min(1, _q.w)), k = Math.sqrt(Math.max(1e-9, 1 - _q.w * _q.w));
      w.set(_q.x / k, _q.y / k, _q.z / k).multiplyScalar(a / dt).clampLength(0, 15);
      this.phys.setVel(b, _v, w);
    });
    this.sync();
  }

  /** Muscle tone 0..1 towards a target pose given as segment states (see capture) */
  muscles(tension, target) {
    if (tension === this.tension && !target) return;
    this.tension = tension;
    for (let i = 1; i < SEG.length; i++) {
      const { c, hinge, s } = this.cons[i - 1], T = s.str * tension;
      const st = tension > 0.001 ? J.EMotorState_Position : J.EMotorState_Off;
      if (target) this.rel(target[SI[s.p]].q, target[i].q, _q); 
      if (hinge) {
        const m = c.GetMotorSettings(); m.mMinTorqueLimit = -T; m.mMaxTorqueLimit = T; c.SetMotorState(st);
        if (target) { const h = s.hinge, a = 2 * Math.atan2(_q.x * h[0] + _q.y * h[1] + _q.z * h[2], _q.w); c.SetTargetAngle(Math.max(s.lim[0] * D2R, Math.min(s.lim[1] * D2R, a))); }
      } else {
        for (const m of [c.GetSwingMotorSettings(), c.GetTwistMotorSettings()]) { m.mMinTorqueLimit = -T; m.mMaxTorqueLimit = T; }
        c.SetSwingMotorState(st); c.SetTwistMotorState(st);
        if (target) c.SetTargetOrientationBS(this.phys.QQ(_q));
      }
    }
  }
  rel(a, b, out) { return out.copy(a).invert().multiply(b).normalize(); }

  sync() { this.bodies.forEach((b, i) => this.phys.get(b, this.pp[i], this.qq[i])); }
  get awake() { return this.bodies[0].IsActive(); }

  write(out, o = 0) { this.sync(); for (let i = 0; i < SEG.length; i++) { this.pp[i].toArray(out, o + i * 7); this.qq[i].toArray(out, o + i * 7 + 3); } }

  dispose() { for (const { c } of this.cons) this.phys.removeConstraint(c); for (const b of this.bodies) this.phys.remove(b); this.bodies = []; this.cons = []; }
}
export const RAG_STRIDE = SEG.length * 7;

/** Turn stored body states into a skeleton pose. `base` supplies fingers, shoulders and other bones that have no body. */
const DD = BONES.map(() => new THREE.Quaternion()), hipP = new THREE.Vector3();
export function ragdollPose(char, data, o, base, pose) {
  const oi = _q2.copy(char.object.quaternion).invert();
  for (let i = 0; i < NB; i++) {
    const b = BONES[i], s = SI[b];
    if (s !== undefined) DD[i].fromArray(data, o + s * 7 + 3).premultiply(oi);
    else if (b === 'neck') DD[i].fromArray(data, o + SI.chest * 7 + 3).slerp(_q.fromArray(data, o + SI.head * 7 + 3), 0.5).premultiply(oi);
    else DD[i].copy(DD[PI[i]]).multiply(_q.fromArray(base.q, i * 4));
    _q.copy(DD[i]); if (PI[i] >= 0) _q.premultiply(new THREE.Quaternion().copy(DD[PI[i]]).invert());
    _q.normalize().toArray(pose.q, i * 4);
  }
  const r = char.rig;
  hipP.fromArray(data, o).sub(char.object.position).applyQuaternion(oi).divideScalar(r.unit);
  hipP.add(_v.copy(r.hipsToMid).applyQuaternion(DD[0])).divideScalar(r.hipHeight);
  hipP.toArray(pose.hips);
  return pose;
}
export { CARRIER };

/** Drivable vehicle on Jolt's wheeled / tracked controllers: engine, gearbox, suspension, anti-roll, tyre friction. */
/** Models nest tyre, rim and hub, and often sit off-centre. Physics wants one matching pair per axle, all touching the ground. */
export function axles(W) {
  const A = []; for (const w of [...W].sort((a, b) => b.z - a.z)) { if (w.r < 0.15) continue; let g = A.find((q) => Math.abs(q.z - w.z) < Math.max(0.3, Math.min(q.r, w.r) * 0.8)); if (!g) A.push((g = { z: w.z, r: 0, x: 0, y: 0, l: 0, rt: 0 })); if (w.r > g.r) { g.r = w.r; g.z = w.z; g.y = w.y; } g.x = Math.max(g.x, Math.abs(w.x)); w.left ? g.l++ : g.rt++; }
  const both = A.filter((g) => g.l && g.rt), low = Math.min(...both.map((g) => g.y - g.r)), rm = Math.max(0, ...both.map((g) => g.r)); const ok = both.filter((g) => g.y - g.r < low + 0.22 && g.r > rm * 0.6), x = Math.max(...ok.map((g) => g.x));
  return ok.length < 2 ? [] : ok.flatMap((g) => [1, -1].map((s) => ({ x: s * x, y: g.r + low, z: g.z, r: g.r, left: s > 0 })));
}
export class DriveVehicle {
  constructor(phys, spec, pos, quat) {
    // spec: { tracked, mass, half:[x,y,z], center:[x,y,z], wheels:[{x,y,z,r,left,steer}], maxSpeed }
    this.phys = phys; this.spec = spec;
    const { half, center: c } = spec;
    const box = phys.box(half[0], half[1], half[2], 0.05);
    const inner = phys.offsetShape(box, { x: c[0], y: c[1], z: c[2] }, { x: 0, y: 0, z: 0, w: 1 });
    const shape = new J.OffsetCenterOfMassShape(inner, new J.Vec3(0, c[1] > 0 ? -Math.min(half[1] * 0.75, c[1] - 0.45) : 0, 0));
    this.body = phys.body(shape, pos, quat, { mass: spec.mass, friction: 0.6, angDamp: 0.2 });
    this.body.SetAllowSleeping(false);
    const vs = new J.VehicleConstraintSettings(); vs.mMaxPitchRollAngle = 75 * D2R; vs.mWheels.clear();
    const top = spec.maxSpeed;
    for (const w of spec.wheels) {
      const s = spec.tracked ? new J.WheelSettingsTV() : new J.WheelSettingsWV();
      const tr = Math.max(0.16, w.r * (spec.tracked ? 0.55 : 0.6));
      s.mPosition = new J.Vec3(w.x, w.y + tr * 0.5, w.z); s.mSuspensionMinLength = 0; s.mSuspensionMaxLength = tr;
      s.mRadius = w.r; s.mWidth = Math.min(0.5, w.r); s.mSuspensionSpring.mFrequency = spec.tracked ? 1.35 : 1.6; s.mSuspensionSpring.mDamping = spec.tracked ? 0.55 : 0.5;
      if (spec.tracked) { s.mLongitudinalFriction = 2.4; s.mLateralFriction = 1.5; }
      else { s.mMaxSteerAngle = w.steer ? w.steer : 0; s.mMaxHandBrakeTorque = w.steer ? 0 : spec.mass * 1.2; s.mMaxBrakeTorque = spec.mass * 1.1; s.mInertia = Math.max(1, spec.mass * 0.0006); }
      vs.mWheels.push_back(s);
    }
    const n = spec.wheels.length;
    let cs;
    if (spec.tracked) {
      cs = new J.TrackedVehicleControllerSettings();
      cs.mEngine.mMaxTorque = spec.mass * 0.085; cs.mEngine.mMinRPM = 700; cs.mEngine.mMaxRPM = 2800; cs.mEngine.mInertia = 0.8;
      for (let k = 0; k < 2; k++) {
        const t = cs.get_mTracks(k), ids = spec.wheels.map((w, i) => [w, i]).filter(([w]) => (w.left ? 0 : 1) === k).map((x) => x[1]);
        t.mWheels.clear(); ids.forEach((i) => t.mWheels.push_back(i)); t.mDrivenWheel = ids[ids.length - 1];
        t.mInertia = spec.mass * 0.0006; t.mMaxBrakeTorque = spec.mass * 0.9; t.mDifferentialRatio = 7;
      }
      const r = spec.wheels[0].r, g = 2800 * 0.10472 * r / (7 * top);
      cs.mTransmission.mGearRatios.clear(); for (const x of [4.2, 2.5, 1.55, 1]) cs.mTransmission.mGearRatios.push_back(g * x);
      cs.mTransmission.mReverseGearRatios.clear(); cs.mTransmission.mReverseGearRatios.push_back(-g * 3.4);
      cs.mTransmission.mShiftDownRPM = 1100; cs.mTransmission.mShiftUpRPM = 2500; cs.mTransmission.mClutchStrength = 6;
    } else {
      cs = new J.WheeledVehicleControllerSettings();
      cs.mEngine.mMaxTorque = spec.mass * 0.08; cs.mEngine.mMinRPM = 700; cs.mEngine.mMaxRPM = 3000; cs.mEngine.mInertia = 0.5;
      const L_ = spec.wheels.map((w, i) => ({ ...w, i })), left = L_.filter((w) => w.left).sort((a, b) => b.z - a.z), right = L_.filter((w) => !w.left).sort((a, b) => b.z - a.z);
      cs.mDifferentials.clear();
      const k = Math.min(left.length, right.length);
      for (let i = 0; i < k; i++) { const d = new J.VehicleDifferentialSettings(); d.mLeftWheel = left[i].i; d.mRightWheel = right[i].i; d.mEngineTorqueRatio = 1 / k; d.mDifferentialRatio = 4; cs.mDifferentials.push_back(d); }
      const r = spec.wheels[0].r, g = 3000 * 0.10472 * r / (4 * top);
      cs.mTransmission.mGearRatios.clear(); for (const x of [4.4, 2.6, 1.6, 1]) cs.mTransmission.mGearRatios.push_back(g * x);
      cs.mTransmission.mReverseGearRatios.clear(); cs.mTransmission.mReverseGearRatios.push_back(-g * 3.8);
      cs.mTransmission.mShiftDownRPM = 1200; cs.mTransmission.mShiftUpRPM = 2600;
      for (let i = 0; i < k; i++) { const a = new J.VehicleAntiRollBar(); a.mLeftWheel = left[i].i; a.mRightWheel = right[i].i; a.mStiffness = Math.min(spec.mass, 9000); vs.mAntiRollBars.push_back(a); }
    }
    vs.mController = cs;
    this.con = new J.VehicleConstraint(this.body, vs);
    this.con.SetVehicleCollisionTester(new J.VehicleCollisionTesterCastCylinder(L.MOVING, 0.05));
    phys.sys.AddConstraint(this.con); this.listener = new J.VehicleConstraintStepListener(this.con); phys.sys.AddStepListener(this.listener);
    this.ctl = J.castObject(this.con.GetController(), spec.tracked ? J.TrackedVehicleController : J.WheeledVehicleController);
    this.n = n; this.input = { f: 0, r: 0, brake: 0 }; this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.right = new J.Vec3(1, 0, 0); this.up = new J.Vec3(0, 1, 0); this.rev = 1; this.steer = 0;
    phys.steppers.add(this);
  }
  get forwardSpeed() { const v = this.body.GetLinearVelocity(); this.phys.get(this.body, this.pos, this.quat); return _v.set(0, 0, 1).applyQuaternion(this.quat).dot(new THREE.Vector3(v.GetX(), v.GetY(), v.GetZ())); }
  pre(dt) {
    const { f, r } = this.input, sp = this.forwardSpeed; let fwd = f, brake = this.input.brake;
    this.steer += Math.max(-dt * 3, Math.min(dt * 3, r - this.steer));
    if (Math.abs(sp) > 1 && f && Math.sign(f) !== Math.sign(sp)) { fwd = 0; brake = 1; }
    if (!f && !(this.spec.tracked && r && Math.abs(sp) < 3)) brake = Math.max(brake, Math.abs(sp) < 1.2 ? 1 : 0.14);
    if (this.spec.tracked) {
      let l = 1, rr = 1; const s = this.steer / (1 + Math.max(0, Math.abs(sp) - 2) * 0.22);
      if (Math.abs(s) > 0.03) {
        if (!f && Math.abs(sp) < 3) { l = s > 0 ? 1 : -1; rr = -l; fwd = Math.abs(s); brake = 0; }
        else if (s > 0) rr = 1 - Math.min(1.3, s * 1.1); else l = 1 + Math.max(-1.3, s * 1.1);
        if (l === 0) l = 0.02; if (rr === 0) rr = 0.02;
      }
      this.ctl.SetDriverInput(fwd, l, rr, brake);
    } else this.ctl.SetDriverInput(fwd, this.steer / (1 + Math.max(0, Math.abs(sp) - 4) * 0.2), brake, 0);
  }
  rpm() { return this.ctl.GetEngine().GetCurrentRPM(); }
  /** suspension-driven wheel offset (y), spin and steer for wheel i */
  wheel(i) { const w = this.con.GetWheel(i); return { len: w.GetSuspensionLength(), spin: w.GetRotationAngle(), steer: w.GetSteerAngle(), contact: w.HasContact() }; }
  dispose() { const p = this.phys; if (!p.steppers.delete(this)) return; p.sys.RemoveStepListener(this.listener); p.sys.RemoveConstraint(this.con); p.remove(this.body); }
}
