// Models a set of modern military vehicles in code (three.js primitives, no textures) and writes them into the studio's library.
// Everything faces +Z, stands on y = 0 and has the node contract of the library: Hull, Turret (yaw about Y) > Gun (pitch about X) >
// Muzzle, Wheel_<n>L/R. Materials called Paint_… take the colour the user picks in the studio.
// Usage: node tools/build-modern.mjs
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '../../app/src/main/assets/studio3d/content');

// --- the exporter reads its result with a FileReader; Node has none ---------------------------------------------------------------
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((a) => { this.result = a; this.onloadend && this.onloadend(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((a) => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(a).toString('base64'); this.onloadend && this.onloadend(); }); }
};

// --- materials ----------------------------------------------------------------------------------------------------------------------
const M = {};
const mat = (name, hex, rough = 0.7, metal = 0.1) => { const m = new THREE.MeshStandardMaterial({ name, color: hex, roughness: rough, metalness: metal }); M[name] = m; return m; };
mat('Paint_hull', 0x7b7f63, 0.72, 0.05); mat('Paint_turret', 0x767a5f, 0.72, 0.05); mat('Paint_dark', 0x4c5140, 0.75, 0.05);
mat('Rubber', 0x1b1b1a, 0.95, 0); mat('Steel', 0x3a3a38, 0.55, 0.75); mat('GunMetal', 0x26282a, 0.45, 0.85);
mat('TrackSteel', 0x2f2d2a, 0.85, 0.35); mat('Glass', 0x10161c, 0.12, 0.6); mat('Canvas', 0x4a4b3a, 0.95, 0); mat('Dark', 0x121311, 0.9, 0);
mat('Wood', 0x4a3524, 0.85, 0); mat('Red', 0x7a1f16, 0.6, 0.2); mat('Light', 0xd8d2bd, 0.4, 0);

// --- small modelling kit ------------------------------------------------------------------------------------------------------------
const add = (parent, geo, material, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const m = new THREE.Mesh(geo, material); m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.name = material.name; parent.add(m); return m; };
const box = (w, h, d, x, y, z, m, parent, r) => add(parent, new THREE.BoxGeometry(w, h, d), m, [x, y, z], r);
const cyl = (r1, r2, h, x, y, z, m, parent, r = [0, 0, 0], seg = 16) => add(parent, new THREE.CylinderGeometry(r1, r2, h, seg), m, [x, y, z], r);
/** a plate that is narrower at one end: width w0 at z0, w1 at z1, height h (used for glacis plates and turret cheeks) */
function wedge(w0, w1, h, l) { const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) + 0.5, w = w0 + (w1 - w0) * z; p.setX(i, p.getX(i) * w); p.setY(i, p.getY(i) * h); p.setZ(i, (z - 0.5) * l); } g.computeVertexNormals(); return g; }
/** turns a box into a sloped plate: top face lower at +z (front) than at -z (rear) */
function slopeBox(w, h, l, frontDrop) { const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.5, z = p.getZ(i) + 0.5, drop = frontDrop * z; p.setX(i, x * w); p.setY(i, y * (h - drop)); p.setZ(i, (z - 0.5) * l); } g.computeVertexNormals(); return g; }

