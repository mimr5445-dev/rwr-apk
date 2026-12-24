import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unzip } from 'fflate';
import { h, btn, slider, select, field, num, sheet, toast, seg, fill, check } from './dom.js';
import { db } from '../lib/store.js';
import { parseGLB } from '../lib/loaders.js';
import { mapBones, REQUIRED, arabicBone, BONES } from '../rig/bones.js';
import { Rig } from '../rig/rig.js';
import { extractMotion } from '../rig/motion.js';
import { Character } from '../rig/character.js';
import { Machine } from '../film/assets.js';
import { Viewer } from '../lab/viewer.js';
import { uid } from '../lib/util.js';

const ext = (n) => n.split('.').pop().toLowerCase(), AUDIO = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'opus', 'flac', 'webm'], MODEL = ['glb', 'gltf', 'fbx', 'obj', 'dae', 'stl', 'bvh'];
export const ACCEPT = '.glb,.gltf,.fbx,.obj,.dae,.stl,.bvh,.zip,.bin,.mtl,.png,.jpg,.jpeg,.webp,.tga,.mp3,.wav,.ogg,.m4a,.opus,.flac,audio/*,model/gltf-binary,application/octet-stream';
const open = (d) => new Promise((ok, no) => unzip(new Uint8Array(d), (e, f) => (e ? no(e) : ok(f))));

/** Accepts sounds, models (GLB, glTF, FBX, OBJ, DAE, STL), motion capture (FBX, BVH, GLB) and ZIP bundles of any of them. */
export async function importFiles(S, files, { kind } = {}) {
  const out = [], all = [];
  for (const f of files) { if (ext(f.name) === 'zip') { const z = await open(await f.arrayBuffer()).catch(() => null); if (!z) { toast(`${f.name}: ملف ZIP تالف`, true); continue; } for (const [n, d] of Object.entries(z)) if (d.length && !/__MACOSX|\/\./.test(n)) all.push(new File([d], n.split('/').pop())); } else all.push(f); }
  const snd = all.filter((f) => AUDIO.includes(ext(f.name)) || f.type.startsWith('audio/')), mod = all.filter((f) => MODEL.includes(ext(f.name))), side = new Map(all.map((f) => [f.name.toLowerCase(), f]));
  for (const f of snd) { try { const d = await f.arrayBuffer(); await S.mixer.ctx.decodeAudioData(d.slice(0)); out.push(await S.lib.add({ id: uid('u_'), kind: 'sound', name: f.name.replace(/\.[^.]+$/, ''), mime: f.type || 'audio/' + ext(f.name), data: d })); } catch (e) { toast(`${f.name}: تعذرت قراءة الصوت`, true); console.warn(e); } }
  if (kind === 'sound') { if (!snd.length && files.length) toast('اختر ملف صوت: MP3 أو WAV أو OGG أو M4A.', true); return out; }
  for (const f of mod) { try { const r = await model(S, f, side); if (r) out.push(r); } catch (e) { console.error(e); toast(`${f.name}: ${e.message || 'تعذرت قراءة الملف'}`, true); } }
  if (!snd.length && !mod.length && files.length) toast('لم أجد نموذجاً أو صوتاً في الملفات. الصيغ المدعومة: GLB وglTF وFBX وOBJ وDAE وBVH وZIP.', true); return out;
}

