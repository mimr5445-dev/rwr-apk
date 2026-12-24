import * as THREE from 'three';
import { Viewer } from './viewer.js';
import { Soldier } from '../film/soldier.js';
import { Machine } from '../film/assets.js';
import { h } from '../ui/dom.js';

/** Renders a small picture of any asset. gltf: loaded model, it: catalog record. */
export async function thumbs(lib, list, { w = 320, ht = 240, type = 'image/webp' } = {}) {
  const cv = h('canvas', { width: w, height: ht }), V = new Viewer(cv, { grid: false, keep: true, alpha: true }), out = {}; V.renderer.setSize(w, ht, false); V.cam.aspect = w / ht; V.cam.updateProjectionMatrix(); V.sun.intensity = 3.2;
  for (const { gltf, it } of list) {
    const g = new THREE.Group(); V.scene.add(g); let opt = {};
    try {
      if (it.kind === 'characters') {
        const s = new Soldier(gltf, it, lib.motions); if (!s.char.ok) throw new Error('bones'); g.add(s.object); const wp = it.weapon && lib.item(it.weapon) ? it.weapon : 'm4a1'; if (lib.item(wp) && it.weapon !== null) s.setWeapon(await lib.model(wp), lib.item(wp));
        const def = { id: 'thumb', ready: 'ready', stance: 'stand', keys: [{ t: 0, x: 0, z: 0 }], acts: [] }, n = 60, z = () => new Float32Array(n), T = { N: n, x: z(), y: z(), z: z(), yaw: z(), pitch: z(), roll: z(), dist: z(), speed: z(), sway: new Float32Array(n * 2) }; s.bake(def, T); s.evaluate(0.5, { ground: () => 0, target: () => null, voice: null }); s.object.updateMatrixWorld(true); const hh = s.char.height; opt = { az: 0.45, el: 0.05, pad: 0.98, box: new THREE.Box3(new THREE.Vector3(-0.32, hh * 0.42, -0.3), new THREE.Vector3(0.32, hh * 1.02, 0.3)) };
      } else { const m = new Machine(gltf, it); g.add(m.object); if (it.kind === 'weapons') opt = { az: 0, el: 0.12, pad: 0.8 }; else opt = { az: it.kind === 'aircraft' ? 0.75 : 0.62, el: 0.24, pad: it.kind === 'aircraft' ? 0.63 : 0.78 }; }
      V.fit(g, opt); V.renderer.shadowMap.needsUpdate = true; await new Promise((r) => setTimeout(r, 60)); V.renderer.compile(V.scene, V.cam); V.renderer.render(V.scene, V.cam); await new Promise((r) => setTimeout(r, 250)); V.renderer.render(V.scene, V.cam);
      const c = h('canvas', { width: w, height: ht }), x = c.getContext('2d'), k = x.createLinearGradient(0, 0, 0, ht); k.addColorStop(0, '#53636f'); k.addColorStop(1, '#27333d'); x.fillStyle = k; x.fillRect(0, 0, w, ht); x.drawImage(cv, 0, 0); out[it.id] = c.toDataURL(type, 0.82);
    } catch (e) { console.warn('thumb', it.id, e); out[it.id] = null; }
    V.scene.remove(g);
  }
  V.dispose(); return out;
}
