// Builds the bundled content pack from freely licensed upstream repositories.
// usage: node tools/build-assets.mjs <dir with upstream clones> [only=<id,id>]
// Upstream clones expected (see ../README.md): aegis-protocol, rust-harbor-iron-rain, keelp2.github.io,
// models-realistic-by-civ-clone, rb (Microsoft-Rocketbox converted with rocketbox.py into rb-glb), dt (maplibre/demotiles)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, meshopt, textureCompress, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { items } from './catalog-source.mjs';

const SRC = path.resolve(process.argv[2]);
const only = process.argv.find((a) => a.startsWith('only='))?.slice(5).split(',');
const OUT = path.resolve(import.meta.dirname, '../../app/src/main/assets/studio3d/content');
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// Aegis "_hq" models store AO / edge wear / height in COLOR_0. Drawn as a colour it tints everything magenta;
// the studio reads it as surface data in its armour shader instead.
function surfaceData(doc) {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const c = p.getAttribute('COLOR_0');
    if (c) { p.setAttribute('COLOR_0', null); p.setAttribute('_SURF', c); }
  }
}
function dropVertexColors(doc) {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const s of ['COLOR_0', 'COLOR_1']) p.setAttribute(s, null);
}

// Separates road wheels that were merged into the hull so they can spin and follow the ground.
function splitWheels(doc, { min = 0.45, max = 1.7, tracked = false } = {}) {
  const root = doc.getRoot();
  if (root.listNodes().some((n) => /^Wheel_/.test(n.getName()))) return 0;
  const hull = root.listNodes().find((n) => n.getName() === 'Hull');
  if (!hull) return 0;
  const M = hull.getWorldMatrix();
  const tf = (v) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]];
  const prims = hull.getMesh().listPrimitives().map((p) => {
    const pos = p.getAttribute('POSITION'), n = pos.getCount(), P = [];
    for (let i = 0; i < n; i++) P.push(tf(pos.getElement(i, [])));
    const idx = p.getIndices() ? Array.from(p.getIndices().getArray()) : Array.from({ length: n }, (_, i) => i);
    return { p, P, idx, mat: p.getMaterial()?.getName() || '' };
  });
  const comps = [];
  for (const q of prims) {
    if (!/rubber|tyre|tire|wheel/i.test(q.mat)) continue;
    const key = new Map(), par = [], id = q.P.map((v) => {
      const k = v.map((x) => Math.round(x * 500)).join();
      if (!key.has(k)) { key.set(k, par.length); par.push(par.length); }
      return key.get(k);
    });
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < q.idx.length; i += 3) { const a = find(id[q.idx[i]]); par[find(id[q.idx[i + 1]])] = a; par[find(id[q.idx[i + 2]])] = a; }
    const box = new Map();
    q.P.forEach((v, i) => {
      const r = find(id[i]); let b = box.get(r);
      if (!b) box.set(r, b = { lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9] });
      for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], v[k]); b.hi[k] = Math.max(b.hi[k], v[k]); }
    });
    comps.push(...box.values());
  }
  let wheels = [];
  for (const b of comps) {
    const s = [0, 1, 2].map((k) => b.hi[k] - b.lo[k]), c = [0, 1, 2].map((k) => (b.hi[k] + b.lo[k]) / 2);
    if (s[1] < min || s[1] > max || Math.abs(s[1] / s[2] - 1) > 0.12 || s[0] > s[1] * 0.95) continue;
    if (b.lo[1] > (tracked ? 0.45 : 0.3) || Math.abs(c[0]) < 0.5) continue;
    const w = wheels.find((o) => Math.hypot(o.c[1] - c[1], o.c[2] - c[2]) < 0.2 && Math.sign(o.c[0]) === Math.sign(c[0]) && Math.abs(o.c[0] - c[0]) < 0.9);
    if (w) { w.lo = Math.min(w.lo, b.lo[0]); w.hi = Math.max(w.hi, b.hi[0]); if (s[1] / 2 > w.r) { w.r = s[1] / 2; w.c[1] = c[1]; w.c[2] = c[2]; } w.c[0] = (w.lo + w.hi) / 2; }
    else wheels.push({ c, r: s[1] / 2, lo: b.lo[0], hi: b.hi[0] });
  }
  if (wheels.length < 4 || wheels.length > 20) return 0;
  const buf = root.listBuffers()[0], scene = root.listScenes()[0];
  wheels.sort((a, b) => b.c[2] - a.c[2]);
  const n = { L: 0, R: 0 };
  for (const w of wheels) { const side = w.c[0] > 0 ? 'L' : 'R'; w.name = `Wheel_${++n[side]}${side}`; w.mesh = doc.createMesh(w.name); }
  for (const q of prims) {
    if (/track/i.test(q.mat)) continue;
    const keep = [], take = wheels.map(() => []);
    for (let i = 0; i < q.idx.length; i += 3) {
      const t = [q.idx[i], q.idx[i + 1], q.idx[i + 2]];
      const wi = wheels.findIndex((w) => t.every((v) => { const p = q.P[v]; return p[0] > w.lo - 0.1 && p[0] < w.hi + 0.1 && Math.hypot(p[1] - w.c[1], p[2] - w.c[2]) < w.r * 1.015; }));
      (wi < 0 ? keep : take[wi]).push(...t);
    }
    take.forEach((t, wi) => {
      if (!t.length) return;
      const w = wheels[wi], np = doc.createPrimitive().setMaterial(q.p.getMaterial());
      const map = new Map(), order = [];
      const ind = t.map((v) => { if (!map.has(v)) { map.set(v, order.length); order.push(v); } return map.get(v); });
      for (const sem of q.p.listSemantics()) {
        const a = q.p.getAttribute(sem), es = a.getElementSize(), arr = new Float32Array(order.length * es);
        order.forEach((v, i) => {
          let e = a.getElement(v, []);
          if (sem === 'POSITION') e = [q.P[v][0] - w.c[0], q.P[v][1] - w.c[1], q.P[v][2] - w.c[2]];
          arr.set(e, i * es);
        });
        np.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr).setBuffer(buf));
      }
      np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ind)).setBuffer(buf));
      w.mesh.addPrimitive(np);
    });
    if (!keep.length) hull.getMesh().removePrimitive(q.p);
    else q.p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(buf));
  }
  for (const w of wheels) scene.addChild(doc.createNode(w.name).setMesh(w.mesh).setTranslation(w.c));
  return wheels.length;
}

