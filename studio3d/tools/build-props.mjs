// Models the buildings and street furniture the ready-made places are built from (three.js primitives, no textures).
// Everything faces +Z, stands on y = 0, and its painted materials are called Paint_… so that the studio can colour them.
// Usage: node tools/build-props.mjs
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
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((a) => { this.result = a; this.onloadend && this.onloadend(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((a) => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(a).toString('base64'); this.onloadend && this.onloadend(); }); }
};
const mat = (name, hex, rough = 0.9, metal = 0) => new THREE.MeshStandardMaterial({ name, color: hex, roughness: rough, metalness: metal });
const M = {
  wall: mat('Paint_wall', 0xb8a689), wall2: mat('Paint_wall2', 0xa8967b), wall3: mat('Paint_wall3', 0x9c8b73),
  concrete: mat('Concrete', 0x9a978d), dark: mat('Dark', 0x1a1917), glass: mat('Glass', 0x141a20, 0.15, 0.6),
  rust: mat('Rust', 0x5a3a28, 0.95, 0.2), steel: mat('Steel', 0x55585a, 0.6, 0.6), burnt: mat('Paint_burnt', 0x2c2723, 1),
  rubble: mat('Rubble', 0x6f6a60), wood: mat('Wood', 0x4d3a28), lamp: mat('Light', 0xe6e0cc, 0.4), sand: mat('Sand', 0xbba87f),
  tank: mat('Paint_tank', 0x8b8f7c, 0.6, 0.3), roof: mat('Roof', 0x6a5f52), door: mat('Door', 0x3a2e22),
};
const add = (p, g, m, pos = [0, 0, 0], r = [0, 0, 0]) => { const x = new THREE.Mesh(g, m); x.position.set(...pos); x.rotation.set(...r); x.name = m.name; p.add(x); return x; };
const box = (p, w, h, d, x, y, z, m, r) => add(p, new THREE.BoxGeometry(w, h, d), m, [x, y, z], r);
const cyl = (p, r1, r2, h, x, y, z, m, rot = [0, 0, 0], seg = 12) => add(p, new THREE.CylinderGeometry(r1, r2, h, seg), m, [x, y, z], rot);
/** windows on the faces of a block: cols × rows, on all four sides */
function windows(p, w, h, d, { cols = 3, rows = 2, y0 = 1.6, m = M.glass, side = true }) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * (w / (cols + 0.6)), y = y0 + r * (h - y0 - 0.6) / Math.max(rows - 1, 1);
    for (const s of [1, -1]) box(p, 1.0, 1.15, 0.12, x, y, s * (d / 2 + 0.02), m);
  }
  if (!side) return;
  const sc = Math.max(2, Math.round(d / 3.2));
  for (let r = 0; r < rows; r++) for (let c = 0; c < sc; c++) {
    const z = (c - (sc - 1) / 2) * (d / (sc + 0.6)), y = y0 + r * (h - y0 - 0.6) / Math.max(rows - 1, 1);
    for (const s of [1, -1]) box(p, 0.12, 1.15, 1.0, s * (w / 2 + 0.02), y, z, m);
  }
}
function parapet(p, w, d, h, m = M.concrete, t = 0.28) { box(p, w + t * 2, t, t, 0, h, d / 2, m); box(p, w + t * 2, t, t, 0, h, -d / 2, m); box(p, t, t, d, w / 2, h, 0, m); box(p, t, t, d, -w / 2, h, 0, m); }