function hull(name = 'Hull') { const g = new THREE.Group(); g.name = name; return g; }
/** running gear: wheels on both sides, each its own node that turns about X */
function wheels(parent, { n, r, w, x, y, z0, z1, sprocket = true }) {
  const W = new THREE.Group(); W.name = 'Wheels'; parent.add(W); let i = 0;
  for (let k = 0; k < n; k++) {
    const z = n > 1 ? z0 + ((z1 - z0) * k) / (n - 1) : z0;
    for (const s of [1, -1]) {
      const g = new THREE.Group(); g.name = 'Wheel_' + ++i + (s > 0 ? 'L' : 'R'); g.position.set(s * x, y, z);
      cyl(r, r, w, 0, 0, 0, M.Rubber, g, [0, 0, Math.PI / 2], 18);
      cyl(r * 0.62, r * 0.62, w * 1.12, 0, 0, 0, sprocket ? M.Paint_dark : M.Steel, g, [0, 0, Math.PI / 2], 12);
      cyl(r * 0.2, r * 0.2, w * 1.5, 0, 0, 0, M.Steel, g, [0, 0, Math.PI / 2], 8);
      W.add(g);
    }
  }
  return W;
}
/** a closed track belt on one side, as a static loop round the wheels */
function belt(parent, { x, y, r, z0, z1, w, t = 0.07 }) {
  const g = new THREE.Group(); g.name = 'Track';
  const L = z1 - z0, cy = y, R = r + t;
  // straight runs
  for (const yy of [cy - R, cy + R]) add(g, new THREE.BoxGeometry(w, t, L), M.TrackSteel, [x, yy, (z0 + z1) / 2]);
  // round ends: half drums that close the loop, axis along X
  for (const [z, a] of [[z1, -Math.PI / 2], [z0, Math.PI / 2]]) { const geo = new THREE.CylinderGeometry(R, R, w, 14, 1, false, 0, Math.PI); add(g, geo, M.TrackSteel, [x, cy, z], [a, 0, Math.PI / 2]); }
  // the teeth of the running surface
  const teeth = Math.max(4, Math.round(L / 0.32));
  for (let i = 0; i < teeth; i++) { const z = z0 + ((i + 0.5) * L) / teeth; add(g, new THREE.BoxGeometry(w * 1.04, t * 0.6, 0.12), M.TrackSteel, [x, cy + R + t * 0.5, z]); }
  parent.add(g); return g;
}
function gun(parent, { y, z, len, r0, r1, extra }) {
  const G = new THREE.Group(); G.name = 'Gun'; G.position.set(0, y, z);
  cyl(r0, r0 * 1.05, len * 0.45, 0, 0, len * 0.225, M.Paint_dark, G, [Math.PI / 2, 0, 0], 14);
  cyl(r1, r0 * 0.8, len * 0.6, 0, 0, len * 0.7, M.GunMetal, G, [Math.PI / 2, 0, 0], 14);
  if (extra) extra(G, len);
  const Mz = new THREE.Group(); Mz.name = 'Muzzle'; Mz.position.set(0, 0, len); G.add(Mz);
  parent.add(G); return G;
}
function turret(parent, { y, z }) { const T = new THREE.Group(); T.name = 'Turret'; T.position.set(0, y, z); parent.add(T); return T; }
/** a ring of stowage boxes, the usual clutter on a modern turret */
function stowage(T, { x, y, z, n = 3, w = 0.5, h = 0.3, d = 0.25 }) { for (const s of [1, -1]) for (let i = 0; i < n; i++) box(d, h, w, s * x, y, z + (i - (n - 1) / 2) * (w + 0.06), M.Paint_dark, T); }
function hatches(T, { y, a = [-0.5, 0], b = [0.5, 0], r = 0.32 }) { for (const [x, z] of [a, b]) { cyl(r, r, 0.12, x, y, z, M.Paint_dark, T, [0, 0, 0], 14); cyl(r * 0.8, r * 0.8, 0.1, x, y + 0.1, z, M.Steel, T, [0, 0, 0], 10); } }
function mg(T, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); box(0.14, 0.2, 0.6, 0, 0.16, 0, M.GunMetal, g); cyl(0.03, 0.03, 0.9, 0, 0.16, 0.6, M.GunMetal, g, [Math.PI / 2, 0, 0], 8); cyl(0.06, 0.06, 0.3, 0, 0, 0, M.Steel, g, [0, 0, 0], 8); T.add(g); return g; }
function lights(H, { y, z, x }) { for (const s of [1, -1]) { cyl(0.11, 0.11, 0.1, s * x, y, z, M.Light, H, [Math.PI / 2, 0, 0], 10); cyl(0.06, 0.06, 0.08, s * x, y, z - 0.2, M.Red, H, [Math.PI / 2, 0, 0], 8); } }

