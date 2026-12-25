import * as THREE from 'three';
import { BASE, texture, json } from '../lib/loaders.js';
import { clamp, smooth, hash } from '../lib/util.js';

// --- sources of real elevation -------------------------------------------------------------------------------------
export const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const SAT_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const R = 6378137, tileX = (lon, z) => (lon + 180) / 360 * 2 ** z;
const tileY = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };

async function pixels(url, signal) {
  const r = await fetch(url, { signal, mode: 'cors' });
  if (!r.ok) throw new Error(r.status);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0);
  return { w: b.width, d: g.getImageData(0, 0, b.width, b.height).data };
}
class Tiles {
  constructor() { this.map = new Map(); this.failed = false; }
  get(z, x, y) {
    const k = `${z}/${x}/${y}`;
    if (!this.map.has(k)) {
      const url = DEM_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
      const run = async () => {
        const cache = 'caches' in self ? await caches.open('dem-v1').catch(() => null) : null;
        const hit = cache && await cache.match(url);
        if (hit) { const u = URL.createObjectURL(await hit.blob()); try { return await pixels(u); } finally { URL.revokeObjectURL(u); } }
        if (this.failed) throw new Error('offline');
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000);
        try { const r = await pixels(url, ctl.signal); if (cache) fetch(url).then((q) => q.ok && cache.put(url, q)).catch(() => {}); return r; }
        finally { clearTimeout(to); }
      };
      this.map.set(k, run().catch((e) => { this.map.delete(k); this.failed = true; setTimeout(() => (this.failed = false), 15000); throw e; }));
    }
    return this.map.get(k);
  }
}
const tiles = new Tiles();

/** bilinear sampler over the tiles covering a lat/lon box */
async function demSampler(lat, lon, half, z) {
  const dLat = half / 111320, dLon = half / (111320 * Math.cos(lat * Math.PI / 180));
  const x0 = Math.floor(tileX(lon - dLon, z)), x1 = Math.floor(tileX(lon + dLon, z)), y0 = Math.floor(tileY(lat + dLat, z)), y1 = Math.floor(tileY(lat - dLat, z));
  const get = new Map();
  const jobs = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push(tiles.get(z, ((x % 2 ** z) + 2 ** z) % 2 ** z, y).then((t) => get.set(x + '/' + y, t)));
  await Promise.all(jobs);
  const px = (X, Y) => {
    const tx = clamp(Math.floor(X), x0, x1), ty = clamp(Math.floor(Y), y0, y1), t = get.get(tx + '/' + ty);
    const i = clamp(Math.floor((X - tx) * t.w), 0, t.w - 1), j = clamp(Math.floor((Y - ty) * t.w), 0, t.w - 1), o = (j * t.w + i) * 4;
    return t.d[o] * 256 + t.d[o + 1] + t.d[o + 2] / 256 - 32768;
  };
  const W = get.values().next().value.w;
  return (la, lo) => {
    const X = tileX(lo, z) - 0.5 / W, Y = tileY(la, z) - 0.5 / W, fx = X * W - Math.floor(X * W), fy = Y * W - Math.floor(Y * W), e = 1 / W;
    const w = (t) => t * t * (3 - 2 * t) * 0.5 + t * 0.5, u = w(fx), v = w(fy);
    return (px(X, Y) * (1 - u) + px(X + e, Y) * u) * (1 - v) + (px(X, Y + e) * (1 - u) + px(X + e, Y + e) * u) * v;
  };
}