function buildingA() { // a two-storey house of mud brick, flat roof, the commonest building of a Yemeni village
  const g = new THREE.Group(); g.name = 'building_a';
  box(g, 8, 6.4, 7, 0, 3.2, 0, M.wall); parapet(g, 8, 7, 6.5, M.wall2, 0.5);
  windows(g, 8, 6.4, 7, { cols: 2, rows: 2, y0: 1.7 });
  box(g, 1.1, 2.1, 0.14, -2.2, 1.05, 3.55, M.door); box(g, 2.2, 0.18, 1.2, -2.2, 2.2, 4.0, M.wall2); // door and its shade
  box(g, 1.6, 1.0, 1.4, 2.4, 6.9, -1.6, M.wall2); box(g, 1.0, 0.7, 0.1, 2.4, 6.9, -0.86, M.dark); // stair hut
  for (let i = 0; i < 5; i++) box(g, 0.5, 0.5, 0.35, -3.2 + i * 1.6, 6.75, 3.3, M.wall2); // crenellation
  return g;
}
function buildingB() { // a four-storey concrete block of a town, balconies and a shop on the ground floor
  const g = new THREE.Group(); g.name = 'building_b';
  box(g, 11, 13, 9, 0, 6.5, 0, M.wall3); parapet(g, 11, 9, 13.1, M.concrete, 0.3);
  windows(g, 11, 13, 9, { cols: 3, rows: 4, y0: 2.6 });
  for (let f = 0; f < 3; f++) { box(g, 3.4, 0.16, 1.3, -3.0, 3.6 + f * 3.1, 5.1, M.concrete); box(g, 3.4, 1.0, 0.12, -3.0, 4.2 + f * 3.1, 5.7, M.steel); }
  box(g, 4.2, 2.4, 0.2, 2.2, 1.2, 4.6, M.dark); box(g, 4.6, 0.4, 1.0, 2.2, 2.6, 4.9, M.rust); // shop front
  box(g, 2.0, 1.6, 2.0, 3.4, 13.8, -2.4, M.concrete); cyl(g, 0.8, 0.8, 1.6, -3.2, 13.9, 2.2, M.steel); // roof tank and hut
  return g;
}
function buildingC() { // a low workshop with a corrugated roof and a yard wall
  const g = new THREE.Group(); g.name = 'building_c';
  box(g, 12, 4.4, 8, 0, 2.2, 0, M.wall2);
  add(g, new THREE.BoxGeometry(12.6, 0.22, 8.6), M.rust, [0, 4.6, 0], [0.06, 0, 0]);
  for (let i = 0; i < 8; i++) box(g, 0.5, 0.14, 8.6, -5.4 + i * 1.55, 4.72, 0, M.steel, [0.06, 0, 0]);
  box(g, 5.0, 3.4, 0.2, 0, 1.7, 4.05, M.dark); box(g, 0.9, 2.0, 0.16, -4.4, 1.0, 4.05, M.door);
  box(g, 1.2, 1.2, 1.2, 4.6, 5.3, -2.6, M.concrete); // chimney box
  return g;
}
function buildingBurnt() { // the same block after the war: holes instead of windows, a fallen corner
  const g = new THREE.Group(); g.name = 'building_burnt';
  box(g, 10, 11, 9, 0, 5.5, 0, M.burnt);
  box(g, 3.4, 3.0, 0.4, -2.6, 8.6, 4.5, M.dark); box(g, 2.6, 2.4, 0.4, 2.2, 5.0, 4.5, M.dark); box(g, 0.4, 2.6, 2.4, 5.0, 6.4, -1.4, M.dark);
  windows(g, 10, 11, 9, { cols: 3, rows: 3, y0: 2.4, m: M.dark });
  box(g, 4.0, 3.4, 3.0, 3.2, 1.4, 3.4, M.rubble, [0.1, 0.2, 0.14]); box(g, 2.6, 1.6, 2.4, -4.2, 0.7, 4.2, M.rubble, [0.14, 0.4, 0.06]);
  for (let i = 0; i < 7; i++) box(g, 1.2 + (i % 3) * 0.5, 0.5 + (i % 2) * 0.4, 1.0, -5 + i * 1.7, 11.1, -3 + (i % 3) * 2.4, M.rubble, [0.1 * i, 0.3 * i, 0.08 * i]);
  box(g, 9.6, 0.5, 4.0, 0, 11.2, -2.5, M.rubble, [0.16, 0, 0]);
  return g;
}
function rubble() {
  const g = new THREE.Group(); g.name = 'rubble'; const R = (a, b, c) => { let x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.6 + R(i, 1, 0) * 2.4, s = 0.5 + R(i, 2, 0) * 1.1; box(g, s, s * 0.6, s * 0.8, Math.cos(a) * r, s * 0.3, Math.sin(a) * r, i % 3 ? M.rubble : M.burnt, [R(i, 3, 0) * 0.5, R(i, 4, 0) * 6, R(i, 5, 0) * 0.5]); }
  return g;
}
function wall() { // a length of mud-brick wall with a broken end
  const g = new THREE.Group(); g.name = 'wall';
  box(g, 6, 2.6, 0.5, 0, 1.3, 0, M.wall); box(g, 2.0, 1.6, 0.5, 3.4, 0.8, 0, M.wall, [0, 0, 0.12]);
  box(g, 6.2, 0.2, 0.66, 0, 2.68, 0, M.wall2);
  return g;
}
function streetlight() {
  const g = new THREE.Group(); g.name = 'streetlight';
  cyl(g, 0.16, 0.22, 6.4, 0, 3.2, 0, M.steel); box(g, 0.9, 0.16, 0.16, 0.45, 6.4, 0, M.steel);
  box(g, 1.1, 0.22, 0.5, 1.1, 6.3, 0, M.steel); box(g, 0.8, 0.1, 0.34, 1.1, 6.16, 0, M.lamp);
  box(g, 0.6, 0.3, 0.6, 0, 0.15, 0, M.concrete);
  return g;
}
function fuelTank() {
  const g = new THREE.Group(); g.name = 'fuel_tank';
  for (const x of [-3.4, 3.4]) box(g, 0.4, 1.0, 3.0, x, 0.5, 0, M.concrete);
  cyl(g, 1.5, 1.5, 8.0, 0, 2.4, 0, M.tank, [0, 0, Math.PI / 2], 16);
  box(g, 2.0, 0.3, 2.0, 0, 4.1, 0, M.steel); cyl(g, 0.3, 0.3, 1.2, 3.0, 2.4, 1.6, M.rust, [Math.PI / 2, 0, 0], 8);
  for (const x of [-2.0, 2.0]) cyl(g, 1.58, 1.58, 0.16, x, 2.4, 0, M.rust, [0, 0, Math.PI / 2], 16);
  return g;
}
function sandbagWall() { // a straight run of sandbags, the piece a trench is built from
  const g = new THREE.Group(); g.name = 'sandbag_wall';
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) box(g, 0.62, 0.28, 0.4, (i - 2.5) * 0.66 + (r % 2) * 0.33, 0.14 + r * 0.28, 0, M.sand, [0, 0, 0]);
  return g;
}

