// Light versions of the vegetation and rocks used for instanced ground cover: node tools/build-scatter.mjs
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, meshopt, textureCompress, dequantize, flatten, join } from '@gltf-transform/functions'; import { MeshoptSimplifier, MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs';
await MeshoptSimplifier.ready; await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const D = new URL('../../app/src/main/assets/studio3d/content/props/', import.meta.url).pathname; fs.mkdirSync(D + 'lod', { recursive: true });
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
for (const [id, want, tex] of [['bush', 900, 512], ['rocks', 700, 512], ['boulder', 700, 512], ['tree', 3200, 512]]) {
  const doc = await io.read(D + id + '.glb'); const a = tris(doc); await doc.transform(dequantize(), flatten(), join(), weld());
  const foliage = id === 'bush' || id === 'tree';
  if (foliage) { // leaves are separate cards: keep a random share of the islands and enlarge them, so the silhouette stays full
    for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
      const ix = p.getIndices().getArray(), pos = p.getAttribute('POSITION').getArray(), n = pos.length / 3, par = Int32Array.from({ length: n }, (_, i) => i), f = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
      const key = new Map(); for (let i = 0; i < n; i++) { const k = pos.slice(i * 3, i * 3 + 3).map((v) => v.toFixed(5)).join(); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); }
      for (let i = 0; i < ix.length; i += 3) { par[f(ix[i])] = f(ix[i + 1]); par[f(ix[i + 1])] = f(ix[i + 2]); }
      const isl = new Map(); for (let i = 0; i < ix.length; i += 3) { const r = f(ix[i]); if (!isl.has(r)) isl.set(r, []); isl.get(r).push(ix[i], ix[i + 1], ix[i + 2]); }
      const keep = Math.min(1, want * (ix.length / 3 / a) / (ix.length / 3)); if (isl.size < 12) continue; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const out = [], g = Math.min(2.4, Math.sqrt(1 / keep) * 0.8), np = Float32Array.from(pos);
      for (const L of isl.values()) if (rnd() < keep) { out.push(...L); const vs = [...new Set(L)], c = [0, 0, 0]; for (const v of vs) for (let k = 0; k < 3; k++) c[k] += pos[v * 3 + k] / vs.length; for (const v of vs) for (let k = 0; k < 3; k++) np[v * 3 + k] = c[k] + (pos[v * 3 + k] - c[k]) * g; }
      p.getAttribute('POSITION').setArray(np); p.getIndices().setArray(Uint32Array.from(out));
    }
  }
  await doc.transform(prune()); const b = tris(doc); if (b > want * 1.2) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: want / b, error: 0.2 }));
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 78 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(D + 'lod/' + id + '.glb', doc); console.log(id, a, '->', b, '->', tris(doc), fs.statSync(D + 'lod/' + id + '.glb').size);
}