let globalDem = null;
const loadGlobal = () => (globalDem ??= pixels(BASE + 'world/globe/height.png').then(async (h) => ({ h, w: await pixels(BASE + 'world/globe/water.webp') })));
/** coarse worldwide height (about 20 km per pixel) that ships with the app */
export async function globalHeight() {
  const { h, w } = await loadGlobal(), W = h.w, H = h.d.length / 4 / W, W2 = w.w, H2 = w.d.length / 4 / W2;
  const at = (d, W_, H_, x, y) => d[(clamp(y, 0, H_ - 1) * W_ + ((x % W_) + W_) % W_) * 4];
  const bil = (d, W_, H_, lat, lon) => { const x = (lon + 180) / 360 * W_ - 0.5, y = (90 - lat) / 180 * H_ - 0.5, i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (at(d, W_, H_, i, j) * (1 - u) + at(d, W_, H_, i + 1, j) * u) * (1 - v) + (at(d, W_, H_, i, j + 1) * (1 - u) + at(d, W_, H_, i + 1, j + 1) * u) * v; };
  return { height: (la, lo) => bil(h.d, W, H, la, lo) / 255 * 6400, water: (la, lo) => bil(w.d, W2, H2, la, lo) / 255, pixels: { h: h.d, water: w.d, hw: W, hh: H, ww: W2, wh: H2 } };
}

// --- noise ----------------------------------------------------------------------------------------------------------
const P = new Uint8Array(512);
{ let s = 1337; const a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
export function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (i, j) => { const e = G[P[(P[(X + i) & 255] + Y + j) & 511] & 15]; return e[0] * (fx - i) + e[1] * (fy - j); };
  return ((g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v) * 1.5;
}
const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += noise(x, y) * a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s; };
const ridged = (x, y, o) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y)) * 1.3; n *= n * w; w = clamp(n * 1.6, 0, 1); s += n * a; x = x * 2.07 + 5.3; y = y * 2.07 + 3.1; a *= 0.5; } return s; };

// --- terrain ----------------------------------------------------------------------------------------------------------
/** Nested grids: 3 m cells where the action happens, coarser towards a 32 km horizon. */
const LEVELS = [{ n: 320, cell: 3 }, { n: 200, cell: 24 }, { n: 200, cell: 180 }];
const heightAt = (levels, x, z) => {
  for (const L of levels) {
    if (Math.abs(x) >= L.half - L.cell || Math.abs(z) >= L.half - L.cell) continue;
    const u = (x + L.half) / L.cell, v = (z + L.half) / L.cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, o = j * L.n + i, d = L.d;
    const a = d[o], b = d[o + 1], c = d[o + L.n], e = d[o + L.n + 1];
    return fz > fx ? a + (c - a) * fz + (e - c) * fx : a + (b - a) * fx + (e - b) * fz;
  }
  return 0;
};
export const GROUNDS = { sand: 'رمال ناعمة', gravel_desert: 'حصى صحراوي', desert_rock: 'صخور صحراوية', cracked_ground: 'أرض متشققة', temperate_grass: 'عشب', temperate_mud: 'تراب وطين' };

const TONE = { gravel_desert: '#ffe0b4', cracked_ground: '#f0dcc8', temperate_grass: '#d8dcb0' };

export class Terrain {
  constructor() { this.group = new THREE.Group(); this.levels = []; this.water = null; this.seaLevel = -1e6; this.src = 'flat'; this.uniforms = { uTime: { value: 0 } }; }