// --- the vehicles --------------------------------------------------------------------------------------------------------------------
function abrams() {
  const o = new THREE.Group(); o.name = 'abrams'; const H = hull(); o.add(H);
  // hull: long, low, a sharply sloped glacis
  add(H, slopeBox(2.2, 0.85, 6.4, 0.55), M.Paint_hull, [0, 0.55, -0.2]);
  box(3.66, 0.55, 7.6, 0, 1.02, -0.1, M.Paint_hull, H);
  add(H, wedge(3.5, 2.6, 0.4, 1.6), M.Paint_hull, [0, 1.3, 4.1], [-0.22, 0, 0]);
  box(3.3, 0.5, 2.2, 0, 1.55, -2.6, M.Paint_dark, H); // engine deck
  for (let i = 0; i < 6; i++) box(2.6, 0.06, 0.16, 0, 1.82, -3.5 + i * 0.36, M.Dark, H);
  for (const s of [1, -1]) { box(0.5, 0.75, 7.4, s * 1.72, 0.95, -0.1, M.Paint_hull, H); for (let i = 0; i < 7; i++) box(0.12, 0.5, 0.7, s * 1.99, 0.9, 3.1 - i * 1.05, M.Paint_dark, H); } // skirts
  lights(H, { y: 1.2, z: 4.0, x: 1.5 });
  wheels(H, { n: 7, r: 0.42, w: 0.34, x: 1.55, y: 0.44, z0: -2.9, z1: 3.2 });
  belt(H, { x: 1.55, y: 0.46, r: 0.5, z0: -3.3, z1: 3.6, w: 0.5 });
  const T = turret(o, { y: 1.32, z: 0.5 });
  // the big slab-sided turret with its bustle
  add(T, wedge(2.5, 1.6, 0.72, 2.3), M.Paint_turret, [0, 0.4, 1.35]);
  box(3.3, 0.85, 3.0, 0, 0.42, -0.4, M.Paint_turret, T);
  box(3.0, 0.7, 1.5, 0, 0.42, -2.4, M.Paint_dark, T); stowage(T, { x: 1.72, y: 0.5, z: -0.3, n: 4, w: 0.55, h: 0.5, d: 0.22 });
  box(1.5, 0.16, 0.9, 0.55, 0.92, 0.2, M.Paint_dark, T); box(0.9, 0.2, 0.6, -0.7, 0.95, 0.5, M.Paint_dark, T); // sights
  hatches(T, { y: 0.9, a: [-0.75, -0.5], b: [0.75, -0.5], r: 0.34 }); mg(T, 0.8, 1.02, -0.4); mg(T, -0.5, 1.0, -0.9);
  cyl(0.03, 0.02, 0.95, -1.2, 1.35, -2.6, M.Dark, T, [0, 0, 0], 6); cyl(0.03, 0.02, 0.7, 1.2, 1.25, -2.6, M.Dark, T, [0, 0, 0], 6);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) cyl(0.07, 0.07, 0.4, s * 1.5, 0.5, 1.0 - i * 0.22, M.Dark, T, [0.9, s * 0.5, 0], 6);
  gun(T, { y: 0.42, z: 2.3, len: 4.6, r0: 0.16, r1: 0.11, extra: (G, len) => { cyl(0.17, 0.17, 0.9, 0, 0, len * 0.5, M.Paint_dark, G, [Math.PI / 2, 0, 0], 12); } });
  return o;
}
function t90() {
  const o = new THREE.Group(); o.name = 't90'; const H = hull(); o.add(H);
  add(H, slopeBox(2.1, 0.7, 6.3, 0.42), M.Paint_hull, [0, 0.5, -0.1]);
  box(3.46, 0.5, 6.6, 0, 0.95, -0.2, M.Paint_hull, H);
  box(2.9, 0.45, 2.0, 0, 1.35, -2.4, M.Paint_dark, H);
  add(H, wedge(3.2, 2.2, 0.34, 1.4), M.Paint_hull, [0, 1.2, 3.6], [-0.25, 0, 0]);
  for (const s of [1, -1]) { box(0.42, 0.62, 6.2, s * 1.62, 0.85, -0.2, M.Paint_hull, H); for (let i = 0; i < 8; i++) box(0.1, 0.3, 0.62, s * 1.86, 1.1, 3.0 - i * 0.82, M.Paint_dark, H); }
  lights(H, { y: 1.05, z: 3.6, x: 1.35 });
  wheels(H, { n: 6, r: 0.4, w: 0.3, x: 1.5, y: 0.42, z0: -2.6, z1: 2.9 });
  belt(H, { x: 1.5, y: 0.44, r: 0.48, z0: -3.0, z1: 3.3, w: 0.46 });
  const T = turret(o, { y: 1.2, z: 0.3 });
  // low rounded cast turret with a brow of ERA and the dazzlers
  add(T, new THREE.CylinderGeometry(1.25, 1.45, 0.62, 14), M.Paint_turret, [0, 0.31, 0], [0, 0.22, 0], [1.12, 1, 1.25]);
  add(T, new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.Paint_turret, [0, 0.6, -0.1], [0, 0, 0], [1.1, 0.45, 1.2]);
  for (const s of [1, -1]) { add(T, wedge(0.9, 0.5, 0.5, 1.0), M.Paint_turret, [s * 0.95, 0.36, 0.95]); for (let i = 0; i < 4; i++) box(0.34, 0.26, 0.16, s * (0.5 + i * 0.28), 0.5, 1.25 - i * 0.14, M.Paint_dark, T); cyl(0.17, 0.2, 0.3, s * 1.2, 0.66, 1.0, M.Light, T, [Math.PI / 2, 0, 0], 10); }
  box(1.4, 0.4, 1.2, 0, 0.5, -1.9, M.Paint_dark, T); stowage(T, { x: 1.45, y: 0.5, z: -1.6, n: 2, w: 0.5, h: 0.4, d: 0.2 });
  hatches(T, { y: 0.86, a: [-0.6, -0.2], b: [0.6, -0.3], r: 0.3 }); mg(T, 0.65, 0.98, -0.2);
  gun(T, { y: 0.36, z: 1.5, len: 4.4, r0: 0.15, r1: 0.1, extra: (G, len) => { cyl(0.16, 0.16, 0.6, 0, 0, len * 0.42, M.Paint_dark, G, [Math.PI / 2, 0, 0], 12); } });
  return o;
}
function bradley() {
  const o = new THREE.Group(); o.name = 'bradley'; const H = hull(); o.add(H);
  box(2.9, 0.9, 5.6, 0, 0.95, -0.2, M.Paint_hull, H);
  add(H, wedge(2.9, 2.4, 0.5, 1.4), M.Paint_hull, [0, 1.45, 3.0], [-0.35, 0, 0]);
  add(H, wedge(2.9, 2.9, 0.5, 1.0), M.Paint_hull, [0, 1.45, -3.1]);
  box(2.7, 0.1, 4.4, 0, 1.45, -0.4, M.Paint_dark, H);
  for (const s of [1, -1]) { box(0.24, 0.7, 5.4, s * 1.5, 0.9, -0.2, M.Paint_hull, H); box(0.1, 0.9, 0.1, s * 1.46, 1.9, 2.2, M.Dark, H); box(0.1, 0.9, 0.1, s * 1.46, 1.9, 1.4, M.Dark, H); box(0.12, 0.5, 0.9, s * 1.46, 1.9, 1.8, M.Paint_dark, H); } // TOW boxes
  lights(H, { y: 1.5, z: 3.5, x: 1.1 });
  wheels(H, { n: 6, r: 0.36, w: 0.28, x: 1.32, y: 0.4, z0: -2.4, z1: 2.5 });
  belt(H, { x: 1.32, y: 0.42, r: 0.44, z0: -2.8, z1: 2.9, w: 0.42 });
  const T = turret(o, { y: 1.5, z: 0.9 });
  box(1.8, 0.72, 1.9, 0, 0.36, 0, M.Paint_turret, T);
  add(T, wedge(1.8, 1.2, 0.5, 0.7), M.Paint_turret, [0, 0.36, 1.1]);
  box(0.5, 0.3, 0.7, 0.5, 0.85, 0.3, M.Paint_dark, T); cyl(0.3, 0.3, 0.14, -0.4, 0.78, -0.2, M.Paint_dark, T, [0, 0, 0], 12);
  box(0.34, 0.3, 1.1, -0.95, 0.5, 0.4, M.Paint_dark, T); box(0.34, 0.3, 1.1, 0.95, 0.5, 0.4, M.Paint_dark, T); // missile rails
  gun(T, { y: 0.42, z: 1.4, len: 2.3, r0: 0.11, r1: 0.07 });
  return o;
}
function m113() {
  const o = new THREE.Group(); o.name = 'm113'; const H = hull(); o.add(H);
  add(H, slopeBox(2.7, 1.25, 4.9, 0.5), M.Paint_hull, [0, 0.45, -0.2]);
  add(H, wedge(2.7, 2.2, 0.5, 1.0), M.Paint_hull, [0, 0.45, 2.6], [-0.5, 0, 0]);
  box(2.3, 0.12, 3.6, 0, 1.75, -0.5, M.Paint_dark, H);
  box(1.2, 0.7, 0.12, 0, 1.15, -2.72, M.Paint_dark, H); // rear ramp
  for (const s of [1, -1]) { box(0.2, 0.5, 4.8, s * 1.42, 0.72, -0.2, M.Paint_hull, H); for (let i = 0; i < 3; i++) box(0.08, 0.4, 0.9, s * 1.55, 0.72, 1.5 - i * 1.6, M.Paint_dark, H); }
  lights(H, { y: 1.35, z: 3.0, x: 1.05 });
  wheels(H, { n: 5, r: 0.34, w: 0.28, x: 1.3, y: 0.4, z0: -1.9, z1: 2.0 });
  belt(H, { x: 1.3, y: 0.42, r: 0.42, z0: -2.3, z1: 2.4, w: 0.4 });
  const T = turret(o, { y: 1.78, z: 0.8 });
  cyl(0.55, 0.6, 0.4, 0, 0.2, 0, M.Paint_turret, T, [0, 0, 0], 14);
  box(0.5, 0.28, 0.5, 0.1, 0.5, 0.2, M.Paint_dark, T);
  gun(T, { y: 0.5, z: 0.4, len: 1.3, r0: 0.07, r1: 0.045 });
  return o;
}
function btr80() {
  const o = new THREE.Group(); o.name = 'btr80'; const H = hull(); o.add(H);
  add(H, slopeBox(2.5, 1.05, 6.4, 0.5), M.Paint_hull, [0, 0.62, -0.2]);
  add(H, wedge(2.5, 1.8, 0.45, 1.5), M.Paint_hull, [0, 0.62, 3.1], [-0.42, 0, 0]);
  add(H, wedge(2.5, 2.0, 0.45, 1.2), M.Paint_hull, [0, 0.62, -3.1]);
  box(2.1, 0.1, 3.6, 0, 1.7, -0.4, M.Paint_dark, H);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) add(H, new THREE.TorusGeometry(0.3, 0.1, 6, 10, Math.PI), M.Paint_dark, [s * 1.28, 0.72, 2.4 - i * 1.6], [0, s * Math.PI / 2, 0]);
  lights(H, { y: 1.3, z: 3.5, x: 1.0 });
  wheels(H, { n: 4, r: 0.58, w: 0.42, x: 1.3, y: 0.6, z0: -2.4, z1: 2.4, sprocket: false });
  const T = turret(o, { y: 1.72, z: 0.8 });
  add(T, new THREE.CylinderGeometry(0.7, 0.8, 0.5, 12), M.Paint_turret, [0, 0.25, 0]);
  box(0.4, 0.3, 0.6, 0, 0.4, 0.6, M.Paint_dark, T);
  gun(T, { y: 0.34, z: 0.9, len: 1.8, r0: 0.09, r1: 0.055, extra: (G) => { cyl(0.07, 0.07, 1.1, 0.26, 0.04, 0.75, M.GunMetal, G, [Math.PI / 2, 0, 0], 8); } });
  return o;
}
function humvee() {
  const o = new THREE.Group(); o.name = 'humvee'; const H = hull(); o.add(H);
  box(2.1, 0.7, 4.6, 0, 0.95, 0, M.Paint_hull, H);
  add(H, wedge(2.0, 1.9, 0.34, 1.3), M.Paint_hull, [0, 1.3, 1.5], [-0.12, 0, 0]); // hood
  box(1.95, 0.62, 2.1, 0, 1.6, -0.5, M.Paint_hull, H); // cab
  add(H, new THREE.BoxGeometry(1.9, 0.6, 0.1), M.Glass, [0, 1.72, 0.58], [-0.42, 0, 0]);
  for (const s of [1, -1]) { box(0.06, 0.5, 0.9, s * 0.99, 1.72, 0.05, M.Glass, H); box(0.06, 0.5, 0.7, s * 0.99, 1.72, -1.0, M.Glass, H); box(0.2, 0.24, 4.4, s * 1.06, 0.68, 0, M.Paint_dark, H); }
  box(2.16, 0.2, 0.2, 0, 0.9, 2.36, M.Paint_dark, H); box(1.4, 0.4, 0.08, 0, 1.15, 2.32, M.Dark, H);
  box(1.9, 0.5, 1.5, 0, 1.5, -1.9, M.Canvas, H);
  lights(H, { y: 1.2, z: 2.36, x: 0.78 });
  wheels(H, { n: 2, r: 0.46, w: 0.34, x: 1.02, y: 0.48, z0: -1.6, z1: 1.6, sprocket: false });
  const T = turret(o, { y: 1.92, z: -0.3 });
  cyl(0.42, 0.46, 0.3, 0, 0.15, 0, M.Paint_dark, T, [0, 0, 0], 12);
  box(0.9, 0.3, 0.06, 0, 0.42, 0.42, M.Steel, T); box(0.06, 0.3, 0.8, 0.46, 0.42, 0, M.Steel, T); box(0.06, 0.3, 0.8, -0.46, 0.42, 0, M.Steel, T);
  gun(T, { y: 0.42, z: 0.3, len: 1.2, r0: 0.07, r1: 0.045 });
  return o;
}
function grad() {
  const o = new THREE.Group(); o.name = 'grad'; const H = hull(); o.add(H);
  // a 6×6 truck with a bank of 40 tubes on the back
  box(2.4, 0.5, 6.9, 0, 1.0, -0.2, M.Steel, H);
  box(2.4, 1.35, 2.2, 0, 1.95, 2.2, M.Paint_hull, H); // cab
  add(H, new THREE.BoxGeometry(2.2, 0.7, 0.1), M.Glass, [0, 2.2, 3.32], [-0.15, 0, 0]);
  for (const s of [1, -1]) { box(0.06, 0.6, 1.0, s * 1.22, 2.2, 2.3, M.Glass, H); box(0.34, 0.24, 3.2, s * 1.2, 1.22, -0.9, M.Paint_dark, H); box(0.5, 0.6, 0.06, s * 1.35, 2.3, 3.0, M.Steel, H); }
  box(2.5, 0.24, 0.3, 0, 1.15, 3.4, M.Dark, H); box(1.6, 0.6, 0.08, 0, 1.7, 3.32, M.Dark, H);
  box(2.3, 0.16, 4.3, 0, 1.34, -1.4, M.Wood, H);
  lights(H, { y: 1.5, z: 3.45, x: 0.95 });
  wheels(H, { n: 3, r: 0.6, w: 0.42, x: 1.16, y: 0.62, z0: -2.5, z1: 2.2, sprocket: false });
  const T = turret(o, { y: 1.42, z: -1.5 });
  // turntable, then the pack: 10 × 4 tubes
  cyl(0.9, 1.0, 0.2, 0, 0.1, 0, M.Steel, T, [0, 0, 0], 16);
  const pack = new THREE.Group(); pack.position.set(0, 1.25, 0.2); pack.rotation.x = -0.2; T.add(pack);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) cyl(0.075, 0.075, 3.0, (c - 4.5) * 0.19, (r - 1.5) * 0.19, 0, M.Paint_turret, pack, [Math.PI / 2, 0, 0], 8);
  box(2.0, 0.9, 0.12, 0, 0, -1.55, M.Paint_dark, pack); box(2.0, 0.9, 0.12, 0, 0, 1.55, M.Paint_dark, pack);
  for (const s of [1, -1]) { box(0.12, 0.8, 1.0, s * 0.7, 0.5, -0.3, M.Steel, T); cyl(0.1, 0.1, 1.1, s * 0.5, 0.75, -0.6, M.GunMetal, T, [0.3, 0, 0], 8); }
  const G = new THREE.Group(); G.name = 'Gun'; G.position.set(0, 1.25, 1.7); G.rotation.x = -0.2; T.add(G);
  const Mz = new THREE.Group(); Mz.name = 'Muzzle'; Mz.position.set(0, 0, 1.4); G.add(Mz);
  return o;
}
function spg() {
  // a 6×6 technical pickup with a recoilless gun on the bed: the commonest machine of every desert war
  const o = new THREE.Group(); o.name = 'technical'; const H = hull(); o.add(H);
  box(1.9, 0.55, 5.0, 0, 0.9, 0, M.Paint_hull, H);
  add(H, wedge(1.8, 1.7, 0.3, 1.4), M.Paint_hull, [0, 1.18, 1.8], [-0.1, 0, 0]);
  box(1.8, 0.72, 1.6, 0, 1.55, 0.5, M.Paint_hull, H);
  add(H, new THREE.BoxGeometry(1.7, 0.6, 0.1), M.Glass, [0, 1.66, 1.32], [-0.35, 0, 0]);
  for (const s of [1, -1]) box(0.06, 0.5, 1.0, s * 0.91, 1.66, 0.5, M.Glass, H);
  box(1.8, 0.14, 2.5, 0, 1.2, -1.5, M.Paint_dark, H);
  for (const s of [1, -1]) box(0.1, 0.42, 2.5, s * 0.88, 1.42, -1.5, M.Paint_hull, H);
  box(1.9, 0.44, 0.1, 0, 1.44, -2.75, M.Paint_hull, H); box(1.96, 0.2, 0.16, 0, 0.86, 2.55, M.Dark, H);
  lights(H, { y: 1.22, z: 2.5, x: 0.7 });
  wheels(H, { n: 2, r: 0.48, w: 0.32, x: 0.98, y: 0.5, z0: -1.7, z1: 1.6, sprocket: false });
  const T = turret(o, { y: 1.28, z: -1.5 });
  cyl(0.5, 0.55, 0.16, 0, 0.08, 0, M.Steel, T, [0, 0, 0], 14); box(0.5, 0.4, 0.4, 0, 0.3, 0, M.Paint_dark, T);
  gun(T, { y: 0.5, z: 0.2, len: 2.2, r0: 0.14, r1: 0.1, extra: (G, len) => { cyl(0.2, 0.16, 0.5, 0, 0, -0.1, M.GunMetal, G, [Math.PI / 2, 0, 0], 12); cyl(0.22, 0.22, 0.1, 0, 0, len * 0.62, M.Paint_dark, G, [Math.PI / 2, 0, 0], 12); } });
  return o;
}
function aaGun() {
  // a towed twin 23 mm anti-aircraft gun: the "شيلكا" barrel on a two-wheel carriage
  const o = new THREE.Group(); o.name = 'aa23'; const H = hull(); o.add(H);
  for (const s of [1, -1]) { box(0.12, 0.14, 2.6, s * 0.9, 0.5, -0.6, M.Paint_hull, H, [0, s * 0.28, 0]); cyl(0.5, 0.5, 0.22, s * 1.05, 0.5, 0.5, M.Rubber, H, [0, 0, Math.PI / 2], 18); cyl(0.22, 0.22, 0.26, s * 1.05, 0.5, 0.5, M.Steel, H, [0, 0, Math.PI / 2], 10); }
  box(2.0, 0.16, 0.5, 0, 0.62, 0.5, M.Steel, H); cyl(0.5, 0.6, 0.2, 0, 0.78, 0.3, M.Steel, H, [0, 0, 0], 16);
  for (const s of [1, -1]) add(H, new THREE.BoxGeometry(0.9, 0.7, 0.05), M.Paint_hull, [s * 0.5, 1.5, 1.0], [0, s * 0.3, 0]);
  const T = turret(o, { y: 0.88, z: 0.3 });
  cyl(0.42, 0.42, 0.14, 0, 0.07, 0, M.Paint_dark, T, [0, 0, 0], 14);
  box(1.5, 0.7, 0.9, 0, 0.6, 0, M.Paint_turret, T); box(0.5, 0.5, 0.6, -0.9, 0.4, -0.1, M.Paint_dark, T); box(0.5, 0.5, 0.6, 0.9, 0.4, -0.1, M.Paint_dark, T); // ammo boxes
  box(1.7, 0.5, 0.06, 0, 1.1, 0.5, M.Paint_turret, T);
  const G = new THREE.Group(); G.name = 'Gun'; G.position.set(0, 0.95, 0.4); T.add(G);
  for (const s of [1, -1]) { cyl(0.06, 0.07, 2.4, s * 0.22, 0, 1.2, M.GunMetal, G, [Math.PI / 2, 0, 0], 10); cyl(0.11, 0.11, 0.5, s * 0.22, 0, 0.2, M.Paint_dark, G, [Math.PI / 2, 0, 0], 10); cyl(0.09, 0.09, 0.18, s * 0.22, 0, 2.3, M.GunMetal, G, [Math.PI / 2, 0, 0], 10); }
  const Mz = new THREE.Group(); Mz.name = 'Muzzle'; Mz.position.set(0, 0, 2.45); G.add(Mz);
  return o;
}

