import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { BASE, json, loadGLB, parseGLB, texture } from '../lib/loaders.js';
import { MotionLibrary, Motion } from '../rig/motion.js';
import { mapBones } from '../rig/bones.js';
import { db } from '../lib/store.js';
import { uid } from '../lib/util.js';
import { weldParts } from '../lib/merge.js';

export const KINDS = { characters: 'الشخصيات', vehicles: 'المركبات', aircraft: 'الطائرات', ships: 'السفن', props: 'المنشآت والعوائق', weapons: 'الأسلحة', missiles: 'الصواريخ' };
export const PAINTS = { '': 'الأصلي', '#b59b6e': 'صحراوي', '#5d6647': 'زيتوني', '#3f4a3a': 'غابات', '#7d8287': 'رمادي', '#cfcabb': 'شتوي', '#2f3235': 'أسود ليلي' };

const CLIP_AR = {
  idle: 'وقوف', walk: 'مشي', run: 'ركض', sprint: 'عدو سريع', aim_idle: 'تصويب', aim_walk: 'مشي مصوّباً', aim_run: 'ركض مصوّباً', aim_sprint: 'اندفاع مصوّباً', ready_idle: 'وقوف جاهز', ready_walk: 'مشي جاهز', ready_run: 'ركض جاهز', ready_sprint: 'اندفاع جاهز',
  crouch_idle: 'قرفصاء', crouch_walk: 'مشي قرفصاء', aim_crouch_idle: 'قرفصاء تصويب', aim_crouch_walk: 'قرفصاء تصويب متحرك', ready_crouch_idle: 'قرفصاء جاهز', ready_crouch_walk: 'قرفصاء جاهز متحرك', prone_idle: 'انبطاح', prone_crawl: 'زحف', death: 'سقوط قتيلاً', downed: 'مصاب على الأرض', heal: 'تضميد', hit: 'تلقي إصابة', interact: 'تشغيل جهاز', pickup: 'التقاط',
  jump_start: 'قفز — بداية', jump_loop: 'قفز — في الهواء', jump_land: 'قفز — هبوط', melee: 'ضربة قريبة', reload: 'تعبئة', revive_kneel: 'إسعاف راكعاً', revived: 'نهوض بعد إسعاف', shoot: 'إطلاق', slide_start: 'انزلاق — بداية', slide_loop: 'انزلاق', slide_exit: 'انزلاق — نهوض', throw: 'رمي قنبلة',
};
export function clipLabel(n) {
  if (CLIP_AR[n]) return CLIP_AR[n];
  const m = /^mocap_(walk|jog|run2?|crouch)_([FBLR])/.exec(n);
  if (m) return `${{ walk: 'مشي', jog: 'هرولة', run: 'ركض', run2: 'ركض خفيف', crouch: 'قرفصاء' }[m[1]]} ${{ F: 'للأمام', B: 'للخلف', L: 'يساراً', R: 'يميناً' }[m[2]]} (ملتقط)`;
  const c = { 'Crouch aim idle': 'قرفصاء تصويب', 'Crouch walk (aiming)': 'قرفصاء تصويب متحرك', 'Rifle idle (low ready)': 'وقوف والسلاح منخفض', 'Rifle run': 'ركض بالبندقية', 'Rifle sprint': 'عدو بالبندقية', 'Rifle strafe left (aiming)': 'خطو يساراً مصوّباً', 'Rifle strafe right (aiming)': 'خطو يميناً مصوّباً', 'Rifle walk (aiming)': 'مشي بالبندقية مصوّباً', 'Rifle walk back (aiming)': 'تراجع مصوّباً' }[n.replace(/_Armature$/, '')];
  return c ? c + ' (ملتقط)' : n;
}

