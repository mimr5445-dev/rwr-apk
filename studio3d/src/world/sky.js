import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { BASE, json, texture } from '../lib/loaders.js';

/** Photographic skies: HDR for lighting, high-resolution backdrop for the eye, matching sun for sharp shadows. */
export class Sky {
  constructor(renderer, scene) {
    this.scene = scene; this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.05;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: true }));
    this.hz = { value: new THREE.Color(0.7, 0.7, 0.7) }; this.dome.material.onBeforeCompile = (m) => { // the photographed ground gives way to haze, so only this film's terrain meets the horizon
      m.uniforms.uH = this.hz; m.vertexShader = m.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=position;');
      m.fragmentShader = m.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; uniform vec3 uH;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat hy=normalize(vD).y; diffuseColor.rgb=mix(diffuseColor.rgb,uH,max(1.-smoothstep(.015,.17,hy),.42*(1.-smoothstep(.12,.42,hy))));'); };
    this.dome.renderOrder = -100; this.dome.frustumCulled = false; this.dome.onBeforeRender = (r, s, c) => { this.dome.position.setFromMatrixPosition(c.matrixWorld); this.dome.updateMatrixWorld(); };
    this.fill = new THREE.HemisphereLight(0xbfd4ff, 0x8a7a60, 0);
    scene.add(this.sun, this.sun.target, this.dome, this.fill);
    this.dir = new THREE.Vector3(0.5, 0.7, 0.4); this.span = 60;
  }
  async list() { return (this.skies ??= await json('world/sky/skies.json')); }
  async set({ sky = 'desert_day', turn = 0, exposure = 1, haze = 0.35, night = 0 } = {}, renderer) {
    const L = await this.list(), s = L.find((x) => x.id === sky) || L[0];
    if (this.id !== s.id) {
      const hdr = await new HDRLoader().loadAsync(BASE + `world/sky/${s.id}.hdr`); hdr.mapping = THREE.EquirectangularReflectionMapping; const px = hdr.image.data, hf = hdr.type === THREE.HalfFloatType, rd = (v) => (hf ? THREE.DataUtils.fromHalfFloat(v) : v), wr = (v) => (hf ? THREE.DataUtils.toHalfFloat(Math.min(v, 60000)) : v);
      for (let i = Math.floor(px.length / 8) * 4; i < px.length; i += 4) { const a = rd(px[i]), b = rd(px[i + 1]), c = rd(px[i + 2]), g = a * 0.3 + b * 0.55 + c * 0.15; px[i] = wr(a * 0.4 + g * 0.55); px[i + 1] = wr(b * 0.4 + g * 0.55); px[i + 2] = wr(c * 0.4 + g * 0.55); } // calmer bounce light from the photographed ground
      this.env?.dispose(); this.env = this.pmrem.fromEquirectangular(hdr).texture; 
      // horizon colour for the haze, taken from the lighting image itself
      const d = hdr.image.data, W = hdr.image.width, H = hdr.image.height, c = [0, 0, 0]; let n = 0;
      const half = hdr.type === THREE.HalfFloatType, f = (v) => (half ? THREE.DataUtils.fromHalfFloat(v) : v);
      for (let y = Math.floor(H * 0.44); y < H * 0.49; y++) for (let x = 0; x < W; x += 4) { for (let k = 0; k < 3; k++) c[k] += Math.min(f(d[(y * W + x) * 4 + k]), 4); n++; }
      this.horizon = new THREE.Color(c[0] / n, c[1] / n, c[2] / n); hdr.dispose();
      const t = texture(`world/sky/${s.id}.webp`, { srgb: true, repeat: false, aniso: 4 }); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
      this.dome.material.map?.dispose(); this.dome.material.map = t; this.dome.material.needsUpdate = true; this.id = s.id; this.info = s;
    }
    const gain = 0.62 / Math.max(0.1, s.mean), dim = 1 - night * 0.94, sc = this.scene;
    sc.environment = this.env; sc.environmentIntensity = gain * 0.62 * dim; sc.environmentRotation.set(0, turn, 0); this.dome.rotation.y = turn;
    this.dome.material.color.setRGB(dim, dim, dim + night * 0.06);
    this.dir.fromArray(s.sun).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).normalize();
    const low = 1 - Math.min(1, this.dir.y / 0.35);
    this.sun.color.setRGB(1, 0.94 - 0.3 * low, 0.84 - 0.5 * low).lerp(new THREE.Color(0.55, 0.68, 1), night);
    this.sun.intensity = 4.3 * s.sunPower * (night ? 1 - night * 0.86 : 1) * (1 - 0.35 * low);
    const h = this.horizon.clone().multiplyScalar(gain * 0.8 * dim), m = Math.max(h.r, h.g, h.b); if (m > 0.85 * dim) h.multiplyScalar(0.85 * dim / m);
    this.hz.value.copy(h); sc.fog = haze > 0 ? new THREE.FogExp2(h, 0.00002 + haze * haze * 0.0009) : null;
    renderer.toneMappingExposure = exposure;
  }
  /** keep the crisp shadow box around the subject */
  follow(p, span = 60) {
    const c = this.sun.shadow.camera;
    if (Math.abs(span - this.span) > span * 0.15 || !this.init) { this.init = true; this.span = span; c.left = c.bottom = -span; c.right = c.top = span; c.near = 1; c.far = span * 8; c.updateProjectionMatrix(); this.sun.shadow.normalBias = span / 1400; }
    const q = this.span / 32; this.sun.target.position.set(Math.round(p.x / q) * q, Math.round(p.y / q) * q, Math.round(p.z / q) * q);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, this.span * 4); this.sun.target.updateMatrixWorld();
  }
}
