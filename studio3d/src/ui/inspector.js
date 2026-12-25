import { h, btn, icon, slider, select, field, num, seg, check, toast, fill, pickFiles } from './dom.js';
import { PACES } from './studio.js';
import { STANCES, READY } from '../film/soldier.js';
import { SHOTS, lensName } from '../film/shots.js';
import { ORDNANCE } from '../film/film.js';
import { PAINTS } from '../film/assets.js';
import { EXPRESSIONS } from '../rig/character.js';
import { GROUNDS } from '../world/terrain.js';
import { PRESETS, presetPlace, presetSky, presetSet } from '../world/places.js';
import CITIES from '../world/cities.json';
import { fmtTime, clamp, uid } from '../lib/util.js';
import { atAngle } from '../film/track.js';
import { importFiles } from './importer.js';
import * as THREE from 'three';

const DEG = 180 / Math.PI;
const ACT = { fire: 'إطلاق', throw: 'رمي قنبلة', clip: 'حركة', stance: 'وضعية', look: 'نظر', face: 'تعبير', talk: 'كلام', die: 'سقوط', destroy: 'تدمير', sound: 'صوت', pose: 'وضعية', explosion: 'انفجار', title: 'نص', fade: 'تعتيم' };
export function actLabel(a, S) { if (a.type === 'clip') return S.lib.motions.meta.get(a.clip)?.name || ACT.clip; if (a.type === 'stance') return [STANCES[a.stance], READY[a.ready]].filter(Boolean).join('، ') || ACT.stance; if (a.type === 'fire' && a.weapon) return ORDNANCE[a.weapon]?.name || ACT.fire; if (a.type === 'face') return EXPRESSIONS[a.face]; if (a.type === 'title') return a.text; if (a.type === 'sound') return S.lib.sounds.get(a.sound)?.name || ACT.sound; return ACT[a.type] || a.type; }
export const CATS = { engine: 'محركات وحركة', fire: 'إطلاق', flight: 'تحليق المقذوف', impact: 'إصابة وانفجار', step: 'خطوات', foley: 'سلاح ومعدات', voice: 'أصوات بشرية', ambience: 'أجواء', imported: 'أصواتي' };
const FIRE = { tracked: ['cannon', 'autocannon', 'hmg', 'howitzer', 'atgm', 'sam', 'mortar', 'rocket'], wheeled: ['autocannon', 'hmg', 'atgm', 'rocket', 'sam', 'ballistic', 'cruise', 'mortar'], aircraft: ['aam', 'agm', 'bomb', 'autocannon', 'rocket', 'cruise'], ships: ['cruise', 'sam', 'cannon', 'autocannon', 'ballistic'] };

/** Side panel: everything that can be set on whatever is selected. */
export class Inspector {
  constructor(S) { this.S = S; this.el = h('aside.side', { hidden: true, 'aria-label': 'الخصائص' }); this.tab = 'move'; }
  render() {
    const S = this.S, s = S.sel, was = this.el.hidden; if (!S.p) return; const f = document.activeElement; if (f && this.el.contains(f) && f.type === 'range') return; // never rebuild under a moving finger
    const top = this.el.querySelector('.scroll')?.scrollTop, k = JSON.stringify([s?.type, s?.id, s?.act?.id, this.tab]); let out = null;
    if (s?.type === 'actor' && S.actor()) out = this.actor(S.actor()); else if (s?.type === 'cam') out = this.cam(); else if (s?.type === 'events') out = this.events(); else if (s?.type === 'event') out = this.event(); else if (s?.type === 'scene') out = this.scene(); else if (s?.type === 'list') out = this.list();
    this.el.hidden = !out; this.el.replaceChildren(...(out ? out.filter(Boolean) : [])); if (k === this.key && top) this.el.querySelector('.scroll').scrollTop = top; this.key = k; if (was !== this.el.hidden) S.resize();
  }
  head(title, ...b) { return h('header', {}, h('h2', {}, title), b, btn('', () => this.S.select(null), { ic: 'x', cls: 'ghost', title: 'إغلاق' })); }
  /** choose a sound with preview and import */
  sound(label, value, onchange, { auto = 'الافتراضي', cat } = {}) {
    const S = this.S, g = {}; for (const s of S.lib.sounds.values()) (g[s.category] ??= []).push([s.id, s.name]); const order = [...new Set([cat, 'imported', ...Object.keys(CATS)])].filter((c) => g[c]);
    return h('div', {}, select(label, [['', auto], ...order.map((c) => [CATS[c], g[c]])], value, (v) => { onchange(v || undefined); if (v) S.mixer.preview(v); }), h('div.row', { style: { marginTop: '4px' } }, btn('سماع', () => value && S.mixer.preview(value), { ic: 'play', cls: 'sm', disabled: !value }), btn('استيراد صوت', async () => { const r = await importFiles(S, await pickFiles('audio/*,.mp3,.wav,.ogg,.m4a,.opus', false), { kind: 'sound' }); if (r[0]) { onchange(r[0]); S.mixer.preview(r[0]); } }, { ic: 'upload', cls: 'sm' })));
  }

