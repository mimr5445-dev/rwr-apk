import * as THREE from 'three';
import { texture } from '../lib/loaders.js';
import { rng, clamp } from '../lib/util.js';

/**
 * Every particle is a closed-form function of film time, so scrubbing, slow playback and frame-by-frame export always
 * show exactly the same picture. The vertex shader integrates drag and gravity analytically.
 */
const VERT = `
attribute vec3 iP; attribute vec3 iV; attribute vec4 iL; attribute vec4 iM; attribute vec4 iC; attribute vec3 iE;
uniform float uT; uniform vec3 uWind; varying vec2 vU; varying vec4 vC; varying float vA; varying float vG; varying float vDist; varying float vH;
void main(){
  float age=uT-iL.x, k=age/iL.y;
  if(age<0.||k>=1.){gl_Position=vec4(2.,2.,2.,0.);return;}
  float d=max(iM.x,1e-3), e=(1.-exp(-d*age))/d;
  vec3 p=iP+iV*e+vec3(0.,-iM.y,0.)*(age-e)/d+uWind*(age-e)*step(iM.y,1.);
  float s=mix(iL.z,iL.w,1.-pow(1.-k,2.2));
  vec4 mv=viewMatrix*vec4(p,1.); vec2 q=position.xy;
  if(iE.y>.5){ vec3 v=iV*exp(-d*age)+vec3(0.,-iM.y*e,0.); vec3 vv=(viewMatrix*vec4(v,0.)).xyz; vec2 a=normalize(vv.xy+1e-5); float len=s*(1.+length(v)*iE.y*.02); mv.xy+=a*q.y*len+vec2(-a.y,a.x)*q.x*s; }
  else { float a=iM.z+iM.w*age, c=cos(a), n=sin(a); mv.xy+=mat2(c,n,-n,c)*q*s; }
  vU=uv; vA=k; vC=iC; vG=iE.x+k; vDist=-mv.z; vH=(cameraPosition.y+dot(vec3(viewMatrix[1][0],viewMatrix[1][1],viewMatrix[1][2]),mv.xyz)-iE.z)/max(s,.05); gl_Position=projectionMatrix*mv;
}`;
const FRAG = {
  book: `uniform vec2 uGrid; uniform float uLoop;
    vec4 frame(float f){float n=uGrid.x*uGrid.y;f=mod(f,n);vec2 c=vec2(mod(f,uGrid.x),floor(f/uGrid.x));return texture2D(tMap,vec2((c.x+vU.x)/uGrid.x,1.-(c.y+1.-vU.y)/uGrid.y));}
    vec4 tex(){float n=uGrid.x*uGrid.y; float f=uLoop>0.?(vG)*uLoop*n:min(vA,.999)*(n-1.); return mix(frame(floor(f)),frame(floor(f)+1.),fract(f));}`,
};
function material(kind, uniforms) {
  const common = `uniform sampler2D tMap; uniform vec3 uSun,uAmb,uFog; uniform float uFogD; varying vec2 vU; varying vec4 vC; varying float vA,vG,vDist,vH;`;
  const fog = `float fg=1.-exp(-uFogD*uFogD*vDist*vDist);`;
  const body = {
    smoke: `vec4 t=tex(); float a=t.a*vC.a*smoothstep(0.,.07,vA)*(1.-smoothstep(.35,1.,vA)); a*=smoothstep(.3,2.,vDist)*smoothstep(0.,.32,vH); if(a<.004)discard;
      float l=clamp(sqrt(dot(t.rgb,vec3(.33)))/.3,.35,1.5); vec3 c=(vC.rgb*.86+.035)*(uAmb*(.75+.3*l)+uSun*(.3+.8*l*smoothstep(-.1,1.1,vU.y))); ${fog} gl_FragColor=vec4(mix(c,uFog,fg),a);`,
    fire: `vec4 t=tex(); if(t.a<.01)discard; float h=dot(t.rgb,vec3(.4,.5,.1)); vec3 c=mix((sqrt(t.rgb)*.42+.03)*(uAmb*.8+uSun*(.25+.4*vU.y)), t.rgb*t.rgb*vC.rgb*5.5, smoothstep(.12,.5,h)); ${fog} gl_FragColor=vec4(mix(c,uFog,fg),t.a*vC.a*(1.-smoothstep(.75,1.,vA))*smoothstep(0.,.2,vH));`,
    flame: `vec4 t=tex(); gl_FragColor=vec4(t.rgb*t.rgb*vC.rgb*3.6*vC.a*smoothstep(0.,.1,vA)*(1.-smoothstep(.7,1.,vA)),0.);`,
    glow: `float r=length(vU-.5)*2.; float g=pow(max(0.,1.-r),2.2); gl_FragColor=vec4(vC.rgb*g*vC.a*(1.-vA),0.);`,
    streak: `float g=pow(max(0.,1.-abs(vU.x-.5)*2.),1.5)*smoothstep(0.,.3,vU.y)*smoothstep(1.,.75,vU.y); gl_FragColor=vec4(vC.rgb*g*vC.a*(1.-vA*vA),0.);`,
    clod: `float r=length((vU-.5)*vec2(2.,2.3)); if(r>.9)discard; vec3 c=vC.rgb*(uAmb*.6+uSun*.6*(.5+vU.y)); ${fog} gl_FragColor=vec4(mix(c,uFog,fg),smoothstep(.9,.7,r));`,
    ring: `float r=length(vU-.5)*2.; float g=smoothstep(.74,.93,r)*smoothstep(1.,.95,r); gl_FragColor=vec4(vC.rgb*uAmb,g*vC.a*(1.-vA)*(1.-vA));`,
  }[kind];
  const book = ['smoke', 'fire', 'flame'].includes(kind) ? FRAG.book : '';
  return new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `precision highp float;${common}${book}\nvoid main(){${body}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: ['flame', 'glow', 'streak'].includes(kind) ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide });
}

const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
class Emitter {
  constructor(floor = -1e6) { this.floor = floor; this.d = {}; this.t0 = 1e9; this.t1 = -1e9; }
  add(kind, { p, v = [0, 0, 0], t, life, s0, s1, drag = 1, g = 0, rot = 0, spin = 0, c = [1, 1, 1], a = 1, ph = 0, streak = 0, floor }) {
    const o = (this.d[kind] ??= { iP: [], iV: [], iL: [], iM: [], iC: [], iE: [], t0: 1e9, t1: -1e9 });
    o.iP.push(...p); o.iV.push(...v); o.iL.push(t, life, s0, s1); o.iM.push(drag, g, rot, spin); o.iC.push(...c, a); o.iE.push(ph, streak, floor ?? this.floor);
    o.t0 = Math.min(o.t0, t); o.t1 = Math.max(o.t1, t + life);
  }
}

const quad = new THREE.PlaneGeometry(1, 1);
export class FX {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const T = (f) => { const t = texture('world/fx/' + f + '.webp', { srgb: true, repeat: false }); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = false; return t; };
    this.shared = { uT: { value: 0 }, uWind: { value: new THREE.Vector3(1.4, 0, 0.7) }, uSun: { value: new THREE.Color(1, 0.95, 0.85) }, uAmb: { value: new THREE.Color(0.5, 0.55, 0.62) }, uFog: { value: new THREE.Color(0.7, 0.75, 0.8) }, uFogD: { value: 0 } };
    const M = (kind, extra) => material(kind, { ...this.shared, ...extra });
    const smoke = T('wispysmoke02_8x8'), ex = T('explosion01_5x5'), fl = T('flame03_16x4');
    this.mats = {
      smoke: M('smoke', { tMap: { value: smoke }, uGrid: { value: new THREE.Vector2(8, 8) }, uLoop: { value: 1 } }),
      fire: M('fire', { tMap: { value: ex }, uGrid: { value: new THREE.Vector2(5, 5) }, uLoop: { value: 0 } }),
      flame: M('flame', { tMap: { value: fl }, uGrid: { value: new THREE.Vector2(16, 4) }, uLoop: { value: 0.7 } }),
      glow: M('glow', {}), streak: M('streak', {}), clod: M('clod', {}), ring: M('ring', {}),
    };
    this.order = { ring: 2, clod: 3, smoke: 4, fire: 5, flame: 6, streak: 7, glow: 8 };
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa040, 0, 0, 1.6); this.group.add(l); return l; });
    this.flashes = []; this.decals = []; this.meshes = [];
    this.decalMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uA: { value: 1 } },
      vertexShader: 'varying vec2 vU; varying float vS; attribute float seed; void main(){vU=uv;vS=seed;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vU; varying float vS; float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){vec2 p=vU*2.-1.;float r=length(p),a=atan(p.y,p.x);float w=n(vec2(a*3.+vS,vS))*.35+n(p*6.+vS)*.25;float m=1.-smoothstep(.25,.95,r+w*.55);gl_FragColor=vec4(vec3(.035,.03,.025),m*.82);}' });
  }
  clear() { for (const m of this.meshes) { m.geometry.dispose(); m.removeFromParent(); } for (const d of this.decals) { d.geometry.dispose(); d.removeFromParent(); } this.meshes = []; this.decals = []; this.flashes = []; }

  commit(em) {
    for (const kind in em.d) {
      const o = em.d[kind], g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; g.attributes.uv = quad.attributes.uv;
      for (const [k, n] of [['iP', 3], ['iV', 3], ['iL', 4], ['iM', 4], ['iC', 4], ['iE', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(o[k]), n));
      g.instanceCount = o.iE.length / 3;
      const m = new THREE.Mesh(g, this.mats[kind]); m.frustumCulled = false; m.renderOrder = 10 + this.order[kind]; m.userData = { t0: o.t0, t1: o.t1 }; m.visible = false;
      this.group.add(m); this.meshes.push(m);
    }
  }

  /** @param kg TNT equivalent; kind: ground | air | water */
  explosion(t, p, kg, kind = 'ground', seed = 1, dust = [0.62, 0.52, 0.4], floor = p.y) {
    const E = new Emitter(kind === 'air' ? -1e6 : floor - 0.1), R = rng(seed), w = Math.cbrt(kg), S = 1.7 * w; // fireball radius of a surface burst scales with W^(1/3)
    const rn = (a = 1) => (R() * 2 - 1) * a, P = [p.x, p.y, p.z];
    E.add('glow', { p: [p.x, p.y + S * 0.5, p.z], t, life: 0.16, s0: S * 9, s1: S * 5, c: [6, 4, 2.4] });
    const n = Math.round(clamp(5 + w * 1.6, 5, 16));
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, q = R() * S * 0.45;
      E.add('fire', { p: [p.x + Math.cos(a) * q, p.y + S * (0.35 + R() * 0.45), p.z + Math.sin(a) * q], v: [Math.cos(a) * S * 1.6, S * (0.8 + R() * 1.8), Math.sin(a) * S * 1.6], t: t + R() * 0.07, life: 0.9 + R() * 0.7 + w * 0.1, s0: S * (1.2 + R()), s1: S * (2.8 + R() * 1.4), drag: 2.2, g: -1, rot: rn(3.1), spin: rn(0.3), c: [1, 0.86, 0.7] });
    }
    const dk = [0.2, 0.185, 0.17], ns = Math.round(clamp(14 + w * 5, 14, 60));
    for (let i = 0; i < ns; i++) { // dark column
      const h = R(), a = R() * 6.28;
      E.add('smoke', { p: [p.x + rn(S * 0.5), p.y + S * (0.3 + h * 1.2), p.z + rn(S * 0.5)], v: [Math.cos(a) * S * 0.9, S * (1.2 + h * 3.6), Math.sin(a) * S * 0.9], t: t + 0.12 + R() * 0.5, life: 4 + R() * 6 + w, s0: S * 0.9, s1: S * (3.4 + R() * 2.6), drag: 1.1, g: -0.5, rot: rn(3.1), spin: rn(0.25), c: sh(dk, 0.8 + R() * 0.8), a: 0.85, ph: R() });
    }
    if (kind === 'ground') {
      const nd = Math.round(clamp(22 + w * 7, 22, 80));
      for (let i = 0; i < nd; i++) { // dust skirt running outwards along the ground
        const a = i / nd * 6.28 + rn(0.1), sp = S * (5 + R() * 5), up = R() ** 2 * S * 5;
        E.add('smoke', { p: [p.x + Math.cos(a) * S * 0.4, p.y + 0.3 + R() * 0.4, p.z + Math.sin(a) * S * 0.4], v: [Math.cos(a) * sp, up + 0.5, Math.sin(a) * sp], t: t + R() * 0.05, life: 3 + R() * 5, s0: S * 0.5, s1: S * (2.4 + R() * 2.2), drag: 2.6, g: 0.25, rot: rn(3.1), spin: rn(0.2), c: sh(dust, 0.75 + R() * 0.35), a: 0.55, ph: R() });
      }
      for (let i = 0; i < clamp(26 + w * 16, 26, 160); i++) { // earth thrown up
        const a = R() * 6.28, e = 0.5 + R(), sp = (6 + R() * 13) * Math.sqrt(w);
        E.add('clod', { p: [p.x + rn(S * 0.2), p.y + 0.1, p.z + rn(S * 0.2)], v: [Math.cos(a) * sp * Math.cos(e), sp * Math.sin(e), Math.sin(a) * sp * Math.cos(e)], t, life: 1 + R() * 1.6, s0: 0.05 + R() * 0.16, s1: 0.05 + R() * 0.12, drag: 0.35, g: 9.81, rot: rn(3), spin: rn(9), c: sh(dust, 0.35 + R() * 0.4) });
      }
      E.add('ring', { p: [p.x, p.y + S * 0.6, p.z], t: t + 0.01, life: 0.32, s0: S, s1: S * 26, c: [1.3, 1.3, 1.3], a: 0.16 });
      { const sz = S * (w < 0.8 ? 1.3 : 2.3); if (!this.decals.some((d) => d.p && d.size >= sz * 0.8 && Math.hypot(d.p.x - p.x, d.p.z - p.z) < d.size * 0.5)) this.decal(t, p, sz, seed); } // a burst on one spot leaves one mark
    } else if (kind === 'water') {
      for (let i = 0; i < 70; i++) { const a = R() * 6.28, q = R() * S * 0.8; E.add('smoke', { p: [p.x + Math.cos(a) * q, p.y, p.z + Math.sin(a) * q], v: [Math.cos(a) * S * 0.8, S * (6 + R() * 13), Math.sin(a) * S * 0.8], t: t + R() * 0.2, life: 2.4 + R() * 2.4, s0: S * 0.5, s1: S * (1.4 + R() * 1.6), drag: 0.75, g: 5.5, rot: rn(3), c: [0.95, 0.98, 1], a: 0.75, ph: R() }); }
    }
    for (let i = 0; i < clamp(30 + w * 14, 30, 130); i++) { // incandescent fragments
      const a = R() * 6.28, z = kind === 'air' ? rn() : R(), q = Math.sqrt(1 - z * z), sp = (14 + R() * 42) * Math.sqrt(w);
      E.add('streak', { p: P, v: [Math.cos(a) * q * sp, z * sp, Math.sin(a) * q * sp], t: t + 0.01, life: 0.3 + R() * 0.9, s0: 0.05 + 0.02 * w, s1: 0.02, drag: 1.5, g: 9.81, c: [5, 2.3 + R(), 0.7], streak: 2 });
    }
    this.commit(E); this.flashes.push({ t, p: new THREE.Vector3(p.x, p.y + S * 0.8, p.z), i: 420 * kg ** 0.66 + 300, d: 0.35 + 0.06 * w, c: 0xffa860 });
  }

  /** a long-burning wreck */
  burn(t, t1, at, size, seed = 1, floor) {
    const E = new Emitter(floor ?? at(t1).y - size * 0.4), R = rng(seed), rn = (a = 1) => (R() * 2 - 1) * a;
    const end = Math.min(t1, t + 90), step = 0.09;
    for (let s = t; s < end; s += step) {
      const p = at(s), q = clamp((s - t) / 1.5, 0.3, 1);
      if (R() < 0.75) E.add('flame', { p: [p.x + rn(size * 0.55), p.y + size * (0.42 + R() * 0.25), p.z + rn(size * 0.55)], v: [0, 0.9, 0], t: s, life: 0.8 + R() * 0.7, s0: size * 0.55 * q, s1: size * (0.9 + R() * 0.6) * q, drag: 0.6, g: -1.2, spin: rn(0.15), c: [1, 0.72, 0.5], ph: R() });
      if (R() < 0.62) E.add('smoke', { p: [p.x + rn(size * 0.35), p.y + size * 0.8, p.z + rn(size * 0.35)], v: [rn(0.6), 2.6 + R() * 1.8, rn(0.6)], t: s + 0.1, life: 8 + R() * 7, s0: size * 0.55, s1: size * (3.4 + R() * 2.4), drag: 0.35, g: -0.22, rot: rn(3), spin: rn(0.2), c: [0.13, 0.12, 0.112], a: 0.66 * q, ph: R() });
      if (R() < 0.2) E.add('streak', { p: [p.x + rn(size * 0.4), p.y + size * 0.6, p.z + rn(size * 0.4)], v: [rn(1.5), 3 + R() * 4, rn(1.5)], t: s, life: 0.8 + R() * 1.4, s0: 0.03, s1: 0.01, drag: 0.8, g: -1, c: [4, 1.8, 0.5], streak: 1 });
    }
    this.commit(E); this.flashes.push({ t, p: at(t).clone().add(new THREE.Vector3(0, size, 0)), i: 60 * size, d: end - t, c: 0xff8030, hold: true, at });
  }

  /**
   * Muzzle blast. power 0.2 rifle … 8 tank gun. p is the mouth of the barrel, d the line the bore points along:
   * the flame is a cone standing on the muzzle, the smoke is driven forward out of it, small arms throw their brass.
   */
  muzzle(E, t, p, d, power, seed) {
    const R = rng(seed), rn = (a) => (R() * 2 - 1) * a, s = power, big = s > 1;
    const at = (k, o = 0) => [p.x + d.x * k, p.y + d.y * k + o, p.z + d.z * k], u = 0.125 * s + 0.055; // u: half the width of the flame, in metres
    // the white-hot core, standing on the muzzle, and the cone of flame along the bore
    E.add('glow', { p: at(u * 0.5), t, life: 0.05 + 0.014 * s, s0: u * 1.2, s1: u * 0.55, c: [6, 3.6, 1.6] });
    const jets = big ? 8 : 2;
    for (let i = 0; i < jets; i++) {
      const k = (i + 0.5) / jets, r = u * (1.05 - 0.62 * k);
      E.add('glow', { p: at(u * (1.1 + k * 2.6)), t: t + 0.004 * i, life: 0.05 + 0.015 * s * (1 - k * 0.5), s0: r * 1.15, s1: r * 0.45, c: [5 - 2.2 * k, 2.6 - 1.3 * k, 0.9 - 0.5 * k] });
    }
    for (let i = 0; i < 3 + s * 2; i++) { // sparks, thrown forward in a narrow cone, not in every direction
      const c = 1.4 + R() * 1.2, sp = 12 * s ** 0.5;
      E.add('streak', { p: at(u * 0.4), v: [(d.x + rn(0.14) * c) * sp, (d.y + rn(0.14) * c) * sp, (d.z + rn(0.14) * c) * sp], t, life: 0.04 + 0.02 * s, s0: 0.03 * s + 0.012, s1: 0.008, drag: 5, g: 0, c: [5, 2.6, 0.9], streak: 4 });
    }
    const n = big ? Math.round(12 + s * 5) : 2;
    for (let i = 0; i < n; i++) { // powder smoke: it leaves the bore first and only then spreads and rises
      const f = (2 + R() * 6) * s ** 0.6, spr = big ? 0.2 + R() * 0.4 : 0.3 + R() * 0.4;
      E.add('smoke', { p: at(u * (0.4 + R() * 1.4)), v: [d.x * f + rn(s * spr * 0.5), d.y * f + rn(s * spr * 0.25) + 0.25, d.z * f + rn(s * spr * 0.5)], t: t + 0.012, life: big ? 1.2 + R() * 2.2 : 0.45 + R() * 0.5, s0: 0.08 * s + 0.05, s1: big ? s * (0.26 + R() * 0.3) : 0.18 + s * 0.45, drag: 3.4, g: -0.3, rot: rn(3), c: [0.72, 0.7, 0.67], a: big ? 0.5 : 0.16, ph: R() });
    }
    if (!big) { // spent case, flicked out to the right of the weapon, and a wisp of smoke from the breech
      const rx = -d.z, rz = d.x, l = Math.hypot(rx, rz) || 1;
      if (s > 0.18) E.add('clod', { p: at(-0.1, 0.02), v: [(rx / l) * (1.1 + R() * 0.7), 1.5 + R() * 1.2, (rz / l) * (1.1 + R() * 0.7)], t: t + 0.03, life: 0.9, s0: 0.018, s1: 0.014, drag: 0.5, g: 9.81, rot: rn(3), spin: rn(22), c: [0.62, 0.45, 0.14] });
      E.add('smoke', { p: at(-0.12), v: [d.x * 0.5 + rn(0.15), 0.35 + R() * 0.3, d.z * 0.5 + rn(0.15)], t: t + 0.05, life: 0.7 + R() * 0.7, s0: 0.05, s1: 0.34, drag: 2.4, g: -0.15, rot: rn(3), c: [0.78, 0.77, 0.75], a: 0.16, ph: R() });
    }
    if (s > 0.8) this.flashes.push({ t, p: new THREE.Vector3(p.x + d.x * u * 2, p.y + d.y * u * 2, p.z + d.z * u * 2), i: 70 * s * s, d: 0.09, c: 0xffc080 });
  }
  /** the blast that comes out of the back of a launch tube, and the dust it raises */
  backblast(E, t, p, d, size, seed) {
    const R = rng(seed), rn = (a) => (R() * 2 - 1) * a, s = size, at = (k) => [p.x - d.x * k, p.y - d.y * k, p.z - d.z * k];
    const u = 0.1 * s + 0.05;
    E.add('glow', { p: at(u * 1.2), t, life: 0.07 + 0.02 * s, s0: u * 2.2, s1: u * 0.9, c: [5, 3.1, 1.3] });
    for (let i = 0; i < 10; i++) { const k = R(); E.add('smoke', { p: at(u * (1 + k * 2)), v: [-d.x * (3 + R() * 7) * s ** 0.5 + rn(s * 0.5), -d.y * 2 + 0.4 + R() * 1.2, -d.z * (3 + R() * 7) * s ** 0.5 + rn(s * 0.5)], t: t + R() * 0.06, life: 1.6 + R() * 2.4, s0: u * 1.2, s1: u * (3 + R() * 3), drag: 2.8, g: -0.2, rot: rn(3), c: [0.8, 0.78, 0.74], a: 0.42, ph: R() }); }
    this.flashes.push({ t, p: new THREE.Vector3(...at(u * 2)), i: 30 * s * s, d: 0.12, c: 0xffb070 });
  }
  /** the jet of a rocket motor at the nozzle, burning from the first frame of the launch */
  nozzle(E, t, t1, pos, back, size) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), step = 0.016;
    for (let s = t; s < t1; s += step) {
      pos(s, a); pos(s + 0.02, b); b.sub(a); const l = b.length(); if (l < 1e-6) continue; b.multiplyScalar(1 / l);
      const k = 1 - Math.min(1, (s - t) / Math.max(t1 - t, 1e-3)) * 0.35;
      E.add('glow', { p: [a.x - b.x * size * 1.1, a.y - b.y * size * 1.1, a.z - b.z * size * 1.1], v: [0, 0, 0], t: s, life: step * 2, s0: size * 1.5 * k, s1: size * 0.9 * k, drag: 0.001, c: [6, 3.4, 1.4] });
      E.add('glow', { p: [a.x - b.x * size * 2.2, a.y - b.y * size * 2.2, a.z - b.z * size * 2.2], v: [0, 0, 0], t: s, life: step * 1.6, s0: size * 0.9 * k, s1: size * 0.5 * k, drag: 0.001, c: [4.2, 1.7, 0.5] });
    }
    void back;
  }
  /** back-blast and dust kicked up by a heavy shot or launch */
  dustKick(E, t, p, size, seed, col = [0.62, 0.52, 0.4], n = 22) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) { const a = R() * 6.28, v = size * (1.5 + R() * 2.5); E.add('smoke', { p: [p.x + Math.cos(a) * size * 0.4, p.y + 0.15, p.z + Math.sin(a) * size * 0.4], v: [Math.cos(a) * v, 0.6 + R(), Math.sin(a) * v], t: t + R() * 0.1, life: 2 + R() * 3, s0: size * 0.3, s1: size * (1 + R()), drag: 2.4, g: 0.1, rot: R() * 6, c: col, a: 0.36, ph: R(), floor: p.y - 0.1 }); }
  }
  impact(E, t, p, seed, metal, col = [0.62, 0.52, 0.4], s = 1) {
    const R = rng(seed), rn = (a) => (R() * 2 - 1) * a;
    if (metal) for (let i = 0; i < 9; i++) E.add('streak', { p: [p.x, p.y, p.z], v: [rn(9), 2 + R() * 8, rn(9)], t, life: 0.15 + R() * 0.35, s0: 0.022, s1: 0.01, drag: 1, g: 9.8, c: [5, 3, 1.2], streak: 3 });
    else { for (let i = 0; i < 4; i++) E.add('smoke', { p: [p.x, p.y + 0.05, p.z], v: [rn(0.8), (2 + R() * 3.4) * s, rn(0.8)], t, life: 0.7 + R() * 0.9, s0: 0.12 * s, s1: (0.6 + R() * 0.7) * s, drag: 2.8, g: 0.8, rot: rn(3), c: col, a: 0.5, ph: R(), floor: p.y - 0.1 }); for (let i = 0; i < 6; i++) E.add('clod', { p: [p.x, p.y, p.z], v: [rn(1.8), 2 + R() * 4, rn(1.8)], t, life: 0.8, s0: 0.025 * s, s1: 0.02 * s, drag: 0.3, g: 9.8, c: sh(col, 0.5) }); }
  }
  tracer(E, t0, t1, a, b, col = [6, 2.6, 0.8], w = 0.05) { const T = Math.max(t1 - t0, 0.02); E.add('streak', { p: [a.x, a.y, a.z], v: [(b.x - a.x) / T, (b.y - a.y) / T, (b.z - a.z) / T], t: t0, life: T, s0: w, s1: w, drag: 0.001, g: 0, c: col, streak: 5 }); }
  /** rocket motor: flame at the nozzle and a lasting smoke trail. pos(t) gives the missile position */
  trail(t0, t1, pos, size, seed, burn = 1e9, white = 0.85) {
    const E = new Emitter(), R = rng(seed), rn = (a) => (R() * 2 - 1) * a, a = new THREE.Vector3(), b = new THREE.Vector3();
    const len = Math.min(t1 - t0, burn), M = 240, S = [0]; let L = 0; pos(t0, a);
    for (let i = 1; i <= M; i++) { pos(t0 + len * i / M, b); L += a.distanceTo(b); S.push(L); a.copy(b); }
    const n = Math.round(clamp(L / (size * 1.1), 60, 1100)), gap = L / n; let j = 0;
    for (let i = 0; i < n; i++) { // evenly spaced along the path, so the plume never breaks into beads
      const d = (i + R()) * gap; while (j < M - 1 && S[j + 1] < d) j++; const s = t0 + len * (j + (d - S[j]) / Math.max(S[j + 1] - S[j], 1e-4)) / M; pos(s, a); const old = s - t0 < 0.5 ? 1.7 : 1, w = Math.max(size * 0.7, gap * 0.75);
      E.add('smoke', { p: [a.x + rn(size * 0.15), a.y + rn(size * 0.15), a.z + rn(size * 0.15)], v: [rn(size * 0.6), rn(size * 0.6) + 0.2, rn(size * 0.6)], t: s, life: 5 + R() * 6, s0: w, s1: w + size * (2.6 + R() * 2.4) * old, drag: 1.4, g: -0.1, rot: rn(3), spin: rn(0.3), c: [white, white, white * 1.01], a: 0.55, ph: R() });
    }
    const step = clamp(len / 420, 0.012, 0.04); for (let s = t0; s < t0 + len; s += step) { pos(s, a); pos(s + 0.02, b); b.sub(a).multiplyScalar(50); E.add('glow', { p: [a.x, a.y, a.z], v: [b.x, b.y, b.z], t: s, life: step * 1.6, s0: size * 3.4, s1: size * 2.6, drag: 0.001, c: [5, 3.2, 1.5] }); }
    this.commit(E); this.flashes.push({ t: t0, p: pos(t0, new THREE.Vector3()).clone(), i: 160 * size, d: len, c: 0xffb070, hold: true, at: (s) => pos(s, new THREE.Vector3()) });
  }
  /** dust behind moving vehicles: samples = [{t,p,speed}] */
  wheelDust(samples, size, seed, col = [0.66, 0.56, 0.43]) {
    if (!samples.length) return; const E = new Emitter(), R = rng(seed), rn = (a) => (R() * 2 - 1) * a;
    for (const s of samples) { const k = clamp((s.speed - 1.5) / 12, 0, 1); if (k <= 0 || R() > 0.35 + k) continue; E.add('smoke', { p: [s.p.x + rn(size * 0.5), s.p.y + 0.25, s.p.z + rn(size * 0.5)], v: [rn(0.8), 0.6 + R() * 1.2, rn(0.8)], t: s.t, life: 2.2 + R() * 3.4, s0: size * 0.35, s1: size * (1.2 + k * 1.8 + R()), drag: 1.2, g: -0.04, rot: rn(3), spin: rn(0.3), c: col, a: 0.1 + 0.27 * k, ph: R(), floor: s.p.y - 0.15 }); }
    this.commit(E);
  }
  emitter() { return new Emitter(); }
  decal(t, p, size, seed) { this.decals.push({ t, p: { x: p.x, y: p.y, z: p.z }, size, seed, geometry: { dispose() {} }, removeFromParent() {} }); }
  /** scorch marks hug the relief */
  buildDecals(height) {
    this.decals = this.decals.map((d) => {
      if (d.isMesh) return d; const n = 10, g = new THREE.PlaneGeometry(d.size * 2, d.size * 2, n, n), a = g.attributes.position; g.rotateX(-Math.PI / 2);
      for (let i = 0; i < a.count; i++) { const x = a.getX(i) + d.p.x, z = a.getZ(i) + d.p.z; a.setXYZ(i, x, height(x, z) + 0.03, z); }
      g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(a.count).fill(d.seed % 97), 1));
      const m = new THREE.Mesh(g, this.decalMat); m.renderOrder = 1; m.userData.t = d.t; m.visible = false; this.group.add(m); return m;
    });
  }
  update(t, cam, sky, quality = 1) {
    const u = this.shared; u.uT.value = t;
    if (sky) { u.uSun.value.copy(sky.sun.color).multiplyScalar(Math.min(1.2, sky.sun.intensity * 0.34)); const h = sky.horizon || u.uAmb.value; const e = sky.scene.environmentIntensity || 1, m = Math.max(h.r, h.g, h.b) || 1; u.uAmb.value.setRGB(h.r / m, h.g / m, h.b / m).multiplyScalar(clamp(0.55 * e * m * 1.6, 0.05, 0.75)); const f = sky.scene.fog; u.uFogD.value = f ? f.density : 0; if (f) u.uFog.value.copy(f.color); }
    for (const m of this.meshes) m.visible = t >= m.userData.t0 && t < m.userData.t1;
    for (const d of this.decals) if (d.isMesh) d.visible = t > d.userData.t + 0.1;
    const act = this.flashes.filter((f) => t >= f.t && t < f.t + f.d).map((f) => { const k = (t - f.t) / f.d; const i = f.hold ? f.i * (0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 17)) : f.i * (1 - k) ** 2; const p = f.at ? f.at(t) : f.p; return { i, p, c: f.c, s: i / (1 + p.distanceToSquared(cam)) }; }).sort((a, b) => b.s - a.s);
    this.lights.forEach((l, i) => { const f = act[i]; l.intensity = f ? f.i : 0; if (f) { l.position.copy(f.p); l.color.set(f.c); } });
  }
}