async function read(f, side) {
  const e = ext(f.name), urls = [], mgr = new THREE.LoadingManager(); let missing = 0;
  mgr.setURLModifier((u) => { if (/^(data|blob):/.test(u)) return u; const n = decodeURIComponent(u.split(/[\\/]/).pop().split('?')[0]).toLowerCase(), q = side.get(n) || [...side.values()].find((x) => x.name.toLowerCase().replace(/\.[^.]+$/, '') === n.replace(/\.[^.]+$/, '') && /png|jpe?g|webp|tga/.test(ext(x.name))); if (!q) { missing++; if (n.endsWith('.tga') && mgr.getHandler('x.tga')) return 'data:application/octet-stream;base64,AAACAAAAAAAAAAAAAQABABggyMjI'; return 'data:image/gif;base64,R0lGODlhAQABAIAAAMzMzAAAACwAAAAAAQABAAACAkQBADs='; } const b = URL.createObjectURL(q); urls.push(b); return b; });
  if ([...side.keys()].some((n) => n.endsWith('.tga'))) { const { TGALoader } = await import('three/addons/loaders/TGALoader.js'); mgr.addHandler(/\.tga$/i, new TGALoader(mgr)); }
  const done = new Promise((r) => { mgr.onLoad = r; setTimeout(r, 15000); mgr.itemStart('x'); }); let g;
  if (e === 'glb' || e === 'gltf') g = await new Promise(async (ok, no) => new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder).parse(e === 'glb' ? await f.arrayBuffer() : await f.text(), '', ok, no));
  else if (e === 'fbx') { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'); const o = new FBXLoader(mgr).parse(await f.arrayBuffer(), ''); g = { scene: o, animations: o.animations || [] }; }
  else if (e === 'obj') { const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); const L = new OBJLoader(mgr), t = await f.text(), m = /mtllib\s+(.+)/.exec(t), q = m && side.get(m[1].trim().split(/[\\/]/).pop().toLowerCase()); if (q) { const { MTLLoader } = await import('three/addons/loaders/MTLLoader.js'); const M = new MTLLoader(mgr).parse(await q.text(), ''); M.preload(); L.setMaterials(M); } g = { scene: L.parse(t), animations: [] }; }
  else if (e === 'dae') { const { ColladaLoader } = await import('three/addons/loaders/ColladaLoader.js'); const c = new ColladaLoader(mgr).parse(await f.text(), ''); g = { scene: c.scene, animations: c.scene.animations || c.animations || [] }; }
  else if (e === 'stl') { const { STLLoader } = await import('three/addons/loaders/STLLoader.js'); const s = new THREE.Group(); s.add(new THREE.Mesh(new STLLoader().parse(await f.arrayBuffer()).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8b8674', roughness: 0.8 }))); g = { scene: s, animations: [] }; }
  else { const { BVHLoader } = await import('three/addons/loaders/BVHLoader.js'); const b = new BVHLoader().parse(await f.text()), s = new THREE.Group(); s.add(b.skeleton.bones[0]); b.clip.name = f.name.replace(/\.bvh$/i, ''); g = { scene: s, animations: [b.clip] }; }
  setTimeout(() => mgr.itemEnd('x')); await done; urls.forEach((u) => setTimeout(() => URL.revokeObjectURL(u), 30000)); g.missing = missing; return g;
}
/** old material types become physically based so every model answers to the same light */
/** raw pixel textures (TGA) become canvases, which every phone can show and the GLB writer can store */
function rasters(root) {
  const done = new Map(); root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'alphaMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'specularMap', 'bumpMap']) { const t = m[k]; if (!t) continue; if (!t.image || (t.isDataTexture && !t.image.data)) { m[k] = null; continue; } if (!t.image.data) continue;
    if (!done.has(t)) { const { data, width, height } = t.image, a = document.createElement('canvas'); a.width = width; a.height = height; a.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, width * height * 4), width, height), 0, 0); const r = Math.min(1, 2048 / Math.max(width, height)); let c = a; if (r < 1) { c = document.createElement('canvas'); c.width = width * r; c.height = height * r; c.getContext('2d').drawImage(a, 0, 0, c.width, c.height); } const q = new THREE.CanvasTexture(c); q.wrapS = t.wrapS; q.wrapT = t.wrapT; q.flipY = t.flipY; q.colorSpace = t.colorSpace; q.name = t.name; done.set(t, q); }
    m[k] = done.get(t); } });
}
function modernise(root) {
  rasters(root);
  const map = new Map(); root.traverse((o) => {
    if (!o.isMesh) return; const f = (m) => { if (m.isMeshStandardMaterial) return m; if (!map.has(m)) { const n = new THREE.MeshStandardMaterial({ name: m.name, color: m.map ? '#fff' : m.color?.clone() || '#999', map: m.map || null, normalMap: m.normalMap || null, emissive: m.emissive?.clone(), emissiveMap: m.emissiveMap || null, alphaMap: m.alphaMap || null, transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors, roughness: m.shininess ? Math.max(0.35, 1 - Math.sqrt(m.shininess / 200)) : 0.85, metalness: 0 }); if (n.opacity === 0) n.opacity = 1; map.set(m, n); } return map.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material);
  });
}
const toGLB = (scene, animations) => new Promise((ok, no) => new GLTFExporter().parse(scene, ok, no, { binary: true, animations, onlyVisible: false, maxTextureSize: 2048 }));