export class Library {
  constructor() { this.items = new Map(); this.sounds = new Map(); this.motions = new MotionLibrary(); this.models = new Map(); }
  async load() {
    const [cat, au] = await Promise.all([json('catalog.json'), json('audio/audio.json')]);
    for (const it of cat.items) if (it.kind !== 'motions') this.items.set(it.id, { ...it, url: BASE + it.file, builtin: true });
    this.motionFiles = cat.items.filter((i) => i.kind === 'motions'); this.credits = [...cat.items, ...au.items];
    for (const s of au.items) this.sounds.set(s.id, { ...s, url: BASE + s.file, builtin: true });
    for (const it of await db.all('assets').catch(() => [])) this.register(it);
  }
  async loadMotions() {
    for (const m of this.motionFiles) { const g = await loadGLB(BASE + m.file); this.motions.addSource(g.scene, g.animations, { prefix: m.id === 'cmu_rifle' ? 'cmu:' : '', label: clipLabel, group: m.name }); }
    for (const m of await db.all('motions').catch(() => [])) this.motions.addMotion(new Motion(m), 'حركاتي');
  }
  register(rec) {
    const url = URL.createObjectURL(new Blob([rec.data], { type: rec.mime || '' }));
    if (rec.kind === 'sound') this.sounds.set(rec.id, { ...rec, data: null, url, category: 'imported' });
    else { this.models.delete(rec.id); this.items.set(rec.id, { ...rec, data: null, url }); }
  }
  async add(rec) { rec.id ??= uid('u_'); await db.put('assets', rec); this.register(rec); return rec.id; }
  async remove(id) { await db.del('assets', id); this.items.delete(id); this.sounds.delete(id); this.models.delete(id); }
  item(id) { return this.items.get(id); }
  list(kind) { return [...this.items.values()].filter((i) => i.kind === kind); }
  model(id) {
    if (!this.models.has(id)) {
      const it = this.items.get(id); if (!it) return Promise.reject(new Error('asset ' + id));
      this.models.set(id, loadGLB(it.url).then((g) => { prepare(g.scene, it); if (g.animations.length && it.kind === 'characters' && !it.builtin) this.motions.addSource(g.scene, g.animations, { prefix: id + ':', label: (n) => n, group: it.name, override: it.bones }); return g; }).catch((e) => { this.models.delete(id); throw e; }));
    }
    return this.models.get(id);
  }
}