  /** place: {lat, lon, mode:'real'|'flat', relief, flatten, ground, rock} */
  async build(place, onNote) {
    const { lat = 15.35, lon = 44.2, mode = 'real', relief = 1, flatten = 60 } = place;
    let raw = null, coarse = null, water = 0;
    const mLat = 111320, mLon = 111320 * Math.cos(lat * Math.PI / 180);
    const LL = (x, z) => [lat - z / mLat, lon + x / mLon]; // +x east, -z north
    if (mode === 'real') {
      const gw = await globalHeight();
      water = gw.water(lat, lon);
      try {
        const far = await demSampler(lat, lon, 18500, 10), mid = await demSampler(lat, lon, 2600, 13);
        raw = (x, z, l) => { const [a, b] = LL(x, z); if (l === 2) return far(a, b); const k = smooth(1900, 2350, Math.max(Math.abs(x), Math.abs(z))); return k >= 1 ? far(a, b) : k <= 0 ? mid(a, b) : mid(a, b) * (1 - k) + far(a, b) * k; };
        this.src = 'dem';
      } catch {
        const off = (await json('world/terrain/offline.json').catch(() => [])).find((t) => Math.floor(tileX(lon, t.z)) === t.x && Math.floor(tileY(lat, t.z)) === t.y);
        const [h0] = [gw.height(lat, lon)];
        if (off) {
          const px = await pixels(BASE + 'world/' + off.file), W = px.w;
          raw = (x, z) => { const [a, b] = LL(x, z), X = clamp((tileX(b, off.z) - off.x) * W - 0.5, 0, W - 1.001), Y = clamp((tileY(a, off.z) - off.y) * W - 0.5, 0, W - 1.001), i = Math.floor(X), j = Math.floor(Y), u = smooth(0, 1, X - i), v = smooth(0, 1, Y - j); const g = (p, q) => { const o = ((j + q) * W + i + p) * 4; return px.d[o] * 256 + px.d[o + 1] + px.d[o + 2] / 256 - 32768; }; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v; };
          this.src = 'offline-tile';
        } else {
          // ruggedness of the neighbourhood drives the synthetic detail added to the coarse worldwide map
          let mn = 1e9, mx = -1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const h = gw.height(lat + i * 0.2, lon + j * 0.2); mn = Math.min(mn, h); mx = Math.max(mx, h); }
          const rug = clamp((mx - mn) / 1500, 0.02, 1.2), ox = lon * 113.7, oz = lat * 91.3;
          raw = (x, z) => { const [a, b] = LL(x, z), land = 1 - smooth(0.35, 0.65, gw.water(a, b)); return (gw.height(a, b) + rug * land * (ridged(x / 5200 + ox, z / 5200 + oz, 6) - 0.45) * 900) * land - (1 - land) * 60; };
          this.src = 'coarse';
        }
      }
    } else { raw = (x, z) => fbm(x / 900 + 7, z / 900 + 3, 4) * 34 * relief * smooth(80, 900, Math.hypot(x, z)); this.src = 'flat'; }