async function tga(file) {
  const b = fs.readFileSync(file), w = b.readUInt16LE(12), h = b.readUInt16LE(14), ch = b[16] / 8, flip = !(b[17] & 32);
  if (b[2] !== 2) throw new Error('unsupported TGA ' + file);
  const o = 18 + b[0], out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = o + ((flip ? h - 1 - y : y) * w + x) * ch, d = (y * w + x) * 3;
    out[d] = b[s + 2]; out[d + 1] = b[s + 1]; out[d + 2] = b[s];
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}
async function rocketboxTextures(doc, dir) {
  const files = fs.readdirSync(dir);
  for (const m of doc.getRoot().listMaterials()) {
    const f = (k) => files.find((x) => x.startsWith(`${m.getName()}_${k}`));
    const size = /body|head/.test(m.getName()) ? 1024 : 512;
    const tex = async (k, sh, s = size) => doc.createTexture(`${m.getName()}_${k}`).setMimeType('image/webp').setImage(await sh.resize(s, s).webp({ quality: k === 'normal' ? 88 : 84 }).toBuffer());
    if (f('color')) m.setBaseColorTexture(await tex('color', await tga(path.join(dir, f('color')))));
    if (f('normal')) m.setNormalTexture(await tex('normal', await tga(path.join(dir, f('normal')))));
    if (f('specular')) {
      // specular intensity -> roughness (G), metalness 0 (B)
      const { data, info } = await (await tga(path.join(dir, f('specular')))).resize(512, 512).raw().toBuffer({ resolveWithObject: true });
      const o = Buffer.alloc(info.width * info.height * 3);
      for (let i = 0; i < o.length; i += 3) { o[i] = 255; o[i + 1] = Math.max(70, 235 - (data[i] + data[i + 1] + data[i + 2]) / 3 * 0.75); }
      m.setMetallicRoughnessTexture(await tex('orm', sharp(o, { raw: { width: info.width, height: info.height, channels: 3 } }), 512));
      m.setMetallicFactor(0).setRoughnessFactor(1);
    }
  }
}

const catalog = [];
for (const it of items) {
  const file = `${it.kind}/${it.id}.glb`, out = path.join(OUT, file);
  const entry = { id: it.id, kind: it.kind, name: it.name, file, ...it.meta, credit: it.credit };
  if (it.made) {
    // modelled by build-modern.mjs / build-ww2.mjs / build-props.mjs; only the catalogue entry is written here
    if (!fs.existsSync(out)) { console.log(it.id.padEnd(20), 'MISSING — run the build script that makes it'); continue; }
    console.log(it.id.padEnd(20), (fs.statSync(out).size / 1024 | 0) + 'K (made here)');
  } else if (!only || only.includes(it.id)) {
    const doc = await io.read(path.join(SRC, it.src));
    if (it.rocketbox) await rocketboxTextures(doc, path.join(SRC, it.rocketbox));
    if (it.surf) surfaceData(doc); else if (it.noColor) dropVertexColors(doc);
    if (it.keepClips === false) for (const a of doc.getRoot().listAnimations()) a.dispose();
    if (it.onlyClips) for (const a of doc.getRoot().listAnimations()) if (!it.onlyClips.test(a.getName())) a.dispose();
    if (it.dropMeshes) for (const n of doc.getRoot().listNodes()) if (n.getMesh()) { n.setMesh(null); n.setSkin(null); }
    if (it.level) for (const sc of doc.getRoot().listScenes()) { const a = it.level * Math.PI / 360, n = doc.createNode('level').setRotation([0, 0, Math.sin(a), Math.cos(a)]); for (const c of sc.listChildren()) n.addChild(c); sc.addChild(n); } // barrel onto +X
    if (it.wheels) entry.wheels = splitWheels(doc, it.wheels === true ? {} : it.wheels) || undefined;
    const ops = [dedup(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: false }), weld()];
    if (it.ratio) ops.push(simplify({ simplifier: MeshoptSimplifier, ratio: it.ratio, error: 0.002 }));
    if (it.onlyClips || it.keepClips !== false) ops.push(resample());
    ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [it.tex || 1024, it.tex || 1024], quality: 84 }));
    if (!it.raw) ops.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await doc.transform(...ops);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await io.write(out, doc);
    console.log(it.id.padEnd(20), (fs.statSync(out).size / 1024 | 0) + 'K', entry.wheels ? `wheels:${entry.wheels}` : '');
  } else {
    const old = JSON.parse(fs.readFileSync(path.join(OUT, 'catalog.json'))).items.find((o) => o.id === it.id);
    if (old?.wheels) entry.wheels = old.wheels;
  }
  entry.bytes = fs.statSync(out).size;
  catalog.push(entry);
}
fs.writeFileSync(path.join(OUT, 'catalog.json'), JSON.stringify({ version: 1, items: catalog }, null, 1));
console.log('total MB', (catalog.reduce((s, c) => s + c.bytes, 0) / 1e6).toFixed(1));
