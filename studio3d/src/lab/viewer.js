import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Neutral studio view used by the lab, the importer and the thumbnail maker. */
export class Viewer {
  constructor(canvas, { grid = true, keep = false, alpha = false } = {}) {
    this.canvas = canvas; const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: keep })); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); if (!alpha) this.scene.background = new THREE.Color('#2c3843'); const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.75; pm.dispose();
    const s = (this.sun = new THREE.DirectionalLight('#fff3e0', 2.6)); s.position.set(3, 6, 4); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0003; s.shadow.normalBias = 0.02; this.span(5); this.scene.add(s, s.target);
    if (grid) { const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#46535e', roughness: 1 })); g.receiveShadow = true; this.scene.add(g); this.grid = new THREE.GridHelper(40, 40, '#7d93a3', '#566672'); this.grid.position.y = 0.003; this.scene.add(this.grid); this.scene.fog = new THREE.Fog('#2c3843', 14, 60); this.floor = g; }
    this.cam = new THREE.PerspectiveCamera(34, 1, 0.03, 500); this.cam.position.set(2.2, 1.7, 3.8); this.ctl = new OrbitControls(this.cam, canvas); this.ctl.enableDamping = true; this.ctl.dampingFactor = 0.12; this.ctl.target.set(0, 0.95, 0); this.ctl.maxPolarAngle = Math.PI * 0.55;
  }
  span(v) { const c = this.sun.shadow.camera; c.left = c.bottom = -v; c.right = c.top = v; c.near = 0.1; c.far = v * 8; c.updateProjectionMatrix(); this.sun.position.copy(this.sun.target.position).add(new THREE.Vector3(3, 6, 4).setLength(v * 3)); this.sun.shadow.normalBias = v / 300; }
  resize() { const h = this.canvas.parentElement; if (!h) return; const w = h.clientWidth, y = h.clientHeight; if (!w || !y) return; this.w = w; this.h = y; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, y, false); this.cam.aspect = w / y; this.cam.updateProjectionMatrix(); }
  start(tick) { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.canvas.parentElement); this.resize(); let last = performance.now(); const go = (n) => { this.raf = requestAnimationFrame(go); const dt = Math.min((n - last) / 1000, 0.1); last = n; this.ctl.update(); tick?.(dt, n); this.renderer.render(this.scene, this.cam); }; this.raf = requestAnimationFrame(go); }
  /** frame an object in three-quarter view */
  fit(obj, { az = 0.62, el = 0.26, pad = 1.05, box } = {}) { const b = box || new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3()), R = b.getSize(new THREE.Vector3()).length() / 2, d = R * pad / Math.sin(Math.min(this.cam.fov, this.cam.fov * this.cam.aspect) * Math.PI / 360); this.cam.near = Math.max(d / 500, 0.02); this.cam.far = d * 20 + 100; this.cam.updateProjectionMatrix(); this.ctl.maxDistance = d * 4; this.ctl.target.copy(c); this.cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(c); this.cam.lookAt(c); this.sun.target.position.copy(c); this.sun.target.updateMatrixWorld(); this.span(R * 1.3); if (this.scene.fog) { this.scene.fog.near = d * 2.5; this.scene.fog.far = d * 9 + 30; } }
  dispose() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.ctl.dispose(); this.scene.environment?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
