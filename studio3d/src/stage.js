import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Terrain } from './world/terrain.js';
import { Sky } from './world/sky.js';
import { scatter } from './world/scatter.js';
import { Film } from './film/film.js';
import { smooth } from './lib/util.js';

export class Stage {
  constructor(canvas, lib) {
    this.canvas = canvas; this.lib = lib; const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, logarithmicDepthBuffer: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; this.scale = 1;
    this.scene = new THREE.Scene(); this.sky = new Sky(r, this.scene); this.terrain = new Terrain(); this.scene.add(this.terrain.group); this.plants = new THREE.Group(); this.scene.add(this.plants);
    this.cam = new THREE.PerspectiveCamera(42, 1, 0.15, 60000); this.cam.position.set(9, 5, 13); this.filmCam = new THREE.PerspectiveCamera(42, 16 / 9, 0.08, 60000);
    this.ctl = new OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, maxPolarAngle: Math.PI * 0.52, minDistance: 0.6, maxDistance: 2500, zoomToCursor: true, screenSpacePanning: false }); this.ctl.target.set(0, 1, 0);
    this.film = new Film({ scene: this.scene, lib, terrain: this.terrain }); this.helpers = new THREE.Group(); this.scene.add(this.helpers); this.through = false; this.ray = new THREE.Raycaster();
  }
  resize(w, h, dpr) { if (this.exporting) return; this.w = w; this.h = h; this.renderer.setPixelRatio(Math.min(dpr, 2) * this.scale); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true; }
  async world(p, note) {
    const place = p.place, k = JSON.stringify([place.lat, place.lon, place.mode, place.relief, place.flatten, place.ground, place.rock]);
    if (this.worldKey !== k) { await this.terrain.build(place, note); this.worldKey = k; this.film.resetSim(); this.satKey = null; }
    const sk = place.satellite ? `${place.lat},${place.lon}` : ''; if (sk !== this.satKey) { this.satKey = sk; if (sk) await this.terrain.satellite(place.lat, place.lon).catch(() => { this.terrain.uniforms.uSatOn.value = 0; note?.('no-satellite'); }); else this.terrain.uniforms.uSatOn.value = 0; }
    await this.sky.set(p.sky, this.renderer); await this.plant(p);
  }
  async plant(p) { const keep = []; for (const a of p.actors) for (const k of a.keys) keep.push({ x: k.x, z: k.z, r: this.lib.item(a.asset)?.kind === 'characters' ? 1.4 : 5 }); await scatter(this.plants, this.lib, this.terrain, p.place, keep); this.dirty = true; }
  viewCamera() { return this.through && this.film.project.cams.length ? this.filmCam : this.cam; }
  /** film rectangle inside the viewport when looking through the film camera */
  frame() { const A = this.film.project.aspect || 16 / 9, W = this.w, H = this.h; return W / H > A ? { w: H * A, h: H, x: (W - H * A) / 2, y: 0 } : { w: W, h: W / A, x: 0, y: (H - W / A) / 2 }; }
  render(t) {
    if (this.exporting) return; const f = this.film; f.evaluate(t); this.terrain.uniforms.uTime.value = t; let cam = this.cam; const R = this.renderer; this.helpers.visible = !this.through;
    if (this.through && f.project.cams.length) { cam = this.filmCam; const v = this.frame(); cam.aspect = v.w / v.h; f.camera(t, cam); this.#light(cam, f.focus); f.fx.update(t, cam.position, this.sky); R.setScissorTest(false); R.setClearColor(0, 1); R.setViewport(0, 0, this.w, this.h); R.clear(); R.setViewport(v.x, v.y, v.w, v.h); R.setScissor(v.x, v.y, v.w, v.h); R.setScissorTest(true); R.render(this.scene, cam); R.setScissorTest(false); R.setViewport(0, 0, this.w, this.h); }
    else { const g = this.terrain.surface(cam.position.x, cam.position.z) + 0.25; if (cam.position.y < g) cam.position.y = g; this.#light(cam, this.ctl.target); f.fx.update(t, cam.position, this.sky); R.render(this.scene, cam); }
  }
  #light(cam, focus) { const d = Math.min(Math.max(cam.position.distanceTo(focus) * 1.05 * Math.tan(cam.fov * Math.PI / 360) * 2.2, 9), 220); this.sky.follow(focus, 9 * 1.6 ** Math.ceil(Math.log(d / 9) / Math.log(1.6))); }
  renderFilm(t, cam) { const f = this.film; f.evaluate(t); this.terrain.uniforms.uTime.value = t; if (!f.camera(t, cam)) { cam.position.copy(this.cam.position); cam.quaternion.copy(this.cam.quaternion); cam.fov = this.cam.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); f.focus = this.ctl.target; } this.#light(cam, f.focus); f.fx.update(t, cam.position, this.sky); this.helpers.visible = false; this.renderer.setScissorTest(false); this.renderer.setViewport(0, 0, this.ew, this.eh); this.renderer.render(this.scene, cam); }
  beginExport(w, h) { this.exporting = true; this.ew = w; this.eh = h; this.renderer.setPixelRatio(1); this.renderer.setSize(w, h, false); this.sky.sun.shadow.mapSize.set(4096, 4096); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; }
  endExport() { this.exporting = false; this.sky.sun.shadow.mapSize.set(2048, 2048); this.sky.sun.shadow.map?.dispose(); this.sky.sun.shadow.map = null; this.resize(this.w, this.h, window.devicePixelRatio); }

  groundAt(x, y, out = new THREE.Vector3()) { // ray against the exact surface: march, then bisect
    this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; let a = 0, s = 0.5; const f = (k) => o.y + d.y * k - this.terrain.surface(o.x + d.x * k, o.z + d.z * k);
    for (let k = 0.2; k < 9000; k += s, s *= 1.035) { if (f(k) < 0) { let b = k; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (f(m) < 0) b = m; else a = m; } return out.copy(o).addScaledVector(d, b); } a = k; } return null;
  }
  pick(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); let best = null, bd = 1e9; const b = new THREE.Box3(), h = new THREE.Vector3(), s = new THREE.Vector3(); for (const r of this.film.rt.values()) { if (!r.unit || !r.unit.object.visible) continue; if (r.type === 'soldier') { r.unit.char.bonePos('hips', s); b.setFromCenterAndSize(s, new THREE.Vector3(0.9, r.unit.char.height * 1.05, 0.9)); } else { r.unit.object.updateMatrixWorld(); b.copy(r.unit.box).applyMatrix4(r.unit.object.matrixWorld); } if (this.ray.ray.intersectBox(b, h)) { const d = h.distanceTo(this.ray.ray.origin); if (d < bd) { bd = d; best = r.def.id; } } } return best; }
  focus(p, dist) { const d = this.cam.position.clone().sub(this.ctl.target); if (dist) d.setLength(dist); this.ctl.target.copy(p); this.cam.position.copy(p).add(d); }
  fly(p, dist, ms = 600) { const a = this.ctl.target.clone(), c = this.cam.position.clone(), d = c.clone().sub(a).setLength(dist), e = p.clone().add(d), t0 = performance.now(); const go = () => { const k = smooth(0, 1, (performance.now() - t0) / ms); this.ctl.target.lerpVectors(a, p, k); this.cam.position.lerpVectors(c, e, k); if (k < 1) requestAnimationFrame(go); }; go(); }
}