async function model(S, f, side) {
  toast(`قراءة ${f.name}`); const g = await read(f, side), root = g.scene, name = f.name.replace(/\.[^.]+$/, ''); let mesh = 0, skin = 0, tri = 0; root.traverse((o) => { if (o.isMesh) { mesh++; tri += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; if (o.isSkinnedMesh) skin++; } });
  if (g.missing) toast(`${g.missing} من ملفات الخامات غير موجودة. استورد النموذج مع صوره في ملف ZIP واحد لتظهر ألوانه.`, true);
  if (!mesh) return motions(S, g, name); if (ext(f.name) !== 'glb') modernise(root);
  if (tri > 400000) toast(`النموذج ثقيل: ${Math.round(tri / 1000)} ألف مثلث. قد يبطؤ العرض على الهاتف.`);
  const bones = skin ? mapBones(root) : null; return setup(S, { file: f, g, root, name, isGLB: ext(f.name) === 'glb', bones, skin, tri });
}

/** motion-only files join the motion library and work on every character */
async function motions(S, g, name) {
  const rig = new Rig(g.scene); if (!g.animations.length) throw new Error('الملف بلا نموذج ولا حركات'); if (!rig.ok) throw new Error('لم أتعرف على هذا الهيكل. العظام الناقصة: ' + rig.missing.map(arabicBone).join('، '));
  let n = 0; for (const c of g.animations) { if (c.duration < 0.05) continue; const id = uid('m_'), nm = g.animations.length > 1 && !/mixamo|take ?0*1/i.test(c.name) ? `${name} — ${c.name}` : name, m = extractMotion(rig, c, { id: id + ' ' + nm, name: nm }); m.id = id; await db.put('motions', m.toJSON()); S.lib.motions.addMotion(m, 'حركاتي'); n++; }
  toast(n > 1 ? `أُضيفت ${n} حركات إلى «حركاتي»` : 'أُضيفت الحركة إلى «حركاتي»'); return null;
}

const KIND = [['characters', 'شخصية'], ['vehicles', 'آلية'], ['aircraft', 'طائرة'], ['ships', 'سفينة'], ['weapons', 'سلاح يدوي'], ['props', 'مبنى أو عنصر']];
const DRIVE = { vehicles: [['tracked', 'مجنزرة'], ['wheeled', 'مدولبة']], aircraft: [['jet', 'نفاثة'], ['heli', 'مروحية'], ['prop', 'مروحة أو مسيّرة']] };
const SPEC = { tracked: { mass: 40000, speed: 16, weapon: 'cannon', len: 7 }, wheeled: { mass: 12000, speed: 26, weapon: 'hmg', len: 6 }, jet: { mass: 18000, speed: 230, weapon: 'aam', len: 16 }, heli: { mass: 8000, speed: 70, weapon: 'agm', len: 15 }, prop: { mass: 1500, speed: 60, weapon: 'agm', len: 8 }, ship: { mass: 5e6, speed: 14, weapon: 'cruise', len: 120 }, props: { len: 2 }, weapons: { len: 0.9 } };