// --- vehicle materials -------------------------------------------------------------------------------------------------
let armorN, armorR, grime, atlas;
const PAINTED = /^Paint_|^Hull|^Body|camo/i;
function prepare(root, it) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const surf = !!o.geometry.attributes._surf;
    for (const m of [].concat(o.material)) {
      if (m.userData.done) continue; m.userData.done = true; m.userData.surf = surf;
      if (m.name === 'Weapons_Atlas_1K') { atlas ??= ['c', 'n', 'orm'].map((k) => { const t = texture(`weapons/atlas_${k}.webp`, { srgb: k === 'c', aniso: 8 }); t.flipY = false; return t; }); m.color.set('#fff'); m.map = atlas[0]; m.normalMap = atlas[1]; m.roughnessMap = m.metalnessMap = atlas[2]; m.roughness = 1; m.metalness = 1; }
      if (it.foliage || m.alphaTest > 0 || (m.transparent && it.kind === 'props' && m.map)) { m.alphaTest = Math.max(m.alphaTest, 0.4); m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; }
      if (/^Window|^Glass|canopy|glass/i.test(m.name)) { m.transparent = false; m.roughness = 0.08; m.metalness = 0.6; m.color.multiplyScalar(0.35); }
    }
  });
}
/** gives painted steel its micro-relief, worn edges, cavity shading, dust and scorching */
function armour(m, st, tone) {
  armorN ??= texture('world/ground/armor_n.webp'); armorR ??= texture('world/ground/armor_r.webp'); grime ??= texture('world/ground/grime_c.webp');
  const c = m.clone(), painted = PAINTED.test(m.name) && !m.map, surf = m.userData.surf, rough = !m.map && !/window|glass|lamp|lens|blade/i.test(m.name);
  if (tone && (painted || (m.map && !/glass|canopy/i.test(m.name)))) c.color.multiplyScalar(tone); // some sources are far too dark or too pale in daylight
  c.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tN: { value: armorN }, tR: { value: armorR }, tG: { value: grime }, uBurn: st.burn, uPaint: st.paint, uPaintOn: st.paintOn, uDust: st.dust });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vON; varying vec4 vS; ${surf ? 'attribute vec4 _surf;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position; vON=normal; vS=${surf ? '_surf' : 'vec4(1.,0.,.5,1.)'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vON; varying vec4 vS; uniform sampler2D tN,tR,tG; uniform float uBurn,uPaintOn,uDust; uniform vec3 uPaint; uniform mat3 normalMatrix;
      vec3 tw(){vec3 w=pow(abs(normalize(vON)),vec3(4.));return w/(w.x+w.y+w.z);} vec4 tri(sampler2D t,float k){vec3 w=tw();return texture2D(t,vO.zy*k)*w.x+texture2D(t,vO.xz*k)*w.y+texture2D(t,vO.xy*k)*w.z;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${painted ? 'diffuseColor.rgb=mix(diffuseColor.rgb,uPaint*(.55+.9*dot(diffuseColor.rgb,vec3(.33))/max(.12,.38)),uPaintOn);' : ''}
        float gr=dot(tri(tG,.23).rgb,vec3(.33)); float up=normalize(vON).y;
        ${rough ? 'diffuseColor.rgb*=mix(.5,.95,gr); float du=uDust*smoothstep(.45,1.15,gr*.55+max(up,0.)*.22+vS.g*.14+smoothstep(1.3,.1,vO.y)*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.32,.225),du*.8);' : ''}
        ${painted && surf ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.29,.27),smoothstep(.93,1.,vS.r)*smoothstep(.62,.8,gr)*.35);' : ''}
        ${surf ? 'diffuseColor.rgb*=mix(.45,1.,clamp(vS.r,0.,1.));' : ''}
        float bk=uBurn*smoothstep(-.1,.5,uBurn*1.2-gr*.55+.1); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.018,.016,.015),vec3(.11,.055,.03),smoothstep(.55,.8,gr)),bk);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough ? 'roughnessFactor=clamp(roughnessFactor*mix(.95,1.3,tri(tR,.5).g)+.08,.35,1.);' : ''} roughnessFactor=mix(roughnessFactor,.95,uBurn);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${rough ? 'metalnessFactor*=.45;' : ''} metalnessFactor*=1.-uBurn;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${rough ? 'vec3 w3=tw(); vec3 a=texture2D(tN,vO.zy*.5).xyz*2.-1.,b=texture2D(tN,vO.xz*.5).xyz*2.-1.,d=texture2D(tN,vO.xy*.5).xyz*2.-1.; vec3 on=vec3(0.,a.y,a.x)*w3.x+vec3(b.x,0.,b.y)*w3.y+vec3(d.x,d.y,0.)*w3.z; normal=normalize(normal+normalMatrix*on*.35);' : ''}`);
  };
  c.customProgramCacheKey = () => `arm${+painted}${+surf}${+rough}`;
  return c;
}

const _b = new THREE.Box3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();
const NAMED = /^(Turret|Gun|Muzzle|Hull|AaRadarBar)$/i, ROTOR = /rotor|prop(eller)?$|^prop/i;
const isWheel = (o, it) => (it.builtin ? /^wheel/i : /wheel|tire|tyre/i).test(o.name);
/** the parts of a model that move by themselves, found the same way on the shared template and on every copy */
/** a node that holds other wheels (Wheels, RunningGear) is not a wheel: welding through it would swallow them all */
function onlyInner(list) {
  return list.filter((w) => !list.some((x) => { if (x === w) return false; for (let p = x.o.parent; p; p = p.parent) if (p === w.o) return true; return false; }));
}
function movingParts(root, it) {
  const wheels = [], rotors = [], n = {};
  root.traverse((o) => {
    if (NAMED.test(o.name)) n[o.name.toLowerCase()] ??= o;
    if (isWheel(o, it) && it.kind === 'vehicles') wheels.push({ o });
    if (ROTOR.test(o.name)) rotors.push({ o });
  });
  return { wheels: onlyInner(wheels), rotors: onlyInner(rotors), n };
}
const welded = new WeakSet();
/** weld the shared template once, so every copy of the model starts out with few draw calls instead of many */
function weldTemplate(gltf, it) {
  const root = gltf.scene; if (welded.has(root) || it.nodes) return; welded.add(root);
  const P = movingParts(root, it), keep = new Set([...P.wheels.map((w) => w.o), ...P.rotors.map((r) => r.o), ...Object.values(P.n).filter(Boolean)]);
  let saved = weldParts(root, keep);
  for (const w of P.wheels) saved += weldParts(w.o);
  for (const r of P.rotors) saved += weldParts(r.o);
  for (const n of Object.values(P.n)) if (n && !n.isMesh) saved += weldParts(n, keep);
  root.userData.saved = saved;
}
export class Machine {
  constructor(gltf, it) {
    this.it = it; this.object = new THREE.Group(); this.body = new THREE.Group(); this.object.add(this.body);
    weldTemplate(gltf, it);
    const root = this.model = cloneSkinned(gltf.scene); this.body.add(root);
    this.st = { burn: { value: 0 }, paint: { value: new THREE.Color(0.5, 0.4, 0.3) }, paintOn: { value: 0 }, dust: { value: it.kind === 'vehicles' ? 0.55 : 0 } };
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
    let k = it.length ? it.length / Math.max(size.x, size.z) : 1;
    if (it.length && size.x > size.z * 1.5 && !it.builtin) root.rotation.y = -Math.PI / 2;
    if (it.fit) k = it.fit; if (it.turn) root.rotation.y += it.turn;
    root.scale.multiplyScalar(k); root.updateMatrixWorld(true); box.setFromObject(root);
    if (it.kind !== 'ships' && it.kind !== 'missiles' && (!it.builtin || Math.abs(box.min.y) > 0.4) && it.kind !== 'aircraft') root.position.y -= box.min.y;
    root.updateMatrixWorld(true); this.box = box.setFromObject(root); this.half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).toArray(); this.center = box.getCenter(new THREE.Vector3()).toArray();
    const mats = new Map(); this.wheels = []; this.rotors = []; this.n = {};
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true; o.material = Array.isArray(o.material) ? o.material.map((m) => this.#mat(mats, m)) : this.#mat(mats, o.material);
        if (it.id === 'uh60' || it.kind === 'props') o.frustumCulled = true;
      }
      const n = o.name;
      if (NAMED.test(n)) this.n[n.toLowerCase()] ??= o;
      if (isWheel(o, it) && it.kind === 'vehicles') { _b.setFromObject(o); const c = _b.getCenter(new THREE.Vector3()), r = Math.max(_b.max.y - _b.min.y, 0.1) / 2; this.wheels.push({ o, r, c, left: c.x > 0, rest: o.quaternion.clone(), pos: o.position.clone() }); }
      if (ROTOR.test(n)) this.rotors.push({ o, rest: o.quaternion.clone(), axis: /tail/i.test(n) ? 'x' : /main|top/i.test(n) ? 'y' : 'z' });
    });
    if (it.nodes) this.#parts(it.nodes, root);
    // a node that merely holds the wheels (Wheels, RunningGear) is not a wheel itself: turning it would swing the whole assembly
    this.wheels = onlyInner(this.wheels); this.rotors = onlyInner(this.rotors);
    this.wheels.sort((a, b) => b.c.z - a.c.z);
    const zs = this.wheels.map((w) => w.c.z); this.zMid = zs.length ? (Math.max(...zs) + Math.min(...zs)) / 2 : 0;
    for (const k2 of ['turret', 'gun']) if (this.n[k2]) this.n[k2].userData.rest = this.n[k2].quaternion.clone();
    if (this.n.gun) { this.gunLocal = this.n.gun.position.clone(); }
    this.mats = mats; this.radius = Math.hypot(...this.half);
    this.weld();
  }
  /**
   * Weld the pieces that never move against each other: one mesh per material instead of one per bolt.
   * Turret, gun, radar bar, every wheel and every rotor keep their own node and are welded only inside themselves,
   * so they still turn where they always turned. This is what makes a scene with many vehicles affordable on a phone.
   */
  weld() {
    const keep = new Set(), named = new Set(Object.values(this.n).filter(Boolean));
    for (const w of this.wheels) keep.add(w.o);
    for (const r of this.rotors) keep.add(r.o);
    for (const n of named) keep.add(n);
    this.saved = 0;
    this.saved += weldParts(this.model, keep);            // hull, and everything rigidly bolted to it
    for (const w of this.wheels) this.saved += weldParts(w.o);   // the parts of one wheel, together
    for (const r of this.rotors) this.saved += weldParts(r.o);
    for (const n of named) if (n.isObject3D && !n.isMesh) this.saved += weldParts(n, keep); // turret and gun, each on its own
    return this.saved;
  }
  /** imported models: named parts get a pivot at their own centre so that they turn in place */
  #parts(N, root) {
    const piv = (name, end) => { const o = name && root.getObjectByName(name); if (!o) return null; _b.setFromObject(o); const c = _b.getCenter(new THREE.Vector3()); if (end) c.z = _b.min.z; const g = new THREE.Group(); this.object.updateMatrixWorld(true); const par = end === 'gun' && this.n.turret ? this.n.turret : this.body; par.updateWorldMatrix(true, false); g.position.copy(par.worldToLocal(c)); par.add(g); g.updateMatrixWorld(true); g.attach(o); return g; };
    if (N.turret) this.n.turret = piv(N.turret) || this.n.turret; if (N.gun) this.n.gun = piv(N.gun, 'gun') || this.n.gun;
    for (const [k, axis] of [['rotor', 'y'], ['tail', 'x']]) if (N[k]) { const g = piv(N[k]); if (g) { this.rotors = this.rotors.filter((r) => { for (let p = r.o; p; p = p.parent) if (p === g) return false; return true; }); this.rotors.push({ o: g, rest: g.quaternion.clone(), axis }); } }
  }
  #mat(map, m) { if (!map.has(m)) map.set(m, ['vehicles', 'aircraft', 'ships'].includes(this.it.kind) ? armour(m, this.st, this.it.tone) : m); return map.get(m); }
  paint(hex) { this.st.paintOn.value = hex ? 1 : 0; if (hex) this.st.paint.value.set(hex); }
  aim(yaw, pitch) {
    const { turret, gun } = this.n;
    if (turret) turret.quaternion.setFromAxisAngle(_v.set(0, 1, 0), yaw).premultiply(turret.userData.rest);
    if (gun) gun.quaternion.setFromAxisAngle(_v.set(1, 0, 0), -pitch).premultiply(gun.userData.rest);
  }
  /**
   * The mouth of the barrel — or of the launch tube — in world space, and the line the projectile leaves along.
   * o (optional) is the ordnance that is about to be fired; it decides where an unnamed launcher is assumed to be.
   */
  muzzle(p, d, o) {
    const { muzzle, gun, turret } = this.n, up = o ? Machine.elev(o) : 0;
    this.object.updateWorldMatrix(true, true);
    if (muzzle && gun) { // both named: the bore is the line from the trunnion to the mouth, which is right even if the nodes are oddly turned
      muzzle.getWorldPosition(p); gun.getWorldPosition(_v2); d.copy(p).sub(_v2);
      if (d.lengthSq() > 1e-8) { d.normalize(); return p; }
    }
    if (muzzle) { muzzle.getWorldPosition(p); muzzle.getWorldDirection(d); if (d.lengthSq() > 1e-8) { d.normalize(); return p; } }
    if (gun) { gun.getWorldDirection(d).normalize(); p.copy(this.#front(gun)).applyMatrix4(gun.matrixWorld); return p; }
    // nothing is named: take the front of the vehicle, at the height and the tilt the weapon would have
    const h = this.half, c = this.center, missile = o && (o.mode === 'missile' || o.mode === 'bomb');
    p.set(0, c[1] + h[1] * (missile ? 0.86 : 0.3), c[2] + h[2] * (missile ? 0.15 : 0.9)).applyMatrix4(this.object.matrixWorld);
    d.set(0, Math.sin(up), Math.cos(up)).transformDirection(this.object.matrixWorld);
    if (turret && !missile) { turret.getWorldDirection(_v2); if (_v2.lengthSq() > 1e-8) d.lerp(_v2.normalize(), 0.5).normalize(); }
    return p;
  }
  /** how far a launcher without named nodes is tilted up, in radians */
  static elev(o) { return !o ? 0 : o.mode === 'bomb' ? -0.15 : o.style === 'ballistic' ? 1.2 : o.style === 'sam' ? 0.85 : o.mode === 'arc' ? 0.62 : o.style === 'arc' ? 0.55 : o.mode === 'missile' ? 0.12 : 0.02; }
  /** the front end of a node's own geometry, in that node's frame: the tip of a barrel when the model has no Muzzle node */
  #front(node) {
    if (node.userData.front) return node.userData.front;
    const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3(); let mx = -Infinity;
    node.updateWorldMatrix(true, true); inv.copy(node.matrixWorld).invert();
    node.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 3000)); m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(m); if (v.z > mx) mx = v.z; } });
    if (mx === -Infinity) return (node.userData.front = new THREE.Vector3());
    const top = Math.max(0.02, (mx - -mx) * 0.02); let x = 0, y = 0, n = 0;
    node.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 3000)); m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(m); if (v.z >= mx - top) { x += v.x; y += v.y; n++; } } });
    return (node.userData.front = new THREE.Vector3(n ? x / n : 0, n ? y / n : 0, mx));
  }
  /** cluster of vertices for collision hulls, in object space */
  points(node = this.model, max = 260) {
    const out = [], inv = this.object.matrixWorld.clone().invert(); let n = 0; node.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; });
    const st = Math.max(1, Math.floor(n / max));
    node.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; _m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < a.count; i += st) out.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(_m)); });
    return out;
  }
  dispose() { this.object.removeFromParent(); for (const m of this.mats.values()) if (m.customProgramCacheKey) m.dispose(); }
}
export { cloneSkinned, mapBones, parseGLB };