const LIST = [
  { id: 'building_a', make: buildingA, name: 'بيت ريفي (طابقان)', size: [8, 7, 6.4] },
  { id: 'building_b', make: buildingB, name: 'عمارة سكنية (٤ طوابق)', size: [11, 9, 13] },
  { id: 'building_c', make: buildingC, name: 'ورشة ومخزن', size: [12, 8.6, 4.8] },
  { id: 'building_burnt', make: buildingBurnt, name: 'مبنى مهدّم', size: [10, 9, 11.6] },
  { id: 'rubble', make: rubble, name: 'ركام أنقاض', size: [6, 6, 1.6] },
  { id: 'wall', make: wall, name: 'جدار طيني', size: [8.4, 0.7, 2.8] },
  { id: 'streetlight', make: streetlight, name: 'عمود إنارة', size: [2, 0.6, 6.6] },
  { id: 'fuel_tank', make: fuelTank, name: 'خزان وقود', size: [8.4, 3.4, 4.3] },
  { id: 'sandbag_wall', make: sandbagWall, name: 'سطر أكياس رمل', size: [4, 0.4, 1.2] },
];
const credit = { title: 'نموذج مولَّد برمجياً في الاستوديو', author: 'Scenario Studio', license: 'MIT', url: '' };
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const items = [];
for (const v of LIST) {
  const root = v.make(); root.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(root); root.children.forEach((c) => { c.position.y -= b.min.y; }); root.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(root);
  const buf = await new Promise((ok, no) => new GLTFExporter().parse(root, ok, no, { binary: true, onlyVisible: true }));
  const file = path.join(out, 'props', v.id + '.glb'); fs.writeFileSync(file, Buffer.from(buf));
  const doc = await io.read(file);
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  let tris = 0; root.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  const s = b.getSize(new THREE.Vector3());
  items.push({ id: v.id, kind: 'props', name: v.name, file: 'props/' + v.id + '.glb', credit, size: [+s.x.toFixed(1), +s.z.toFixed(1), +s.y.toFixed(1)] });
  console.log(v.id.padEnd(15), 'tris', Math.round(tris), 'size', s.toArray().map((x) => +x.toFixed(2)), 'bytes', fs.statSync(file).size);
}
fs.writeFileSync(path.join(here, 'catalog-props.json'), JSON.stringify(items, null, 1));
