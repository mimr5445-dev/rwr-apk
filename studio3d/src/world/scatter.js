import * as THREE from 'three';
import { rng, hash } from '../lib/util.js';
import { BASE, loadGLB } from '../lib/loaders.js';
import { noise } from './terrain.js';
const lods = {};
/** stones and scrub spread over the set; keeps clear of the actors' marks */
export async function scatter(group, lib, terrain, place, keep = []) {
  group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); group.clear(); const amount = place.scatter ?? 0.4; if (!(amount > 0) || terrain.isSea) return;
  const R = rng(hash(`${place.lat},${place.lon}`)), green = /grass|mud/.test(place.ground); const sets = [['bush', green ? 420 : 300, 0.7, 1.5, 230], ['rocks', 130, 0.35, 1.1, 260], ['boulder', 26, 0.25, 1.1, 420]]; if (green) sets.push(['tree', 60, 0.7, 1.2, 420]);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), t = new THREE.Quaternion();
  for (const [id, base, s0, s1, span] of sets) {
    const g = await (lods[id] ??= loadGLB(BASE + `props/lod/${id}.glb`)).catch(() => null); if (!g) continue; const N = Math.round(base * amount * 1.6), L = []; let guard = 0; const bx = new THREE.Box3().setFromObject(g.scene), H = Math.max(bx.max.y - bx.min.y, 0.1);
    while (L.length < N && guard++ < N * 12) { const a = R() * 6.28, r = 9 + Math.sqrt(R()) * span, x = Math.cos(a) * r, z = Math.sin(a) * r; if (noise(x / 38 + 5, z / 38) < -0.05 + R() * 0.4 - 0.2) continue; if (keep.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + (id === 'boulder' || id === 'tree' ? 3 : 0))) continue; const y = terrain.height(x, z); if (y < terrain.seaLevel + 0.3) continue; terrain.normal(x, z, n, 1.2); q.setFromAxisAngle(Y, R() * 6.28).premultiply(t.setFromUnitVectors(Y, n)); const k = s0 + R() ** 2 * (s1 - s0); L.push(m.compose(p.set(x, y - H * k * (id === 'bush' || id === 'tree' ? 0.03 : 0.16), z), q, s.setScalar(k)).clone()); }
    g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (!o.isMesh) return; const mt = o.material; if (id === 'bush' || id === 'tree') { mt.alphaTest = 0.35; mt.transparent = false; mt.side = THREE.DoubleSide; mt.color.setScalar(id === 'bush' ? 1.7 : 1.5); mt.roughness = 1; mt.metalness = 0; } const im = new THREE.InstancedMesh(o.geometry, mt, L.length); L.forEach((x, i) => im.setMatrixAt(i, m.multiplyMatrices(x, o.matrixWorld))); im.castShadow = id !== 'rocks'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); });
  }
}