  // --- actor -----------------------------------------------------------------------------------------------------------------
  actor(d) {
    const S = this.S, s = S.sel, sol = S.isSoldier(d), it = S.item(d); if (s.tab) { this.tab = s.tab; s.tab = null; } const moves = sol || it?.drive; const T = [['move', 'الحركة'], sol || it?.drive ? ['acts', 'الأفعال'] : null, ['look', 'المظهر'], it?.drive || sol ? ['snd', 'الأصوات'] : null].filter(Boolean); if (!T.some((t) => t[0] === this.tab)) this.tab = 'move';
    const tabs = h('div.tabs', { role: 'tablist' }, T.map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === k), onclick: () => { this.tab = k; s.act = null; S.ui(); } }, n)));
    const body = { move: () => this.move(d, sol, moves), acts: () => (s.act ? this.act(d, s.act) : this.acts(d, sol)), look: () => this.looks(d, sol), snd: () => this.sounds(d, sol) }[this.tab]();
    return [this.head(S.name(d.id), btn('', () => S.duplicate(d), { ic: 'copy', cls: 'ghost', title: 'نسخ' }), btn('', () => S.removeActor(d), { ic: 'trash', cls: 'ghost', title: 'حذف' })), tabs, h('div.scroll', {}, body)];
  }
  move(d, sol, moves) {
    const S = this.S, r = S.rt(), fly = S.isFly(d), out = [], g = sol ? 'soldier' : 'machine', ks = d.keys; const cur = ks.reduce((b, k) => (Math.abs(k.t - S.t) < Math.abs(b.t - S.t) ? k : b), ks[0]);
    if (d.path) return [h('p.mu', {}, 'هذه الحركة مسجّلة بالقيادة المباشرة (الخط الأحمر).'), h('div.row', {}, btn('إعادة التسجيل', () => S.pilot.start(d), { ic: 'rec' }), btn('حذف التسجيل', () => S.edit(() => { delete d.path; }), { ic: 'trash' }))];
    if (moves) {
      out.push(btn(S.mode === 'path' ? 'إنهاء رسم الطريق' : 'رسم الطريق', () => S.pathMode(), { ic: 'path', cls: S.mode === 'path' ? 'pri' : '' }), seg(PACES[g].map(([k, n]) => [k, n]), S.pace[g], (v) => { S.pace[g] = v; }));
      if (!fly && this.S.item(d).drive !== 'ship') out.push(btn(sol ? 'قيادة مباشرة وتسجيل' : 'قيادة فيزيائية وتسجيل', () => S.pilot.start(d), { ic: 'wheel' }));
      if (fly) out.push(slider('الارتفاع عند هذه النقطة', { min: 0, max: S.item(d).drive === 'heli' ? 400 : 1500, step: 1, value: cur.y || 0, unit: 'م', oninput: (v) => S.edit(() => { cur.y = v; }, { key: 'alt', ui: false }) }));
      if (fly) out.push(btn('انقضاض على هدف', () => S.pickTarget('المس الهدف', (g2) => this.dive(d, g2), d.id), { ic: 'target' }));
      if (ks.length > 1) out.push(h('h3', {}, 'سرعة المسار كله'), h('div.row', {}, btn('أبطأ', () => this.stretch(d, 1.2), { cls: 'sm' }), btn('أسرع', () => this.stretch(d, 1 / 1.2), { cls: 'sm' })));
    }
    if (!fly || S.item(d).drive === 'heli') out.push(slider('الاتجاه عند التوقف', { min: -180, max: 180, step: 1, value: Math.round(((((cur.yaw ?? atAngle(r?.track?.yaw || [0, 0], S.t)) * DEG + 180) % 360) + 360) % 360 - 180), unit: '°', oninput: (v) => S.edit(() => { cur.yaw = v / DEG; }, { key: 'yaw', ui: false }) }));
    if (!moves || !sol) out.push(!moves && slider('رفع عن الأرض', { min: -3, max: 30, step: 0.05, value: cur.y || 0, unit: 'م', oninput: (v) => S.edit(() => { cur.y = v; }, { key: 'lift', ui: false }) }));
    if (ks.length > 1) out.push(h('h3', {}, 'نقاط الطريق'), h('div.list', {}, ks.map((k, i) => { const a = ks[i - 1], v = a ? Math.hypot(k.x - a.x, k.z - a.z) / Math.max(k.t - a.t, 0.01) : 0; return h('div.li' + (S.sel.key === k ? '.on' : ''), { onclick: () => { S.sel.key = k; S.seek(k.t); S.ui(); } }, h('b', {}, `نقطة ${i + 1}`), h('time', {}, a ? `${(v * 3.6).toFixed(0)} كم/س  ` : '', fmtTime(k.t).slice(0, 7)), btn('', (e) => { e.stopPropagation(); S.edit(() => { k.stop = !k.stop; }); }, { ic: 'stop', cls: 'ghost', title: 'توقف عند النقطة', on: k.stop }), ks.length > 1 && btn('', (e) => { e.stopPropagation(); S.edit(() => { d.keys = d.keys.filter((x) => x !== k); }); }, { ic: 'x', cls: 'ghost', title: 'حذف النقطة' })); })), btn('مسح الطريق', () => S.edit(() => { d.keys = [{ ...ks[0], t: 0 }]; }), { cls: 'sm' }));
    if (S.sel.key && ks.includes(S.sel.key)) out.push(num('زمن النقطة المحددة (ث)', S.sel.key.t, (v) => S.edit(() => { S.sel.key.t = clamp(v, 0, 3600); d.keys.sort((a, b) => a.t - b.t); })));
    out.push(h('h3', {}, 'ظهور العنصر'), h('div.grid2', {}, num('يدخل عند (ث)', d.enter || 0, (v) => S.edit(() => { d.enter = v || undefined; })), num('يخرج عند (ث)', d.exit || 0, (v) => S.edit(() => { d.exit = v || undefined; }))));
    if (ks.length > 1 && !d.path) { const k0 = ks[0], kN = ks[ks.length - 1]; out.push(h('h3', {}, 'انسيابية الحركة'), slider('تأخير قبل بدء الحركة', { min: 0, max: 20, step: 0.5, value: +(((k0.t - (d.enter || 0)) || 0)).toFixed(1), unit: 'ث', oninput: (v) => S.edit(() => { const mx = (ks[1] ? ks[1].t : k0.t + 5) - 0.2; k0.t = +Math.min((d.enter || 0) + v, mx).toFixed(2); d.keys.sort((a, b) => a.t - b.t); }, { key: 'lead', ui: false }) }), check('تنعيم عند البداية والنهاية', !!k0.stop && !!kN.stop, (v) => S.edit(() => { k0.stop = v || undefined; kN.stop = v || undefined; }))); }
    return out;
  }
  stretch(d, k) { this.S.edit((P) => { const t0 = d.keys[0].t; d.keys.forEach((q) => (q.t = +(t0 + (q.t - t0) * k).toFixed(3))); P.duration = Math.max(P.duration, Math.ceil(d.keys[d.keys.length - 1].t)); }); }
  dive(d, g) { const S = this.S, r = S.rt(d.id), a = S.film.position(r, S.t, new THREE.Vector3()), b = S.film.targetOf(g, S.t, new THREE.Vector3()), v = S.item(d).speed || 60; let T = a.distanceTo(b) / v; for (let i = 0; i < 4; i++) { S.film.targetOf(g, S.t + T, b); T = Math.max(a.distanceTo(b) / v, 0.5); } const gy = (p) => p.y - S.film.ground(p.x, p.z), t = +(S.t + T).toFixed(2); S.edit((P) => { d.keys = d.keys.filter((k) => k.t < S.t - 0.05); d.keys.push({ t: +S.t.toFixed(2), x: a.x, z: a.z, y: gy(a) }, { t, x: b.x, z: b.z, y: Math.max(0.2, gy(b)) }); d.acts = d.acts.filter((x) => x.type !== 'destroy'); d.acts.push({ id: uid('t'), type: 'destroy', t }); P.duration = Math.max(P.duration, Math.ceil(t + 5)); }); }

  acts(d, sol) {
    const S = this.S, it = S.item(d), A = [], add = (n, ic, f) => A.push(btn(n, f, { ic })); const fly = S.isFly(d);
    const aim = (msg, mk) => S.pickTarget(msg, (g) => S.addAct(d, mk(g)), d.id);
    if (sol) {
      const w = S.lib.item(d.weapon), sh = w?.shoulder; add('إطلاق', 'target', () => { if (!w) return toast('اختر سلاحاً من «المظهر» أولاً', true); aim('المس الهدف: شخصية أو آلية أو نقطة على الأرض', (g) => ({ type: 'fire', target: g, dur: sh ? 1 : 2, ...(sh ? { count: 1 } : {}) })); });
      add('رمي قنبلة', 'fire', () => aim('المس موضع سقوط القنبلة', (g) => ({ type: 'throw', target: g }))); add('حركة', 'person', () => this.clips(d)); add('وضعية', 'bone', () => S.addAct(d, { type: 'stance', stance: 'crouch', ready: 'aim' })); add('نظر إلى', 'eye', () => aim('المس ما ينظر إليه', (g) => ({ type: 'look', target: g, dur: 3 })));
      if (it?.face) { add('تعبير', 'person', () => S.addAct(d, { type: 'face', face: 'angry', dur: 3 })); add('كلام', 'sound', () => S.addAct(d, { type: 'talk', dur: 3 })); } add('صوت', 'sound', () => S.addAct(d, { type: 'sound', sound: 'reload' })); add('سقوط', 'down', () => S.addAct(d, { type: 'die' }));
    } else {
      const list = it.weapon === 'kamikaze' ? ['kamikaze'] : FIRE[it.kind === 'vehicles' ? it.drive : it.kind] || FIRE.wheeled, def = ORDNANCE[it.weapon] ? it.weapon : list[0]; add('إطلاق', 'target', () => aim('المس الهدف: آلية أو طائرة أو نقطة على الأرض', (g) => ({ type: 'fire', weapon: def, target: g, dur: ORDNANCE[def].burst ? 2 : 1, ...(ORDNANCE[def].burst ? {} : { count: 1 }) }))); if (S.rt()?.unit?.n.turret) add('توجيه البرج', 'eye', () => aim('المس ما يتجه إليه البرج', (g) => ({ type: 'look', target: g, dur: 4 })));
      add('تدمير', 'fire', () => S.addAct(d, { type: 'destroy' })); add('صوت', 'sound', () => S.addAct(d, { type: 'sound', sound: 'alarm' })); void fly;
    }
    return [h('p.mu', {}, `يُضاف الفعل عند المؤشر ${fmtTime(S.t).slice(0, 7)}`), h('div.grid2', {}, A), h('h3', {}, 'أفعال هذا العنصر'), d.acts.length ? h('div.list', {}, d.acts.map((a) => h('div.li', { onclick: () => { S.sel.act = a; S.ui(); } }, h('b', {}, actLabel(a, S)), h('time', {}, fmtTime(a.t).slice(0, 7)), btn('', (e) => { e.stopPropagation(); this.dropAct(d, a); }, { ic: 'x', cls: 'ghost', title: 'حذف الفعل' })))) : h('p.mu', {}, 'لا أفعال بعد.')];
  }
  dropAct(d, a) { this.S.edit(() => { d.acts = d.acts.filter((x) => x !== a); if (this.S.sel) this.S.sel.act = null; }); }
  clips(d) {
    const S = this.S, box = h('div.list'), q = h('input', { type: 'text', placeholder: 'بحث في الحركات', 'aria-label': 'بحث في الحركات', oninput: () => draw() }); const draw = () => { const g = {}; for (const m of S.lib.motions.list()) if (!q.value || m.name.includes(q.value) || m.id.includes(q.value)) (g[m.group] ??= []).push(m); fill(box, Object.entries(g).flatMap(([n, L]) => [h('h3', {}, n), ...L.map((m) => h('button.li', { type: 'button', onclick: () => { const a = S.addAct(d, { type: 'clip', clip: m.id, dur: +Math.min(m.dur, 12).toFixed(2) }); void a; } }, h('b', {}, m.name), h('time', {}, m.dur.toFixed(1) + ' ث')))])); }; draw();
    const sc = this.el.querySelector('.scroll'); fill(sc, btn('رجوع', () => S.ui(), { ic: 'back', cls: 'sm' }), h('label.fld', {}, q), box);
  }
  act(d, a) {
    const S = this.S, sol = S.isSoldier(d), it = S.item(d), E = (k, v, o) => S.edit(() => { a[k] = v; }, o), out = [btn('كل الأفعال', () => { S.sel.act = null; S.ui(); }, { ic: 'back', cls: 'sm ghost' }), h('h3', {}, actLabel(a, S))];
    out.push(h('div.grid2', {}, num('يبدأ عند (ث)', a.t, (v) => E('t', clamp(v, 0, S.p.duration))), a.dur !== undefined && num('المدة (ث)', a.dur, (v) => E('dur', Math.max(0.1, v)))));
    if (['fire', 'throw', 'look'].includes(a.type)) out.push(btn(a.target ? 'الهدف: ' + (a.target.a ? S.name(a.target.a) : 'نقطة على الأرض') : 'اختر الهدف', () => S.pickTarget('المس الهدف الجديد', (g) => { E('target', g); }, d.id), { ic: 'target' }));
    if (a.type === 'fire') {
      if (!sol) out.push(select('الذخيرة', [...new Set([it.weapon, ...(FIRE[it.kind === 'vehicles' ? it.drive : it.kind] || FIRE.wheeled)])].filter((k) => ORDNANCE[k]).map((k) => [k, ORDNANCE[k].name]), a.weapon || it.weapon, (v) => S.edit(() => { a.weapon = v; const b = ORDNANCE[v].burst; if (b) { delete a.count; a.dur = a.dur || 2; } else a.count = a.count || 1; })));
      if (a.count) out.push(slider('عدد القذائف', { min: 1, max: 16, step: 1, value: a.count, onchange: (v) => S.edit(() => { a.count = v; const o = ORDNANCE[a.weapon || S.lib.item(d.weapon)?.shot || it.weapon]; a.dur = Math.max(a.dur || 1, v * (o?.gap || 1) + 0.1); }) }));
      out.push(slider('التشتت', { min: 0, max: 4, step: 0.1, value: a.spread ?? 1, onchange: (v) => E('spread', v) })); if (sol || ORDNANCE[a.weapon || it.weapon]?.mode === 'bullet') out.push(check('الرصاص يصيب الهدف', a.lethal !== false, (v) => E('lethal', v ? undefined : false)));
      if (!sol || S.lib.item(d.weapon)?.shoulder) out.push(slider('قوة الرأس الحربي (كغ TNT)', { min: 0.5, max: 500, step: 0.5, value: a.kg || ORDNANCE[a.weapon || it.weapon || 'atgm']?.kg || 5, onchange: (v) => E('kg', v) }));
    }
    if (a.type === 'stance') out.push(select('الجسم', Object.entries(STANCES), a.stance || '', (v) => E('stance', v)), select('السلاح', Object.entries(READY), a.ready || '', (v) => E('ready', v)));
    if (a.type === 'clip') { const m = S.lib.motions.meta.get(a.clip); out.push(slider('سرعة الحركة', { min: 0.2, max: 2.5, step: 0.05, value: a.speed || 1, onchange: (v) => S.edit(() => { const k = (a.speed || 1) / v; a.speed = v; a.dur = +(a.dur * k).toFixed(2); }) }), slider('زمن الدمج', { min: 0, max: 1.5, step: 0.05, value: a.fade ?? 0.25, unit: 'ث', onchange: (v) => E('fade', v) }), slider('ابدأ من داخل الحركة', { min: 0, max: m?.dur || 1, step: 0.05, value: a.from || 0, unit: 'ث', onchange: (v) => E('from', v) }), select('الجزء المتحرك', [['', 'تلقائي'], ['full', 'الجسم كله'], ['upper', 'الجزء العلوي فقط']], a.part || '', (v) => E('part', v || undefined)), check('الثبات على آخر وضع', a.hold, (v) => E('hold', v))); }
    if (a.type === 'face') out.push(select('التعبير', Object.entries(EXPRESSIONS), a.face, (v) => E('face', v)));
    if (a.type === 'talk' || a.type === 'sound') out.push(this.sound(a.type === 'talk' ? 'التسجيل الصوتي (تتحرك الشفاه معه)' : 'الصوت', a.sound, async (v) => { const b = v && await S.mixer.load(v); S.edit(() => { a.sound = v; if (b && a.type === 'talk') a.dur = +b.duration.toFixed(2); }); }, { auto: a.type === 'talk' ? 'بلا صوت' : 'اختر', cat: a.type === 'talk' ? 'imported' : 'foley' }));
    if (a.type === 'die') out.push(h('p.mu', {}, 'يسقط الجسم بفيزياء حقيقية حسب وضعه وسرعته لحظة السقوط.'), slider('قوة الدفع', { min: 0, max: 260, step: 5, value: a.force ? Math.hypot(...a.force) : 0, onchange: (v) => S.edit(() => { const y = (a.dir ?? 180) / DEG; a.force = v ? [Math.sin(y) * v, v * 0.15, Math.cos(y) * v] : undefined; }) }), slider('اتجاه الدفع', { min: -180, max: 180, step: 5, value: a.dir ?? 180, unit: '°', onchange: (v) => S.edit(() => { a.dir = v; if (a.force) { const f = Math.hypot(...a.force); a.force = [Math.sin(v / DEG) * f, f * 0.15, Math.cos(v / DEG) * f]; } }) }));
    if (a.type === 'destroy' && S.rt()?.unit?.n.turret) out.push(select('البرج', [['', 'تلقائي'], ['1', 'يطير'], ['0', 'يبقى']], a.cookoff === undefined ? '' : a.cookoff ? '1' : '0', (v) => E('cookoff', v === '' ? undefined : v === '1')));
    out.push(btn('حذف الفعل', () => this.dropAct(d, a), { ic: 'trash', cls: 'bad' })); return out;
  }
  looks(d, sol) {
    const S = this.S, E = (k, v, l = 'act') => S.edit(() => { d[k] = v; }, { level: l }), out = [field('الاسم في الفيلم', d.name || '', (v) => E('name', v || undefined, 'none'), { placeholder: S.item(d)?.name })];
    if (sol) out.push(select('السلاح', [['', 'بلا سلاح'], ...S.lib.list('weapons').map((w) => [w.id, w.name])], d.weapon || '', (v) => E('weapon', v || undefined, 'asset')), select('الوضعية الابتدائية', Object.entries(STANCES), d.stance || 'stand', (v) => E('stance', v)), select('حمل السلاح', Object.entries(READY), d.ready || 'relaxed', (v) => E('ready', v)), S.item(d)?.face && select('التعبير الدائم', Object.entries(EXPRESSIONS), d.face || 'neutral', (v) => E('face', v)), select('لون الرصاص الخطّاط', [['', 'أحمر'], ['green', 'أخضر']], d.tracer || '', (v) => E('tracer', v || undefined)));
    else out.push(['vehicles', 'aircraft', 'ships'].includes(S.item(d)?.kind) && select('الطلاء', [...Object.entries(PAINTS), ...(d.paint && !PAINTS[d.paint] ? [[d.paint, 'لون خاص']] : [])], d.paint || '', (v) => E('paint', v || undefined, 'asset')), ['vehicles', 'aircraft', 'ships'].includes(S.item(d)?.kind) && h('label.fld', {}, h('span', {}, 'لون خاص'), h('input', { type: 'color', value: d.paint || '#8a7d5a', onchange: (e) => E('paint', e.target.value, 'asset') })), slider('الحجم', { min: 0.25, max: 4, step: 0.05, value: d.scale || 1, unit: '×', onchange: (v) => { const r = S.rt(); r?.unit?.object.scale.setScalar(v); E('scale', v); } }), S.item(d)?.drive && check('المحرك يعمل', d.engine !== false, (v) => E('engine', v ? undefined : false)), ['tracked', 'wheeled'].includes(S.item(d)?.drive) && check('يسير إلى الخلف', d.reverse, (v) => E('reverse', v || undefined)));
    out.push(check('لا يتأثر بالإصابات', d.invulnerable, (v) => E('invulnerable', v || undefined))); return out;
  }
  sounds(d, sol) { const S = this.S, set = (k) => (v) => S.edit(() => { d.sounds = { ...d.sounds, [k]: v }; }), g = d.sounds || {}; return [h('p.mu', {}, 'لكل عنصر أصواته. اترك «الافتراضي» ليختار الاستوديو الصوت المناسب، أو استورد صوتك.'), !sol && this.sound('صوت الحركة', g.move, set('move'), { cat: 'engine' }), this.sound('لحظة الإطلاق', g.launch, set('launch'), { cat: 'fire' }), this.sound('لحظة الإصابة', g.impact, set('impact'), { cat: 'impact' }), sol ? this.sound('السقوط', g.die, set('die'), { cat: 'voice' }) : this.sound('تدمير الآلية', g.destroy, set('destroy'), { cat: 'impact' })]; }

  // --- camera ----------------------------------------------------------------------------------------------------------------
  cam() {
    const S = this.S, k = S.p.cams.find((c) => c.id === S.sel.id), who = [['', 'ثابتة في المكان'], ...S.p.actors.map((a) => [a.id, S.name(a.id)])]; if (!k) return [this.head('الكاميرا'), h('div.scroll', {}, h('p', {}, 'حرّك المشهد إلى الزاوية المطلوبة ثم أضف اللقطة. كل لقطة تُثبَّت عند زمن المؤشر.'), btn('أضف لقطة من هذه الزاوية', () => S.addCam(), { ic: 'cam', cls: 'pri' }), this.shots())];
    const E = (f, o) => S.edit(f, o); const i = S.p.cams.indexOf(k);
    return [this.head(`لقطة ${i + 1}`, btn('', () => { S.edit((p) => { p.cams = p.cams.filter((c) => c !== k); }); S.select({ type: 'cam', id: S.p.cams[Math.max(0, i - 1)]?.id }); }, { ic: 'trash', cls: 'ghost', title: 'حذف اللقطة' })), h('div.scroll', {},
      h('div.grid2', {}, btn('اذهب إليها', () => S.goCam(k), { ic: 'eye' }), btn('حدّثها من هنا', () => S.edit(() => { S.toFollow(k, S.stage.cam.position, S.stage.ctl.target); k.fov = S.stage.cam.fov; }), { ic: 'check' })),
      num('الزمن (ث)', k.t, (v) => E((p) => { k.t = clamp(v, 0, p.duration); p.cams.sort((a, b) => a.t - b.t); })), seg([[true, 'قطع'], [false, 'حركة من السابقة']], !!k.cut || i === 0, (v) => E(() => { k.cut = v; })),
      slider('البعد البؤري', { min: 12, max: 200, step: 1, value: Math.round(12 / Math.tan((k.fov || 40) * Math.PI / 360)), unit: 'مم', oninput: (v) => E(() => { k.fov = Math.atan(12 / v) * 360 / Math.PI; }, { key: 'fov', ui: false }) }),
      h('p.mu', {}, lensName(k.fov || 40)),
      h('div.row', {}, btn('إطار العنصر', () => { if (k.follow) S.shot('close', k.follow); else S.edit(() => { S.toFollow(k, S.stage.cam.position, S.stage.ctl.target); }); }, { ic: 'zoom', cls: 'sm' }), btn('تقريب +', () => E(() => { k.fov = Math.max(12, (k.fov || 40) - 6); }, { key: 'fov', ui: false }), { cls: 'sm' }), btn('إبعاد −', () => E(() => { k.fov = Math.min(120, (k.fov || 40) + 6); }, { key: 'fov', ui: false }), { cls: 'sm' })),
      select('تتبع', who, k.follow || '', (v) => E(() => S.setFollow(k, v, k.heading))), k.follow && check('تدور مع اتجاه العنصر', k.heading, (v) => E(() => S.setFollow(k, k.follow, v))), select('توجّه العدسة إلى', [['', 'نقطة ثابتة'], ...who.slice(1)], k.look || '', (v) => E(() => { k.look = v || undefined; })),
      slider('اهتزاز اليد', { min: 0, max: 3, step: 0.05, value: k.hand || 0, oninput: (v) => E(() => { k.hand = v; }, { key: 'hand', ui: false }) }), slider('ميل الكاميرا', { min: -45, max: 45, step: 1, value: k.roll || 0, unit: '°', oninput: (v) => E(() => { k.roll = v; }, { key: 'roll', ui: false }) }), check('توقف عند هذه اللقطة', k.stop, (v) => E(() => { k.stop = v; })), this.shots())];
  }
  shots() { const S = this.S; if (!S.p.actors.length) return null; const c = (this.shotOf && S.actor(this.shotOf) ? this.shotOf : S.p.actors[0].id); this.shotOf = c; return h('div', { style: { display: 'grid', gap: '6px' } }, h('h3', {}, 'لقطات جاهزة عند المؤشر'), select('الموضوع', S.p.actors.map((a) => [a.id, S.name(a.id)]), c, (v) => { this.shotOf = v; }), h('div.grid2', {}, ...Object.entries(SHOTS).map(([k, n]) => btn(n, () => S.shot(k, this.shotOf), { cls: 'sm' })))); }

  // --- events ------------------------------------------------------------------------------------------------------------------
  events() { const S = this.S; return [this.head('الأحداث'), h('div.scroll', {}, h('p.mu', {}, `تُضاف عند المؤشر ${fmtTime(S.t).slice(0, 7)}`), h('div.grid2', {}, btn('انفجار', () => S.pickTarget('المس موضع الانفجار', (g) => { const p = g.p ? [...g.p] : S.film.targetOf(g, S.t, new THREE.Vector3()).toArray(); S.addEvent({ type: 'explosion', p, kg: 20 }); }), { ic: 'fire' }), btn('نص', () => S.addEvent({ type: 'title', text: 'صباح اليوم الأول', style: 'sub', dur: 3 }), { ic: 'text' }), btn('عنوان', () => S.addEvent({ type: 'title', text: S.p.name, style: 'title', dur: 4 }), { ic: 'text' }), btn('صوت', () => S.addEvent({ type: 'sound', sound: 'alarm', gain: 1 }), { ic: 'sound' }), btn('ظهور من الأسود', () => S.addEvent({ type: 'fade', dir: 'in', dur: 1 }), { ic: 'film' }), btn('تعتيم إلى الأسود', () => S.addEvent({ type: 'fade', dir: 'out', dur: 1 }), { ic: 'film' })), h('div.list', {}, [...S.p.events].sort((a, b) => a.t - b.t).map((e) => h('button.li', { type: 'button', onclick: () => { S.seek(e.t); S.select({ type: 'event', id: e.id }); } }, h('b', {}, actLabel(e, S)), h('time', {}, fmtTime(e.t).slice(0, 7))))))]; }
  event() {
    const S = this.S, e = S.p.events.find((x) => x.id === S.sel.id); if (!e) return null; const E = (k, v, o) => S.edit(() => { e[k] = v; }, o), out = [h('div.grid2', {}, num('يبدأ عند (ث)', e.t, (v) => E('t', clamp(v, 0, S.p.duration))), e.dur !== undefined && num('المدة (ث)', e.dur, (v) => E('dur', Math.max(0.1, v))))];
    if (e.type === 'explosion') out.push(slider('القوة (كغ TNT)', { min: 0.2, max: 1000, step: 0.2, value: e.kg, onchange: (v) => E('kg', v) }), slider('الارتفاع', { min: 0, max: 200, step: 0.5, value: e.h || 0, unit: 'م', onchange: (v) => E('h', v) }), this.sound('الصوت', e.sound, (v) => E('sound', v), { cat: 'impact' }));
    if (e.type === 'title') out.push(h('label.fld', {}, h('span', {}, 'النص'), h('textarea.ta', { rows: 3, dir: 'auto', value: e.text, onchange: (x) => E('text', x.target.value) })), field('سطر ثانٍ', e.sub || '', (v) => E('sub', v || undefined)), select('المكان', [['sub', 'ترجمة أسفل الشاشة'], ['title', 'عنوان وسط الشاشة'], ['place', 'تعريف المكان في الزاوية']], e.style, (v) => E('style', v)));
    if (e.type === 'sound') out.push(this.sound('الصوت', e.sound, (v) => E('sound', v)), slider('المستوى', { min: 0, max: 2, step: 0.05, value: e.gain ?? 1, onchange: (v) => E('gain', v) }));
    return [this.head(actLabel(e, S), btn('', () => { S.edit((p) => { p.events = p.events.filter((x) => x !== e); }); S.select({ type: 'events' }); }, { ic: 'trash', cls: 'ghost', title: 'حذف' })), h('div.scroll', {}, out)];
  }

  // --- ready-made places --------------------------------------------------------------------------------------------------------
  presets(P) {
    const S = this.S, out = h('div.presets'), note = h('p.mu', {}, P.place.preset && PRESETS[P.place.preset] ? PRESETS[P.place.preset].doc : 'يضبط التربة والسماء والنباتات، وبعضها يبني المكان: بيوتاً أو خياماً أو سواتر.');
    const apply = (id) => {
      const p = PRESETS[id];
      S.edit(() => {
        // the set of an earlier place goes, the new one comes; whatever the user added by hand stays
        P.actors = P.actors.filter((a) => !/^set_/.test(a.id));
        P.place = presetPlace(id, P.place); Object.assign(P.sky, presetSky(id, P.sky)); if (p.ambience) P.ambience = p.ambience;
        for (const a of presetSet(id, S.lib, P.id)) P.actors.push({ ...a, id: 'set_' + a.id, acts: [] });
      }, { level: 'world' });
      S.topBar(); this.render();
    };
    for (const [id, p] of Object.entries(PRESETS)) out.appendChild(h('button.ps' + (P.place.preset === id ? '.on' : ''), { type: 'button', title: p.doc, onclick: () => apply(id) }, h('b', {}, p.name), h('span', {}, p.doc)));
    return h('div', {}, out, note, P.place.preset ? btn('إزالة مباني المكان', () => { S.edit(() => { P.actors = P.actors.filter((a) => !/^set_/.test(a.id)); delete P.place.preset; }, { level: 'world' }); this.render(); }, { ic: 'trash', cls: 'ghost sm' }) : null);
  }

  // --- scene --------------------------------------------------------------------------------------------------------------------
  scene() {
    const S = this.S, P = S.p, many = S.movie.scenes.length > 1, sky = (k, v, live) => { S.edit(() => { P.sky[k] = v; }, { level: 'none', key: 'sky' + k, ui: false }); S.stage.sky.set(P.sky, S.stage.renderer).then(() => (S.dirty = true)); void live; }, pl = (k, v, l = 'world') => S.edit(() => { P.place[k] = v; }, { level: l });
    return [this.head('المشهد'), h('div.scroll', {}, field('اسم الفيلم', S.movie.name, (v) => { S.edit(() => { S.movie.name = v || 'فيلم'; if (!many) P.name = S.movie.name; }, { level: 'none' }); S.topBar(); }), many && field('اسم المشهد', P.name, (v) => S.edit(() => { P.name = v || 'مشهد'; }, { level: 'none' })), num(many ? 'طول المشهد (ث)' : 'طول الفيلم (ث)', P.duration, (v) => S.edit(() => { P.duration = clamp(v, 1, 1800); })),
      select('إطار الصورة', [['1.7778', 'عريض 16:9'], ['2.39', 'سينمائي 2.39:1'], ['1.3333', 'كلاسيكي 4:3'], ['0.5625', 'عمودي 9:16'], ['1', 'مربع 1:1']], String(+(+P.aspect).toFixed(4)), (v) => S.edit(() => { P.aspect = +v === 1.7778 ? 16 / 9 : +v; }, { level: 'none' })), check('اهتزاز الكاميرا من الانفجارات', P.shake !== false, (v) => S.edit(() => { P.shake = v; }, { level: 'none' })),
      this.speeds(P),
      h('h3', {}, 'السماء والضوء'), select('السماء', (S.stage.sky.skies || []).map((s) => [s.id, s.name]), P.sky.sky, (v) => sky('sky', v)), slider('اتجاه الشمس', { min: 0, max: 360, step: 1, value: Math.round((P.sky.turn || 0) * DEG), unit: '°', oninput: (v) => sky('turn', v / DEG) }), slider('الليل', { min: 0, max: 1, step: 0.01, value: P.sky.night || 0, oninput: (v) => sky('night', v) }), slider('التعريض', { min: 0.3, max: 3, step: 0.05, value: P.sky.exposure, oninput: (v) => sky('exposure', v) }), slider('الغبار والضباب', { min: 0, max: 2, step: 0.02, value: P.sky.haze, oninput: (v) => sky('haze', v) }),
      h('h3', {}, 'المكان الجاهز'), this.presets(P),
      h('h3', {}, 'الأرض'), select('التربة', Object.entries(GROUNDS), P.place.ground, (v) => pl('ground', v)), select('صخور المنحدرات', Object.entries(GROUNDS), P.place.rock, (v) => pl('rock', v)), slider('نباتات وصخور', { min: 0, max: 1.5, step: 0.05, value: P.place.scatter, onchange: (v) => pl('scatter', v) }), slider('منطقة مستوية حول المركز', { min: 0, max: 400, step: 10, value: P.place.flatten, unit: 'م', onchange: (v) => pl('flatten', v) }), slider('مبالغة التضاريس', { min: 0.3, max: 3, step: 0.05, value: P.place.relief, unit: '×', onchange: (v) => pl('relief', v) }), check('صور الأقمار على الأرض (إنترنت)', P.place.satellite, (v) => pl('satellite', v)),
      h('h3', {}, 'الصوت العام'), this.sound('أجواء المكان', P.ambience, (v) => S.edit(() => { P.ambience = v; }, { level: 'none' }), { auto: 'صمت', cat: 'ambience' }), slider('مستوى الأجواء', { min: 0, max: 1.5, step: 0.05, value: P.ambienceGain ?? 0.35, onchange: (v) => S.edit(() => { P.ambienceGain = v; }, { level: 'none' }) }), this.sound('موسيقى', P.music, (v) => S.edit(() => { P.music = v; }, { level: 'none' }), { auto: 'بلا موسيقى', cat: 'imported' }), slider('مستوى الموسيقى', { min: 0, max: 1.5, step: 0.05, value: P.musicGain ?? 0.5, onchange: (v) => S.edit(() => { P.musicGain = v; }, { level: 'none' }) }))];
  }
  /** slow motion, fast motion and freezes of the scene */
  speeds(P) {
    const S = this.S, K = P.speed || [], put = (f) => S.edit(() => { f(); P.speed.sort((a, b) => a.t - b.t); if (!P.speed.length) delete P.speed; }), add = (k) => put(() => { P.speed ??= []; const n = P.speed.find((x) => Math.abs(x.t - S.t) < 0.02 && !x.freeze === !k.freeze); n ? Object.assign(n, k) : P.speed.push({ t: +S.t.toFixed(2), ...k }); }), sum = S.length(P);
    return h('div', { style: { display: 'grid', gap: '6px' } }, h('h3', {}, 'السرعة والبطء'), h('p.mu', {}, `يُضاف التغيير عند المؤشر ${fmtTime(S.t).slice(0, 7)}`), h('div.grid2', {}, btn('إبطاء ¼', () => add({ rate: 0.25, ease: 0.3 }), { cls: 'sm' }), btn('إبطاء ½', () => add({ rate: 0.5, ease: 0.3 }), { cls: 'sm' }), btn('تسريع ×3', () => add({ rate: 3, ease: 0.3 }), { cls: 'sm' }), btn('عودة للطبيعي', () => add({ rate: 1, ease: 0.3 }), { cls: 'sm' }), btn('تجميد الصورة', () => add({ freeze: 1.5 }), { cls: 'sm' })),
      K.map((k) => h('div', { style: { display: 'grid', gap: '4px', borderTop: '1px solid var(--ln)', paddingTop: '6px' } }, h('div.grid2', {}, num('عند (ث)', k.t, (v) => put(() => { k.t = clamp(v, 0, P.duration); })), k.freeze ? num('تجميد (ث)', k.freeze, (v) => put(() => { k.freeze = clamp(v, 0.05, 60); })) : num('السرعة ×', k.rate, (v) => put(() => { k.rate = clamp(v, 0.02, 16); }))), h('div.row', {}, !k.freeze && num('تدرّج (ث)', k.ease || 0, (v) => put(() => { k.ease = clamp(v, 0, 20); })), btn('', () => put(() => { P.speed = P.speed.filter((x) => x !== k); }), { ic: 'trash', cls: 'ghost', title: 'حذف تغيير السرعة' })))), K.length ? h('p.mu', {}, `مدة العرض بعد تغيير السرعة ${sum.toFixed(1)} ثانية`) : null);
  }
  list() { const S = this.S; return [this.head('عناصر المشهد'), h('div.scroll', {}, S.p.actors.length ? h('div.list', {}, S.p.actors.map((d) => h('div.li', { onclick: () => { S.select({ type: 'actor', id: d.id }); S.focusSel(); } }, icon(S.isSoldier(d) ? 'person' : 'wheel'), h('b', {}, S.name(d.id)), btn('', (e) => { e.stopPropagation(); S.edit(() => { d.hidden = !d.hidden || undefined; }); }, { ic: 'eye', cls: 'ghost', title: 'إظهار أو إخفاء', on: !d.hidden })))) : h('p', {}, 'المشهد فارغ. اضغط «إضافة» لاختيار شخصية أو آلية.'))]; }
}