    const h0 = raw(0, 0, 0), sea = mode === 'real' && (h0 < 0.6 && water > 0.4);
    this.elevation = h0; this.isSea = sea;
    const micro = (x, z) => fbm(x / 46 + 3, z / 46, 3) * 1.5 + fbm(x / 9, z / 9 + 8, 2) * 0.22;
    const k = mode === 'real' ? relief : 1;
    this.fn = (x, z, l = 0) => {
      const r = Math.hypot(x, z), f = flatten > 0 ? smooth(flatten, flatten * 3 + 120, r) : 1;
      return ((raw(x, z, l) - h0) * k) * (l === 0 && flatten ? f : flatten ? f : 1) + micro(x, z) * (0.12 + 0.88 * f);
    };
    this.seaLevel = mode === 'real' && (sea || this.src !== 'coarse' ? h0 < 400 : water > 0.3) ? (sea ? 0 : -h0 * k) : -1e6;
    if (sea) { const f0 = this.fn; this.fn = (x, z, l) => Math.min(f0(x, z, l) - 14, (raw(x, z, l) - h0) * k); }
    this.crater = [];
    this.#levels();
    await this.#mesh(place);
    onNote?.(this.src);
  }

  #levels() {
    this.levels = LEVELS.map((L, i) => {
      const { n, cell } = L, half = (n - 1) * cell / 2, d = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) d[j * n + k] = this.fn(k * cell - half, j * cell - half, i);
      return { n, cell, half, d };
    });
  }
  /** height of the drawn surface: same triangles as the mesh and as the physics height field */
  height(x, z) { return heightAt(this.levels, x, z); }
  surface(x, z) { return Math.max(this.height(x, z), this.seaLevel); }
  normal(x, z, out = new THREE.Vector3(), e = 0.6) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  field() { const L = this.levels[0]; return { n: L.n, cell: L.cell, data: L.d, x0: -L.half, z0: -L.half }; }
  get limit() { return this.levels[1] ? this.levels[1].half - 60 : 500; }

  async #mesh(place) {
    const levels = this.levels; let data = null;
    // Module workers are available on the supported Android WebViews. If one cannot start,
    // the exact same mesh builder runs here rather than leaving the scene without terrain.
    if (typeof Worker !== 'undefined') { try { data = await this.#workerMesh(levels); } catch { /* main-thread fallback */ } }
    if (!data) data = levels.map((_, li) => this.#meshData(levels, li));
    this.group.traverse((o) => o.geometry?.dispose()); this.group.clear();
    const mat = this.material(place);
    data.forEach((m, li) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(Array.isArray(m.idx) ? m.idx : new THREE.BufferAttribute(m.idx, 1));
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = li === 0; mesh.name = 'terrain' + li; this.group.add(mesh);
    });
    if (this.seaLevel > -1e5) this.group.add(this.#sea());
  }
  #meshData(levels, li) {
    const { n, cell, half, d } = levels[li], pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = [];
    const inner = li ? levels[li - 1].half : 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, x = i * cell - half, z = j * cell - half; let y = d[o];
      if (li && Math.abs(x) < inner && Math.abs(z) < inner) y = li > 0 && Math.max(Math.abs(x), Math.abs(z)) > inner - cell * 1.5 ? Math.min(y, heightAt(levels, x, z)) - cell * 0.12 : y - cell;
      pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
      const hx = d[o + (i < n - 1 ? 1 : 0)] - d[o - (i > 0 ? 1 : 0)], hz = d[o + (j < n - 1 ? n : 0)] - d[o - (j > 0 ? n : 0)], w = 2 * cell, l = 1 / Math.hypot(hx, w, hz);
      nor[o * 3] = -hx * l; nor[o * 3 + 1] = w * l; nor[o * 3 + 2] = -hz * l;
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      if (li) { const x = i * cell - half, z = j * cell - half, m = inner - cell * 1.6; if (x > -m && x + cell < m && z > -m && z + cell < m) continue; }
      const o = j * n + i; idx.push(o, o + n, o + n + 1, o, o + n + 1, o + 1);
    }
    return { pos, nor, idx };
  }
  #workerMesh(levels) {
    if (this._meshBusy) return this._meshBusy.then(() => this.#workerMesh(levels));
    let worker = this._meshWorker;
    if (!worker) {
      try { worker = this._meshWorker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' }); }
      catch (e) { return Promise.reject(e); }
    }
    const run = new Promise((resolve, reject) => {
      let done = false;
      const finish = (ok, value) => {
        if (done) return; done = true; clearTimeout(timer);
        if (ok) { worker.onmessage = null; worker.onerror = null; this._meshWorker = worker; }
        else { worker.terminate(); if (this._meshWorker === worker) this._meshWorker = null; }
        ok ? resolve(value) : reject(value);
      };
      const timer = setTimeout(() => finish(false, new Error('terrain worker timeout')), 20000);
      worker.onmessage = (e) => { const r = e.data; if (r.error) finish(false, new Error(r.error)); else finish(true, r.out); };
      worker.onerror = (e) => finish(false, new Error(e.message || 'terrain worker'));
      try {
        // Copy the height arrays: the main thread retains them for the physics height field.
        const payload = levels.map((L) => ({ ...L, d: L.d.slice() }));
        worker.postMessage({ levels: payload }, payload.map((L) => L.d.buffer));
      } catch (e) { finish(false, e); }
    });
    this._meshBusy = run;
    run.then(() => { if (this._meshBusy === run) this._meshBusy = null; }, () => { if (this._meshBusy === run) this._meshBusy = null; });
    return run;
  }

  material({ ground = 'gravel_desert', rock = 'desert_rock', tint } = {}) {
    tint ||= TONE[ground] || '#ffffff';
    const T = (n) => texture('world/ground/' + n + '.webp', { srgb: n.endsWith('_c'), aniso: 8 });
    const u = Object.assign(this.uniforms, { tA: { value: T(ground + '_c') }, nA: { value: T(ground + '_n') }, tB: { value: T(rock + '_c') }, nB: { value: T(rock + '_n') }, uTint: { value: new THREE.Color(tint) }, uSea: { value: this.seaLevel }, uSat: u0(this.uniforms.uSat), uSatOn: { value: 0 }, uSatHalf: { value: 1 } });
    const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position,1.)).xyz; vWN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vWN; uniform sampler2D tA,nA,tB,nB,uSat; uniform vec3 uTint; uniform float uSea,uSatOn,uSatHalf;
        float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
        vec2 rot(vec2 p){return mat2(.8,.6,-.6,.8)*p;}
        vec4 gT(sampler2D t,vec2 p,float m){return mix(texture2D(t,p),texture2D(t,rot(p)*.37+.31),m);}
        float gRock;`)
        .replace('#include <map_fragment>', `
        vec2 P=vW.xz; float dist=length(vW-cameraPosition); float far=smoothstep(60.,900.,dist);
        float mx=smoothstep(.35,.65,vn(P*.043)*.6+vn(P*.21)*.4); float macro=vn(P*.0031)*.6+vn(P*.017)*.4;
        gRock=smoothstep(.10,.34,1.-normalize(vWN).y+(vn(P*.12)-.5)*.10+(macro-.5)*.16);
        vec3 A=gT(tA,P*.34,mx).rgb, B=gT(tB,P*.21,mx).rgb;
        vec3 A2=texture2D(tA,P*.021).rgb, B2=texture2D(tB,P*.017).rgb;
        float mid=smoothstep(18.,160.,dist), bl=.62+.42*vn(P*.09)+.34*vn(P*.31)*(1.-far)+.3*vn(P*.027); vec3 Am=texture2D(tA,P*.34,9.).rgb, Bm=texture2D(tB,P*.21,9.).rgb; // far away the texture dissolves into its average colour, broken up by noise instead of repeating
        A=mix(mix(A,A2,.18*(1.-mid)),Am*bl,mid*.86); B=mix(mix(B,B2,.2),Bm*(bl*.7+.3+.35*(vn(vec2(P.x*.05,vW.y*.16+P.y*.03))-.5)),mid*.6);
        vec3 col=mix(A,B,gRock)*uTint*(.78+.44*macro);
        float wet=1.-smoothstep(.0,1.6,vW.y-uSea); col*=mix(1.,.45,wet*step(-1e5,uSea));
        if(uSatOn>0.){vec2 sv=vec2(vW.x,-vW.z)/uSatHalf*.5+.5; if(sv.x>0.&&sv.x<1.&&sv.y>0.&&sv.y<1.){vec3 sc=texture2D(uSat,sv).rgb; float l=dot(col,vec3(.3,.6,.1)),ls=dot(A2,vec3(.3,.6,.1)); col=mix(col,sc*clamp(l/max(ls,.05),.55,1.5),uSatOn*mix(.55,.95,smoothstep(20.,400.,dist)));}}
        diffuseColor.rgb*=col;`)
        .replace('#include <normal_fragment_maps>', `
        vec3 na=gT(nA,P*.34,mx).xyz*2.-1., nb=gT(nB,P*.21,mx).xyz*2.-1.; vec3 nn=mix(na,nb*1.25,gRock); float ns=1.-.7*far;
        vec3 wn=normalize(vWN+vec3(nn.x,0.,-nn.y)*ns); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`);
    };
    return (this.mat = m);
  }

  /** optional satellite colour draped over the relief (Sentinel-2 cloudless 2016 by EOX, CC BY 4.0) */
  async satellite(lat, lon) {
    const z = 13, half = 9000, W = 2048, c = new OffscreenCanvas(W, W), g = c.getContext('2d');
    const mPerTile = 2 * Math.PI * R * Math.cos(lat * Math.PI / 180) / 2 ** z, cx = tileX(lon, z), cy = tileY(lat, z), k = half / mPerTile, s = W / (2 * k), jobs = [];
    for (let x = Math.floor(cx - k); x <= cx + k; x++) for (let y = Math.floor(cy - k); y <= cy + k; y++) jobs.push(fetch(SAT_URL.replace('{z}', z).replace('{y}', y).replace('{x}', x)).then((r) => r.blob()).then(createImageBitmap).then((b) => g.drawImage(b, (x - cx + k) * s, (y - cy + k) * s, s + 1, s + 1)));
    await Promise.all(jobs);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.anisotropy = 8;
    this.uniforms.uSat.value = t; this.uniforms.uSatOn.value = 1; this.uniforms.uSatHalf.value = half;
  }

  #sea() {
    const g = new THREE.PlaneGeometry(1, 1, 240, 240); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position; // radial density: fine near the centre, stretched to the horizon
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, z = p.getZ(i) * 2, f = (v) => Math.sign(v) * (Math.abs(v) * 420 + Math.abs(v) ** 6 * 17500); p.setXYZ(i, f(x), 0, f(z)); }
    g.computeBoundingSphere();
    const m = new THREE.MeshPhysicalMaterial({ color: 0x0a2a38, roughness: 0.09, metalness: 0, transparent: true, opacity: 0.94, envMapIntensity: 1.15, ior: 1.33 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.uniforms.uTime;
      const W = WAVES.map((w) => `w(vec2(${w.dx.toFixed(4)},${w.dz.toFixed(4)}),${w.k.toFixed(5)},${w.a.toFixed(4)},${w.w.toFixed(4)});`).join('');
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vW; varying float vF; vec3 dP; vec2 dN; vec2 gp; void w(vec2 d,float k,float a,float o){float f=k*dot(d,gp)-o*uTime,c=cos(f),q=sin(f);dP.y+=a*q;dP.xz-=0.*d*c;dN+=d*k*a*c;}`)
        .replace('#include <beginnormal_vertex>', `gp=(modelMatrix*vec4(position,1.)).xz; dP=vec3(0.); dN=vec2(0.); ${W} float fade=1.-smoothstep(500.,2600.,length(gp)); vF=dP.y; vec3 objectNormal=normalize(vec3(-dN.x*fade,1.,-dN.y*fade));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=position+dP*fade; vW=vec3(gp.x,0.,gp.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ); reflectVec = normalize( vec3( reflectVec.x, abs( reflectVec.y ) + 0.3, reflectVec.z ) );')) // open water mirrors the sky, never the photographed ground
        .replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vW; varying float vF;
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float rp(vec2 p){return vn(p*1.3+uTime*.7)*.5+vn(p*2.9-uTime*.9)*.25+vn(p*.33+uTime*.25)*1.2;}`)
        .replace('#include <normal_fragment_maps>', `float dd=length(vW-cameraPosition); float e=.12+dd*.004; float r0=rp(vW.xz); vec2 gr=vec2(rp(vW.xz+vec2(e,0.))-r0,rp(vW.xz+vec2(0.,e))-r0)/e; normal=normalize(normal+(viewMatrix*vec4(-gr.x,0.,-gr.y,0.)).xyz*.13/(1.+dd*.004));`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n float foam=smoothstep(.85,1.5,vF+vn(vW.xz*.9+uTime*.3)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.8,.82),foam*.5);`);
    };
    const s = new THREE.Mesh(g, m); s.position.y = this.seaLevel; s.name = 'sea'; s.receiveShadow = false; s.renderOrder = 1;
    return (this.water = s);
  }
}
const u0 = (u) => u || { value: new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) };

const WAVES = [[1, 0.25, 62, 0.55], [0.8, -0.6, 34, 0.28], [0.35, 1, 19, 0.14], [-0.5, 0.9, 11, 0.07]].map(([x, z, l, a]) => { const d = Math.hypot(x, z), k = 2 * Math.PI / l; return { dx: x / d, dz: z / d, k, a, w: Math.sqrt(9.81 * k) }; });
/** same waves on the CPU so that ships ride exactly the surface that is drawn */
export function waveHeight(x, z, t) { let h = 0; for (const w of WAVES) h += w.a * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * t); return h; }
