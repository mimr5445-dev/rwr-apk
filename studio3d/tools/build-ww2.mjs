// Turns the two exported WWII tanks (T-34-85, Tiger I) into library models of the studio:
// keeps the hierarchy of the export (Hull, Turret > Gun > Muzzle, Wheel_<n>L/R), drops the markings, renames the painted
// materials to Paint_… so that the colour can be chosen in the studio, brings the triangle count down and compresses.
// Usage: node tools/build-ww2.mjs <dir with t34m.glb and tigg.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, prune, simplify, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { PropertyType } from '@gltf-transform/core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../../app/src/main/assets/studio3d/content/vehicles');
const TANKS = [
  { id: 't34_85', src: 't34m.glb', want: 64000,
    names: { 'paint-': 'Paint_hull', castPaint: 'Paint_cast', gunSteel: 'GunSteel', 't34-bright': 'SteelBright', 't34-cable': 'Cable', 't34-exhaust': 'Exhaust', steel: 'Steel', rubber: 'Rubber', 't34-void': 'Dark' } },
  { id: 'tiger1', src: 'tigg.glb', want: 52000,
    names: { 'Paint_paint': 'Paint_hull', 'Paint_cast': 'Paint_cast', 'Paint_sheet': 'Paint_sheet', 'tiger-dark': 'Dark', 'tiger-gun': 'GunSteel', 'tiger-black': 'Black', 'tiger-exhaust': 'Exhaust', 'tiger-rope': 'Rope', 'tiger-wood': 'Wood', 'tiger-toolsteel': 'ToolSteel', TrackSteel: 'TrackSteel', rubber: 'Rubber' } },
];
/** meshes and materials that carry markings or a belt that does not fit the library: dropped */
const DROP_NODE = /^(TrackSteel|TrackTeeth|TrackL|TrackR|Track)$/i, DROP_MAT = /decal|balkenkreuz|star\b/i;

const dir = process.argv[2] || '/tmp/a3/ww2';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const tris = (doc) => { let n = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += p.getIndices() ? p.getIndices().getCount() / 3 : 0; return n; };

for (const t of TANKS) {
  const doc = await io.read(path.join(dir, t.src)), root = doc.getRoot();
  // markings and the exported track belt go
  for (const n of root.listNodes()) if (DROP_NODE.test(n.getName())) n.dispose();
  for (const m of root.listMeshes()) for (const p of m.listPrimitives().slice()) { const mat = p.getMaterial(); if (mat && DROP_MAT.test(mat.getName())) m.removePrimitive(p); }
  for (const m of root.listMeshes().slice()) if (!m.listPrimitives().length) m.dispose();
  for (const m of root.listMaterials().slice()) if (!m.listParents().length || DROP_MAT.test(m.getName())) m.dispose();
  // plain names; whatever the player can repaint is called Paint_…
  for (const m of root.listMaterials()) {
    const n = m.getName(), key = Object.keys(t.names).sort((a, b) => b.length - a.length).find((k) => n === k || n.startsWith(k));
    if (key) m.setName(t.names[key]);
  }
  // no textures are used anywhere in these two models; whatever is left of them goes
  for (const tex of root.listTextures()) tex.dispose();
  for (const m of root.listMaterials()) m.setBaseColorTexture(null).setNormalTexture(null).setEmissiveTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null);
  const before = tris(doc);
  await doc.transform(unpartition(), dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld(), prune({ keepLeaves: true, keepAttributes: false }));
  const clean = tris(doc), ratio = Math.min(1, t.want / Math.max(clean, 1));
  if (ratio < 0.98) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 }));
  await doc.transform(prune({ keepLeaves: true, keepAttributes: false }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const file = path.join(out, t.id + '.glb');
  await io.write(file, doc);
  const nodes = []; for (const n of root.listNodes()) { const nm = n.getName(); if (/^(Hull|Turret|Gun|Muzzle)$/i.test(nm) || /^Wheel_/i.test(nm)) nodes.push(nm); }
  console.log(t.id.padEnd(8), 'tris', before, '->', clean, '->', tris(doc), 'bytes', fs.statSync(file).size, '| nodes', nodes.filter((n) => !/^Wheel_/i.test(n)).join(','), '| wheels', nodes.filter((n) => /^Wheel_/i.test(n)).length);
}
