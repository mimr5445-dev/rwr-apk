import { clamp, lerp, lerpAngle, smooth } from '../lib/util.js';
export const DT = 1 / 30;

/** Cubic Hermite through timed keys: smooth through way-points, eased where the subject stops. */
export function hermite(keys, t, get, dim, out, { rolling = false } = {}) {
  const n = keys.length;
  if (n === 1 || t <= keys[0].t) { const p = get(keys[0]); for (let c = 0; c < dim; c++) out[c] = p[c]; return out; }
  if (t >= keys[n - 1].t) { const p = get(keys[n - 1]); for (let c = 0; c < dim; c++) out[c] = p[c]; return out; }
  let i = 0; while (keys[i + 1].t <= t) i++;
  const A = keys[i], B = keys[i + 1], h = Math.max(B.t - A.t, 1e-4), u = (t - A.t) / h, a = get(A), b = get(B);
  let same = true; for (let c = 0; c < dim; c++) if (Math.abs(a[c] - b[c]) > 0.02) same = false;
  if (same) { for (let c = 0; c < dim; c++) out[c] = lerp(a[c], b[c], u); return out; }
  const tan = (j) => {
    const p = get(keys[j]);
    if (keys[j].stop) return null;
    if (j === 0 || j === n - 1) { if (!rolling) return null; const k = j ? j - 1 : 1, q = get(keys[k]), d = keys[j].t - keys[k].t; return p.map((v, c) => (v - q[c]) / d); }
    const q = get(keys[j - 1]), r = get(keys[j + 1]); let s0 = 0, s1 = 0; for (let c = 0; c < dim; c++) { s0 += (p[c] - q[c]) ** 2; s1 += (r[c] - p[c]) ** 2; }
    if (s0 < 0.0025 || s1 < 0.0025) return null;
    const d0 = keys[j].t - keys[j - 1].t, d1 = keys[j + 1].t - keys[j].t;
    return p.map((v, c) => ((v - q[c]) / d0 * d1 + (r[c] - v) / d1 * d0) / (d0 + d1));
  };
  const m0 = tan(i), m1 = tan(i + 1), u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < dim; c++) out[c] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * (m0 ? m0[c] : 0) + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * h * (m1 ? m1[c] : 0);
  return out;
}

const turn = (d) => { d %= Math.PI * 2; return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };

