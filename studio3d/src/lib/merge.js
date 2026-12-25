import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A model out of the library often arrives as a heap of small pieces — a hundred plates, bolts and boxes that share
 * eight materials. Drawn one by one that is one draw call per piece, twice per frame once shadows are on, and every one
 * of them is walked through again on the CPU when the matrices are updated. This welds the pieces that never move
 * against each other into one mesh per material, inside the part of the model they belong to.
 *
 * `keep` holds the nodes that move on their own (turret, gun, wheels, rotors): they are never taken apart, and nothing
 * below them is merged into their parent, so every part still turns exactly where it turned before.
 */
const NORM = ['position', 'normal', 'uv', 'uv1', 'color', '_surf', 'tangent'];
/** mergeGeometries accepts either all indexed or all plain triangles: level them before they are welded */
const plain = (g) => { if (!g.index) return g; const o = g.toNonIndexed(); g.dispose(); return o; };
/** Files out of a glTF pack often keep every vertex in one interleaved block; merging needs one array per attribute. */
export function deinterleave(g) {
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k]; if (!a.isInterleavedBufferAttribute) continue;
    const src = a.data.array, stride = a.data.stride, off = a.offset, sz = a.itemSize, n = a.count, out = new src.constructor(n * sz);
    for (let i = 0; i < n; i++) for (let c = 0; c < sz; c++) out[i * sz + c] = src[i * stride + off + c];
    g.setAttribute(k, new THREE.BufferAttribute(out, sz, a.normalized));
  }
  return g;
}
const NONE = new Set();

function signature(g) {
  const a = g.attributes; let s = '';
  // what makes two pieces weldable is the layout of their vertices, never how many vertices they have
  for (const k of NORM) { const x = a[k]; if (!x) continue; s += `${k}:${x.itemSize}:${+x.normalized}:${(x.isInterleavedBufferAttribute ? x.data.array : x.array).constructor.name}|`; }
  for (const k in a) if (!NORM.includes(k)) return null; // something this does not understand: leave the piece alone
  return a.position ? s : null;
}

/** merge the meshes of `group` that belong to it; returns how many draw calls were saved */
export function weldParts(group, keep = NONE, min = 2) {
  if (!group) return 0;
  group.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), rel = new THREE.Matrix4(), buckets = new Map();
  const walk = (o) => {
    for (const c of o.children) {
      if (keep.has(c)) continue; // a part that turns by itself, handled as a group of its own
      if (c.isMesh && !c.isSkinnedMesh && !c.isInstancedMesh && !c.isBatchedMesh && !Array.isArray(c.material) && !c.morphTargetInfluences?.length && c.visible && !c.userData.keep && signature(c.geometry)) {
        const g = c.geometry;
        if (!g.morphAttributes || !Object.keys(g.morphAttributes).length) {
          const key = `${c.material.uuid}|${signature(g)}|${+c.castShadow}${+c.receiveShadow}${+c.frustumCulled}|${c.renderOrder}|${c.layers.mask}`;
          let b = buckets.get(key); if (!b) buckets.set(key, (b = { mat: c.material, src: [], flags: c }));
          b.src.push(c);
        }
      }
      walk(c);
    }
  };
  walk(group);
  let saved = 0;
  for (const b of buckets.values()) {
    if (b.src.length < min) continue;
    const geos = [], indexed = b.src.every((m) => m.geometry.index);
    for (const m of b.src) {
      let g = deinterleave(m.geometry.clone());
      if (!g.attributes.normal) g.computeVertexNormals();
      rel.multiplyMatrices(inv, m.matrixWorld); g.applyMatrix4(rel);
      for (const k of Object.keys(g.attributes)) if (!NORM.includes(k)) g.deleteAttribute(k);
      if (!indexed) g = plain(g);
      geos.push(g);
    }
    let out = null;
    try { out = mergeGeometries(geos, false); } catch { out = null; }
    for (const g of geos) g.dispose();
    if (!out) continue;
    out.computeBoundingBox(); out.computeBoundingSphere();
    const mesh = new THREE.Mesh(out, b.mat), f = b.flags;
    mesh.castShadow = f.castShadow; mesh.receiveShadow = f.receiveShadow; mesh.frustumCulled = f.frustumCulled; mesh.renderOrder = f.renderOrder; mesh.layers.mask = f.layers.mask;
    mesh.name = (f.name || 'part') + '+';
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    for (const m of b.src) m.removeFromParent();
    group.add(mesh); saved += b.src.length - 1;
  }
  return saved;
}

/** every mesh under `root`, without descending into the nodes in `skip` */
export function eachMesh(root, skip, fn) {
  const walk = (o) => { for (const c of o.children) { if (skip?.has(c)) continue; if (c.isMesh) fn(c); walk(c); } };
  walk(root);
}