// --- export -----------------------------------------------------------------------------------------------------------------------
const LIST = [
  { id: 'abrams', make: abrams, kind: 'vehicles', name: 'دبابة أبرامز M1', drive: 'tracked', mass: 62000, speed: 18, weapon: 'cannon', length: 9.3, size: [9.3, 4.0, 2.9], wheels: 14 },
  { id: 't90', make: t90, kind: 'vehicles', name: 'دبابة T-90', drive: 'tracked', mass: 46500, speed: 17, weapon: 'cannon', length: 9.0, size: [9.0, 3.8, 2.6], wheels: 12 },
  { id: 'bradley', make: bradley, kind: 'vehicles', name: 'عربة قتال برادلي M2', drive: 'tracked', mass: 30000, speed: 16, weapon: 'autocannon', length: 7.2, size: [7.2, 3.2, 3.0], wheels: 12 },
  { id: 'm113', make: m113, kind: 'vehicles', name: 'ناقلة جند مدرعة M113', drive: 'tracked', mass: 12500, speed: 15, weapon: 'hmg', length: 5.4, size: [5.4, 2.9, 2.5], wheels: 10 },
  { id: 'btr80', make: btr80, kind: 'vehicles', name: 'مدرعة BTR-80', drive: 'wheeled', mass: 13600, speed: 24, weapon: 'autocannon', length: 7.5, size: [7.5, 2.9, 2.6], wheels: 8 },
  { id: 'humvee', make: humvee, kind: 'vehicles', name: 'همفي عسكرية', drive: 'wheeled', mass: 3800, speed: 30, weapon: 'hmg', length: 5.0, size: [5.0, 2.3, 2.2], wheels: 4 },
  { id: 'grad', make: grad, kind: 'vehicles', name: 'راجمة BM-21 غراد', drive: 'wheeled', mass: 13700, speed: 22, weapon: 'rocket', length: 8.2, size: [8.2, 2.7, 3.2], wheels: 6 },
  { id: 'technical', make: spg, kind: 'vehicles', name: 'بيكوب مسلح (تقني)', drive: 'wheeled', mass: 2400, speed: 28, weapon: 'cannon', length: 5.3, size: [5.3, 2.2, 2.2], wheels: 4 },
  { id: 'aa23', make: aaGun, kind: 'vehicles', name: 'مدفع مضاد للطائرات 23 مم', drive: 'static', mass: 950, speed: 0, weapon: 'autocannon', length: 3.4, size: [3.4, 2.4, 1.9], wheels: 0 },
];