/** Bakes one actor's journey: position, heading, body attitude, distance rolled. Everything later is a lookup. */
export function bakeTrack(def, { drive, half, terrain, duration, sea }) {
  const N = Math.ceil(duration / DT) + 2, T = { N, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), yaw: new Float32Array(N), pitch: new Float32Array(N), roll: new Float32Array(N), dist: new Float32Array(N), speed: new Float32Array(N), sway: new Float32Array(N * 2) };
  const fly = ['jet', 'heli', 'prop'].includes(drive), ship = drive === 'ship', veh = drive === 'tracked' || drive === 'wheeled';
  const keys = def.keys.map((k) => ({ ...k })).sort((a, b) => a.t - b.t); if (!keys.length) keys.push({ t: 0, x: 0, z: 0 });
  const surf = (x, z) => terrain.surface(x, z);
  const free = def.path; // recorded drive: dense samples [t,x,y,z,qx,qy,qz,qw]
  const get = fly ? (k) => (k._p ??= [k.x, k.z, surf(k.x, k.z) + (k.y ?? 0)]) : (k) => (k._p ??= [k.x, k.z, k.y ?? 0]);
  const o = [0, 0, 0], rolling = !!def.rolling || fly || ship;
  for (let i = 0; i < N; i++) { hermite(keys, i * DT, get, 3, o, { rolling }); T.x[i] = o[0]; T.z[i] = o[1]; T.y[i] = o[2]; }
  if (rolling && keys.length > 1 && (fly || ship) && def.coast !== false) { // aircraft do not freeze in the sky once the last key is passed
    const last = keys[keys.length - 1], j = Math.min(N - 2, Math.max(1, Math.floor(last.t / DT))), vx = T.x[j] - T.x[j - 1], vy = T.y[j] - T.y[j - 1], vz = T.z[j] - T.z[j - 1];
    if (drive !== 'heli') for (let i = j + 1; i < N; i++) { T.x[i] = T.x[i - 1] + vx; T.y[i] = T.y[i - 1] + vy * 0.98 ** (i - j); T.z[i] = T.z[i - 1] + vz; }
    const f = Math.floor(keys[0].t / DT); if (drive !== 'heli' && f > 0 && f + 2 < N) { const ax = T.x[f + 2] - T.x[f + 1], az = T.z[f + 2] - T.z[f + 1], ay = T.y[f + 2] - T.y[f + 1]; for (let i = f; i >= 0; i--) { T.x[i] = T.x[i + 1] - ax; T.y[i] = T.y[i + 1] - ay; T.z[i] = T.z[i + 1] - az; } }
  }
  const lim = terrain.limit, bound = fly ? 1e9 : lim;
  let dist = 0;
  for (let i = 0; i < N; i++) {
    if (Math.abs(T.x[i]) > bound) T.x[i] = Math.sign(T.x[i]) * bound; if (Math.abs(T.z[i]) > bound) T.z[i] = Math.sign(T.z[i]) * bound;
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1); T.speed[i] = Math.hypot(T.x[b] - T.x[a], T.z[b] - T.z[a]) / ((b - a) * DT);
    if (i) dist += Math.hypot(T.x[i] - T.x[i - 1], T.z[i] - T.z[i - 1]); T.dist[i] = dist;
  }
  // heading
  const dirAt = (i) => { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1); return Math.atan2(T.x[b] - T.x[a], T.z[b] - T.z[a]); };
  let first = 0; while (first < N && T.speed[first] < 0.08) first++;
  let yaw = keys[0].yaw ?? (first < N ? dirAt(first) : 0);
  const rate = veh ? 2.2 : fly || ship ? 1.4 : 6.5, thr = veh ? 0.15 : fly ? 1.5 : 0.12;
  if (T.speed[0] > thr) yaw = dirAt(0);
  for (let i = 0; i < N; i++) {
    const t = i * DT; let want = yaw;
    if (T.speed[i] > thr && !def.hover) { want = dirAt(i); if (def.reverse) want += Math.PI; }
    else { let k = null; for (const q of keys) if (q.t <= t + 0.02 && q.yaw !== undefined) k = q; if (k) want = k.yaw; else if (i < first && first < N && first * DT - t < 1.2 && !veh) want = dirAt(first); }
    const d = turn(want - yaw), r = rate * DT * (veh && T.speed[i] < thr ? 0.35 : 1); yaw += clamp(d * (veh || fly ? 1 : 0.35), -r, r); T.yaw[i] = yaw;
  }
  // attitude
  let p = 0, vp = 0, r = 0, vr = 0, fp = 0, fr = 0, fb = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2), h = (b - a) * DT, acc = (T.speed[b] - T.speed[a]) / h, wy = turn(T.yaw[b] - T.yaw[a]) / h, v = T.speed[i];
    const s = Math.sin(T.yaw[i]), c = Math.cos(T.yaw[i]), x = T.x[i], z = T.z[i];
    if (veh) {
      const L = half[2] * 0.72, W = half[0] * 0.78, H = (f, l) => surf(x + s * f + c * l, z + c * f - s * l);
      const fl = H(L, W), fR = H(L, -W), bl = H(-L, W), br = H(-L, -W), ml = H(0, W), mr = H(0, -W);
      const f = (fl + fR) / 2, k = (bl + br) / 2, m = (ml + mr) / 2; T.y[i] += Math.max((f + k) / 2, m - 0.02 * L);
      const gp = -Math.atan2(f - k, 2 * L), gr = Math.atan2((fl + bl) - (fR + br), 4 * W);
      if (i) { fp += (gp - fp) * 0.4; fr += (gr - fr) * 0.4; } else { fp = gp; fr = gr; }
      const w2 = 70, z2 = 5.5; // sprung mass: about 1.3 Hz, lightly damped
      vp += (-acc * 0.011 * w2 - p * w2 - vp * z2) * DT; p += vp * DT; vr += (v * wy * 0.0105 * w2 - r * w2 - vr * z2) * DT; r += vr * DT;
      const jit = drive === 'tracked' ? 0.0035 : 0.002, q = T.dist[i]; T.pitch[i] = fp; T.roll[i] = fr;
      T.sway[i * 2] = clamp(p, -0.09, 0.09) + Math.sin(q * 2.1) * jit * clamp(v / 6, 0, 1.6); T.sway[i * 2 + 1] = clamp(r, -0.09, 0.09) + Math.sin(q * 1.37 + 1) * jit * clamp(v / 6, 0, 1.6);
    } else if (drive === 'jet' || drive === 'prop') {
      const vy = (T.y[b] - T.y[a]) / h, bank = -Math.atan(v * wy / 9.81); fb += (clamp(bank, -1.45, 1.45) - fb) * 0.09; const gnd = T.y[i] - surf(x, z) < 0.6;
      fp += ((gnd && v < 60 ? 0 : -Math.atan2(vy, Math.max(v, 8)) - (drive === 'jet' ? 0.035 : 0.02)) - fp) * 0.12; T.pitch[i] = fp; T.roll[i] = gnd ? 0 : fb;
    } else if (drive === 'heli') {
      const bank = -Math.atan(v * wy / 9.81), gnd = T.y[i] - surf(x, z) < 0.4; fb += (clamp(bank, -0.8, 0.8) - fb) * 0.08; fp += ((gnd ? 0 : clamp(acc * 0.075 + v * 0.0035, -0.32, 0.42)) - fp) * 0.08; T.pitch[i] = fp; T.roll[i] = fb;
    } else if (!ship) T.y[i] += surf(x, z);
    else { T.y[i] = (T.y[i] || 0) + Math.max(sea, -1e5); T.roll[i] = clamp(v * wy * 0.03, -0.12, 0.12); }
  }
  if (free?.length) { // recorded real-physics drive replaces the spline while it lasts
    const t0 = free[0][0], t1 = free[free.length - 1][0]; let j = 0; T.free = { t0, t1, d: free };
    for (let i = Math.max(0, Math.floor(t0 / DT)); i < N; i++) { const t = Math.min(t1, Math.max(t0, i * DT)); while (j < free.length - 2 && free[j + 1][0] < t) j++; const A = free[j], B = free[j + 1] || A, u = B === A ? 0 : clamp((t - A[0]) / (B[0] - A[0]), 0, 1); T.x[i] = lerp(A[1], B[1], u); T.y[i] = lerp(A[2], B[2], u); T.z[i] = lerp(A[3], B[3], u); }
    dist = 0; for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1); T.speed[i] = Math.hypot(T.x[b] - T.x[a], T.z[b] - T.z[a]) / ((b - a) * DT); if (i) dist += Math.hypot(T.x[i] - T.x[i - 1], T.z[i] - T.z[i - 1]); T.dist[i] = dist; if (T.speed[i] > 0.4) T.yaw[i] = dirAt(i); else if (i) T.yaw[i] = T.yaw[i - 1]; }
  }
  return T;
}
export const at = (a, t) => { const f = clamp(t / DT, 0, a.length - 1.001), i = Math.floor(f); return a[i] + (a[i + 1] - a[i]) * (f - i); };
export const atAngle = (a, t) => { const f = clamp(t / DT, 0, a.length - 1.001), i = Math.floor(f); return lerpAngle(a[i], a[i + 1], f - i); };
export { turn, smooth };