function setup(S, o) {
  return new Promise((ok) => {
    const size = new THREE.Box3().setFromObject(o.root).getSize(new THREE.Vector3()), L = Math.max(size.x, size.z), nodes = []; o.root.traverse((n) => { if (n.name && !n.isBone) nodes.push(n.name); });
    const it = { id: uid('u_'), name: o.name, kind: o.bones && o.bones.missing.length < 5 ? 'characters' : 'vehicles', drive: 'tracked', turn: 0, bones: {}, nodes: {}, grip: 0.35, flip: false }; if (it.kind !== 'characters' && !o.skin) { const n = o.name + nodes.join(); it.kind = /ship|boat|frigate|destroyer|سفين/i.test(n) ? 'ships' : /heli|rotor|jet|plane|aircraft|uav|drone|طائر/i.test(n) ? 'aircraft' : /tank|truck|wheel|track|turret|apc|humvee|car|دباب/i.test(n) ? 'vehicles' : /rifle|gun|pistol|ak|m4/i.test(o.name) && L < 60 ? 'weapons' : 'props'; if (it.kind === 'aircraft') it.drive = /heli|rotor/i.test(n) ? 'heli' : 'jet'; if (/wheel|truck|car/i.test(n) && !/track/i.test(n)) it.drive = 'wheeled'; }
    const key = () => (it.kind === 'ships' ? 'ship' : it.kind === 'vehicles' || it.kind === 'aircraft' ? it.drive : it.kind), real = () => { const s = SPEC[key()]; it.length = s ? (L > s.len * 0.4 && L < s.len * 2.5 ? +L.toFixed(2) : s.len) : undefined; }; real();
    const cv = h('canvas'), host = h('div.view', { style: { height: '300px', borderRadius: '6px', background: '#2c3843' } }, cv), form = h('div', { style: { display: 'grid', gap: '10px', alignContent: 'start' } }), body = h('div.imp', {}, host, form); let V, cur, busy = false;
    const s = sheet('استيراد نموذج', body, { wide: true, onclose: () => { V?.dispose(); ok(res); }, foot: [btn('إضافة إلى المكتبة', () => save(), { cls: 'pri', ic: 'check' }), btn('إلغاء', () => s.close())] }); let res = null; V = new Viewer(cv); let ch = null, clock = 0; V.start((dt) => { if (ch) { clock += dt; const m = S.lib.motions.get('walk'); if (m) { m.sample(clock, ch.pose); ch.applyPose(ch.pose); } } });
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 1, '#63c7d6'); V.scene.add(arrow);
    const wrap = () => { const w = new THREE.Group(), r = o.root; const b = new THREE.Box3().setFromObject(r), z = b.getSize(new THREE.Vector3()), k = it.length / Math.max(z.x, z.y, z.z); const G = new THREE.Group(); G.add(r); if (z.z > z.x && z.z >= z.y) G.rotation.y = Math.PI / 2; else if (z.y > z.x) G.rotation.z = -Math.PI / 2; if (it.flip) G.rotation.y += Math.PI; w.add(G); w.scale.setScalar(k); w.updateMatrixWorld(true); const q = new THREE.Box3().setFromObject(w), c = q.getCenter(new THREE.Vector3()); G.position.set(-(q.min.x + (q.max.x - q.min.x) * it.grip) / k, -c.y / k, -c.z / k); w.updateMatrixWorld(true); return w; };
    const show = () => {
      if (cur) { V.scene.remove(cur); cur = null; } ch = null; o.root.removeFromParent(); o.root.position.set(0, 0, 0); arrow.visible = !['props', 'characters'].includes(it.kind); 
      if (it.kind === 'characters') { const c = new Character(o.root, { override: it.bones }); if (c.ok) { ch = c; cur = c.object; c.applyPose(c.pose); } else { cur = new THREE.Group(); cur.add(o.root); } V.scene.add(cur); V.fit(cur, ch ? { box: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, c.height, 0.5)), el: 0.08 } : {}); }
      else if (it.kind === 'weapons') { cur = wrap(); V.scene.add(cur); V.fit(cur, { az: 0.2 }); arrow.setDirection(new THREE.Vector3(1, 0, 0)); arrow.position.set(it.length * (1 - it.grip) + 0.05, 0, 0); arrow.setLength(0.3); }
      else { try { const m = new Machine({ scene: o.root }, { ...it, drive: key() }); cur = m.object; V.scene.add(cur); V.fit(cur, { az: 0.7 }); arrow.setDirection(new THREE.Vector3(0, 0, 1)); arrow.position.set(0, 0.1, m.half[2] + 0.2); arrow.setLength(m.half[2] * 0.6); } catch (e) { console.warn(e); } }
    };
    const draw = () => {
      const c = [field('الاسم', it.name, (v) => { it.name = v || o.name; }), select('النوع', KIND.filter((k) => k[0] !== 'characters' || o.skin), it.kind, (v) => { it.kind = v; if (DRIVE[v]) it.drive = DRIVE[v][0][0]; real(); draw(); show(); })];
      if (it.kind === 'characters') {
        const m = mapBones(o.root, it.bones), names = m.nodes.map((n) => n.name); c.push(h('p' + (m.missing.length ? '' : '.mu'), {}, m.missing.length ? `عظام لم أتعرف عليها: ${m.missing.map(arabicBone).join('، ')}. اختر كل عظمة من القائمة.` : `تعرّفت على ${Object.keys(m.map).length} عظمة من ${BONES.length}. تتحرك الشخصية الآن للتجربة.`), o.g.animations.length ? h('p.mu', {}, `في الملف ${o.g.animations.length} حركة ستضاف مع الشخصية.`) : null);
        const list = m.missing.length ? REQUIRED : BONES, mk = (b) => select(arabicBone(b), [['', 'غير محددة'], ...names.map((n) => [n, n])], m.map[b]?.name || '', (v) => { it.bones[b] = v || null; draw(); show(); }); c.push(m.missing.length ? h('div.grid2', {}, [...m.missing, ...list.filter((b) => !m.missing.includes(b))].map(mk)) : h('details', {}, h('summary', {}, 'مراجعة ربط العظام'), h('div.grid2', { style: { marginTop: '8px' } }, list.map(mk))));
      } else {
        if (DRIVE[it.kind]) c.push(seg(DRIVE[it.kind], it.drive, (v) => { it.drive = v; real(); draw(); show(); })); c.push(num(it.kind === 'props' ? 'أكبر بُعد أفقي بالمتر' : 'الطول الحقيقي بالمتر', it.length, (v) => { it.length = Math.max(0.02, v); show(); }));
        if (it.kind === 'weapons') c.push(slider('موضع القبضة', { min: 0, max: 1, step: 0.01, value: it.grip, onchange: (v) => { it.grip = v; show(); } }), check('عكس اتجاه الفوهة', it.flip, (v) => { it.flip = v; show(); }), h('p.mu', {}, 'السهم يشير إلى اتجاه الفوهة، ونقطة الصفر موضع اليد.'));
        else { c.push(h('div', {}, h('p.mu', {}, 'مقدمة النموذج يجب أن تشير مع السهم.'), btn('تدوير ربع دورة', () => { it.turn = (it.turn + Math.PI / 2) % (Math.PI * 2); show(); }, { ic: 'redo' }))); if (it.kind !== 'props') c.push(h('details', {}, h('summary', {}, 'الأجزاء المتحركة'), h('div', { style: { display: 'grid', gap: '8px', marginTop: '8px' } }, [['turret', 'البرج'], ['gun', 'المدفع'], ['rotor', 'المروحة الرئيسية'], ['tail', 'مروحة الذيل']].filter(([k]) => (it.kind === 'aircraft') === /rotor|tail/.test(k) || it.kind === 'ships').map(([k, t]) => select(t, [['', 'تلقائي'], ...nodes.map((n) => [n, n])], it.nodes[k] || '', (v) => { it.nodes[k] = v || undefined; show(); }))), h('p.mu', {}, 'العجلات تُعرَّف من أسمائها (wheel أو tire).'))); }
      }
      fill(form, c);
    };
    const save = async () => {
      if (busy) return; if (it.kind === 'characters' && mapBones(o.root, it.bones).missing.length) { toast('حدد العظام الناقصة أولاً حتى تتحرك الشخصية.', true); return; } busy = true; toast('حفظ النموذج');
      try {
        const k = SPEC[key()] || {}, rec = { id: it.id, kind: it.kind, name: it.name, mime: 'model/gltf-binary', credit: { title: o.file.name, author: 'مستورد', license: '' } }; if (cur) V.scene.remove(cur); let src = o.root;
        if (it.kind === 'weapons') { src = wrap(); rec.shot = 'rifle'; rec.rpm = 700; rec.v0 = 850; } else if (it.kind === 'characters') rec.bones = it.bones; else { rec.length = it.length; rec.turn = it.turn; rec.nodes = it.nodes; if (it.kind !== 'props') Object.assign(rec, { drive: key(), mass: k.mass, speed: k.speed, weapon: k.weapon }); }
        ch = null; if (it.kind !== 'weapons') { o.root.removeFromParent(); o.root.position.set(0, 0, 0); } rec.data = o.isGLB && it.kind !== 'weapons' ? await o.file.arrayBuffer() : await toGLB(src, o.g.animations);
        const G = await parseGLB(rec.data.slice(0)); try { const { thumbs } = await import('../lab/thumb.js'); rec.thumb = (await thumbs(S.lib, [{ gltf: G, it: { ...rec, weapon: rec.kind === 'characters' ? null : rec.weapon } }]))[rec.id]; } catch (e) { console.warn(e); }
        res = await S.lib.add(rec); if (rec.kind === 'characters') await S.lib.model(res); toast(`أُضيف «${rec.name}» إلى المكتبة`); s.close();
      } catch (e) { busy = false; console.error(e); toast('تعذر حفظ النموذج: ' + (e.message || e), true); show(); }
    };
    draw(); show();
  });
}