const credit = { title: 'نموذج مولَّد برمجياً في الاستوديو', author: 'Scenario Studio', license: 'MIT', url: '' };
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const v of LIST) {
  const root = v.make(); root.updateMatrixWorld(true);
  // stand it on the ground and put the middle of the hull (not of the gun) over the origin
  let b = new THREE.Box3().setFromObject(root);
  root.children.forEach((c) => { c.position.y -= b.min.y; });
  root.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(root); const size = b.getSize(new THREE.Vector3());
  const buf = await new Promise((ok, no) => new GLTFExporter().parse(root, ok, no, { binary: true, onlyVisible: true }));
  const file = path.join(out, v.kind, v.id + '.glb'); fs.writeFileSync(file, Buffer.from(buf));
  const doc = await io.read(file);
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  let tris = 0; root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  console.log(v.id.padEnd(10), 'tris', Math.round(tris), 'size', size.toArray().map((x) => +x.toFixed(2)), 'min y', b.min.y.toFixed(3), 'bytes', fs.statSync(file).size);
}
fs.writeFileSync(path.join(here, 'catalog-modern.json'), JSON.stringify(LIST.map((v) => ({ id: v.id, kind: v.kind, name: v.name, file: v.kind + '/' + v.id + '.glb', drive: v.drive, mass: v.mass, speed: v.speed, ...(v.weapon ? { weapon: v.weapon } : {}), paint: true, length: v.length, ...(v.wheels ? { wheels: v.wheels } : {}), size: v.size, credit })), null, 1));
