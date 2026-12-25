import { h, btn, sheet, fill, toast, select, num, seg, ask, icon } from './dom.js';
import { db, saveFile } from '../lib/store.js';
import { newProject } from '../film/film.js';
import { asMovie } from '../film/script.js';
import { copies, keep } from './studio.js';
import { openCode } from './code.js';
import { exportFilm } from '../film/export.js';
import { uid, fmtTime, nScenes } from '../lib/util.js';

export const safe = (s) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'film';
/** The film shown on first launch: one tank against another, infantry either side. It is an ordinary project and can be edited or deleted. */
export function starter() {
  const p = newProject(); Object.assign(p, { name: 'كمين الوادي', duration: 24, ambienceGain: 0.3 }); Object.assign(p.place, { lat: 15.462, lon: 45.325, name: 'مأرب', flatten: 160, scatter: 0.5 }); p.sky = { sky: 'desert_day', turn: 2.1, exposure: 1, haze: 0.35, night: 0 };
  const g = (id, asset, weapon, keys, acts = [], o = {}) => ({ id, asset, weapon, ready: 'ready', stance: 'stand', keys, acts, ...o }), f = (id, t, dur, a, o = {}) => ({ id, type: 'fire', t, dur, target: { a }, ...o });
  p.actors = [
    { id: 't1', asset: 't72', keys: [{ t: 0, x: -14, z: -46 }, { t: 9, x: -11, z: 8 }, { t: 11, x: -11, z: 12 }], acts: [{ id: 'l1', type: 'look', t: 6, dur: 4, target: { a: 'e0' } }, f('s1', 11.6, 1, 'e0', { weapon: 'cannon', count: 1 })] },
    g('a1', 'sergeant', 'm4a1', [{ t: 0, x: -3, z: -12 }, { t: 6.4, x: -1.5, z: 9 }], [{ id: 'c1', type: 'stance', t: 6.6, stance: 'crouch', ready: 'aim' }, f('f1', 8, 2, 'e1'), f('f1b', 13.6, 1.6, 'e2')]),
    g('a2', 'desert_trooper', 'ak74m', [{ t: 0, x: 1.5, z: -14 }, { t: 6.8, x: 3.2, z: 8 }], [f('f2', 8.8, 2.4, 'e2')]),
    g('a3', 'heavy_trooper', 'pkm', [{ t: 0, x: -6, z: -14 }, { t: 7.4, x: -5.4, z: 7 }], [{ id: 'c3', type: 'stance', t: 7.6, stance: 'prone', ready: 'aim' }, f('f3', 10, 3, 'e2')]),
    { id: 'e0', asset: 'bmp3', keys: [{ t: 0, x: 26, z: 104 }, { t: 11, x: 8, z: 84 }], acts: [f('x0', 9.6, 1.4, 'a9', { weapon: 'autocannon', target: { p: [2, 0.4, 22] } })] },
    g('e1', 'forest_trooper', 'ak12', [{ t: 0, x: 8, z: 58, yaw: 3.2 }, { t: 6, x: 4, z: 48 }], [f('x1', 6.8, 2, 'a1', { lethal: false, spread: 3 })]),
    g('e2', 'rifleman', 'ak74m', [{ t: 0, x: 15, z: 62, yaw: 3.2 }, { t: 7.5, x: 10, z: 46 }], [f('x2', 8.2, 5, 'a2', { lethal: false, spread: 3 })], { stance: 'crouch' }),
    { id: 'b1', asset: 'sandbags', keys: [{ t: 0, x: -1.4, z: 11.2, yaw: 0 }], acts: [] }, { id: 'b2', asset: 'burnt_car', keys: [{ t: 0, x: 19, z: 31, yaw: 0.9 }], acts: [] }, { id: 'b3', asset: 'barrel', keys: [{ t: 0, x: 11.6, z: 80, yaw: 0 }], acts: [] },
    { id: 'h1', asset: 'ah1z', keys: [{ t: 0, x: -150, z: -170, y: 32 }, { t: 16, x: -26, z: -12, y: 24 }, { t: 24, x: 70, z: 140, y: 30 }], acts: [] },
  ];
  const c = (id, t, pos, tgt, o = {}) => ({ id, t, pos, tgt, fov: 38, hand: 0.35, ...o });
  p.cams = [
    c('k1', 0, [-4, 1.2, -34], [-12, 2.2, -46], { cut: true, look: 't1', fov: 30, hand: 0.5 }), c('k2', 4, [-3.4, 1.4, -20], [-12, 2, -20], { look: 't1', fov: 38 }),
    c('k3', 4.01, [1.6, 0.35, 3.4], [0, 1.25, 0], { cut: true, follow: 'a1', fov: 36, hand: 0.7 }), c('k4', 5.4, [1.5, 0.3, 2.8], [0, 1.1, 0], { follow: 'a1', fov: 34, hand: 0.5 }),
    c('k5', 5.41, [-1.1, 1.9, 5.3], [4, 1.1, 48], { cut: true, fov: 40, hand: 0.8 }), c('k6', 10.4, [-0.9, 1.8, 5.6], [8, 1.1, 48], { fov: 36, hand: 0.8 }),
    c('k7', 10.41, [-18.5, 2.3, 4], [-8, 2.3, 20], { cut: true, fov: 44, hand: 0.6 }), c('k8', 12, [-18, 2.4, 5], [-2, 2.4, 40], { fov: 42, hand: 0.6 }),
    c('k9', 12.01, [22, 2.1, 68], [8, 1.6, 84], { cut: true, fov: 40, hand: 0.6 }), c('k10', 16, [24, 2.7, 65], [8, 2, 84], { fov: 38, hand: 0.4 }),
    c('k11', 16.01, [6, 2.2, -6], [-10, 14, 0], { cut: true, look: 'h1', fov: 42, hand: 0.5 }), c('k12', 24, [6, 5.5, -10], [8, 4, 80], { fov: 40, hand: 0.3 }),
  ];
  p.events = [{ id: 'v1', type: 'fade', t: 0, dur: 1.2, dir: 'in' }, { id: 'v2', type: 'title', t: 0.8, dur: 3, text: 'كمين الوادي', sub: 'مأرب', style: 'place' }, { id: 'v3', type: 'fade', t: 22.6, dur: 1.4, dir: 'out' }]; return p;
}

const clone = (x) => JSON.parse(JSON.stringify(x));
export function openProjects(S) {
  const day = (t) => new Date(t).toLocaleDateString('ar', { day: 'numeric', month: 'short' }), list = h('div.list'), draw = async () => {
    const all = await db.all('projects').catch(() => []), A = all.filter((r) => (r.p || r.film) && !r.of).sort((a, b) => b.at - a.at), old = new Set(all.map((r) => r.of));
    fill(list, A.length ? A.map((r) => { const m = asMovie(r.film || r.p), n = m.scenes.length, open = r.id === S.movie?.id; return h('div.li' + (open ? '.on' : ''), { onclick: async () => { if (!open) { await S.saveNow(); s.close(); S.open(r.film || r.p); } else s.close(); } }, r.thumb ? h('img', { src: r.thumb, alt: '', style: { width: '84px', height: '47px', objectFit: 'cover', borderRadius: '4px' } }) : icon('film'), h('b', {}, m.name), h('time', {}, `${n > 1 ? nScenes(n) + '، ' : ''}${fmtTime(m.scenes.reduce((a, x) => a + S.length(x), 0)).slice(0, 5)}  ${day(r.at)}`),
      old.has(r.id) && btn('', (e) => { e.stopPropagation(); past(r.id, m.name); }, { ic: 'undo', cls: 'ghost', title: 'النسخ السابقة' }), btn('', async (e) => { e.stopPropagation(); const c = clone(m); c.id = uid('film_'); c.name += ' (نسخة)'; const one = c.scenes.length === 1 && !c.music; await db.put('projects', { id: c.id, at: Date.now(), thumb: r.thumb, ...(one ? { p: { ...c.scenes[0], id: c.id, name: c.name } } : { film: c }) }); draw(); }, { ic: 'copy', cls: 'ghost', title: 'نسخ' }), !open && btn('', async (e) => { e.stopPropagation(); if (await ask('حذف الفيلم', `حذف «${m.name}» ونسخه السابقة نهائياً؟`, 'حذف', true)) { for (const c of await copies(r.id)) await db.del('projects', c.id); await db.del('projects', r.id); draw(); } }, { ic: 'trash', cls: 'ghost', title: 'حذف' })); }) : h('p.mu', {}, 'لا أفلام محفوظة بعد.'));
  };
  /** earlier copies of one film, kept while working and before code replaces it */
  const past = async (id, name) => {
    const L = await copies(id), w = sheet(`النسخ السابقة من «${name}»`, [h('p.mu', {}, 'تُحفظ نسخة كل بضع دقائق من العمل، وقبل أن يحل كود جديد محل الفيلم. الرجوع لا يمحو الحالة الحالية، فهي تُحفظ نسخة أيضاً.'), h('div.list', {}, L.map((c) => h('div.li', {}, h('b', {}, new Date(c.at).toLocaleString('ar', { weekday: 'long', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })), h('time', {}, `${nScenes(c.film.scenes.length)}`), btn('ارجع إليها', async () => { const cur = (await db.get('projects', id)) || {}; if (id === S.movie.id) await keep(id, clone(S.movie)); else if (cur.film || cur.p) await keep(id, asMovie(cur.film || cur.p)); w.close(); s.close(); if (id !== S.movie.id) await S.saveNow(); await S.open({ ...clone(c.film), id }); await S.saveNow(); toast('رجع الفيلم إلى النسخة السابقة'); }, { cls: 'sm' }))))]);
  };
  const go = async (p) => { await S.saveNow(); s.close(); await S.open(p); S.saveSoon(); };
  const s = sheet('أفلامي', list, { wide: true, foot: [btn('فيلم جديد', async () => { await go(newProject()); }, { ic: 'add', cls: 'pri' }), btn('من كود أو ملف', () => { s.close(); openCode(S); }, { ic: 'code' }), btn('المشهد التجريبي', () => go(starter()), { ic: 'film' }), window.StudioHost?.openClassic && btn('محاكي الخرائط القديم', () => window.StudioHost.openClassic())].filter(Boolean) }); S.saveNow().then(draw);
}

export function openExport(S) {
  S.pause(); const many = S.movie.scenes.length > 1, A = S.p.aspect, even = (n) => Math.round(n / 2) * 2, dims = (r) => (A >= 1 ? [even(r * Math.max(A, 16 / 9 > A ? A : 16 / 9)), even(A >= 16 / 9 ? r * (16 / 9) / A : r)] : [r, even(r / A)]); const o = { r: 1080, fps: 30, q: 1, t0: 0, t1: S.p.duration, all: many, format: 'mp4' }, secs = () => (o.all ? S.total : S.film.clock.wall(o.t1) - S.film.clock.wall(o.t0)); let ctl = null;
  const info = h('p.mu'), bar = h('progress', { max: 1, value: 0, hidden: true }), note = h('p', { role: 'status' }), upd = () => { const [w, y] = dims(o.r), mb = rate() * secs() / 8e6; range.style.display = o.all ? 'none' : ''; fill(info, h('span.ltr', {}, `${w} × ${y}`), `، ${o.fps} إطاراً في الثانية، ${fmtTime(secs()).slice(0, 5)} دقيقة، نحو ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} ميغابايت`, mb > 700 && h('span.warn', {}, ' الملف كبير وقد لا تكفي ذاكرة الهاتف. اختر دقة أقل أو صدّر المشاهد واحداً واحداً.')); }, rate = () => { const [w, y] = dims(o.r); return Math.round(w * y * o.fps * 0.13 * o.q); };
  const range = h('div.grid2', {}, num('من (ث)', o.t0, (v) => { o.t0 = Math.max(0, Math.min(v, o.t1 - 0.1)); upd(); }), num('إلى (ث)', o.t1, (v) => { o.t1 = Math.min(S.p.duration, Math.max(v, o.t0 + 0.1)); upd(); }));
  const form = h('div', { style: { display: 'grid', gap: '10px' } }, many && seg([[true, `الفيلم كله (${nScenes(S.movie.scenes.length)})`], [false, 'هذا المشهد فقط']], o.all, (v) => { o.all = v; upd(); }), select('الدقة', [[720, 'HD 720'], [1080, 'Full HD 1080'], [1440, '2K 1440'], [2160, '4K 2160']], o.r, (v) => { o.r = +v; upd(); }), h('div', {}, h('p.mu', {}, 'إطارات في الثانية'), seg([[24, '24 سينمائي'], [30, '30'], [60, '60']], o.fps, (v) => { o.fps = v; upd(); })), h('div', {}, h('p.mu', {}, 'الجودة'), seg([[0.5, 'خفيفة'], [1, 'عالية'], [2, 'أقصى']], o.q, (v) => { o.q = v; upd(); })), range, S.p.cams.length ? null : h('p', {}, 'لا توجد لقطات كاميرا. سيُصوَّر الفيلم من زاوية العرض الحالية.'), info);
  const start = btn('تصدير الفيديو', async () => {
    ctl = new AbortController(); form.style.display = 'none'; start.hidden = true; bar.hidden = false; const T0 = performance.now(), si0 = S.si; let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
    try {
      const [width, height] = dims(o.r); if (S.pending) S.film.compile(), (S.pending = 0);
      const r = await exportFilm({ stage: S.stage, film: S.film, mixer: S.mixer, width, height, fps: o.fps, parts: S.parts(o.all, o.t0, o.t1), bitrate: rate(), format: o.format, signal: ctl.signal, onProgress: (k, m, i, n) => { bar.value = k; const el = (performance.now() - T0) / 1000; note.textContent = i ? `إطار ${i} من ${n}${k > 0.05 ? `، يتبقى نحو ${fmtTime(el / k * (1 - k)).slice(0, 5)}` : ''}` : m; } });
      note.textContent = 'حفظ الملف'; const where = await saveFile(`${safe(o.all || !many ? S.movie.name : `${S.movie.name} - ${S.p.name}`)}.${r.ext}`, r.blob, (k) => (bar.value = k)); s.close(); toast(`حُفظ الفيلم: ${where}${r.audio ? '' : ' (بلا صوت: الجهاز لا يدعم ترميز الصوت)'}${r.codec === 'avc' || o.format !== 'mp4' ? '' : ` (ترميز ${r.codec.toUpperCase()}: قد لا تقبله بعض التطبيقات، جرّب دقة 720)`}`);
    } catch (e) { if (e.name === 'AbortError') { toast('أُلغي التصدير'); s.close(); } else { console.error(e); note.textContent = 'توقف التصدير: ' + (e.message || e); form.style.display = 'grid'; start.hidden = false; bar.hidden = true; } } finally { ctl = null; lock?.release?.(); if (S.si !== si0) await S.scene(si0).catch(() => {}); S.dirty = true; }
  }, { cls: 'pri', ic: 'film' });
  const s = sheet('تصدير الفيلم', [form, note, bar], { foot: [start, btn('إلغاء', () => (ctl ? ctl.abort() : s.close()))], onclose: () => ctl?.abort() }); upd();
}

export function openCredits(S) {
  const seen = new Map(); for (const c of S.lib.credits) { const k = c.credit; if (!k) continue; const K = [k.title, k.author, k.license].join('|'); if (!seen.has(K)) seen.set(K, k); }
  const extra = [{ title: 'Microsoft Rocketbox Avatar Library', author: 'Copyright (c) 2020 Microsoft', license: 'MIT', url: 'https://github.com/microsoft/Microsoft-Rocketbox' }, { title: '3D models by vinish.dev', author: 'vinish.dev', license: 'CC BY 4.0', url: 'https://vinish.dev/free-3d-models/' }, { title: 'CMU Graphics Lab Motion Capture Database', author: 'Carnegie Mellon University', license: 'Free use', url: 'http://mocap.cs.cmu.edu' }, { title: '100STYLE motion capture', author: 'Ian Mason et al.', license: 'CC BY 4.0', url: 'https://www.ianxmason.com/100style/' }, { title: 'Ground textures, skies', author: 'Poly Haven, ambientCG', license: 'CC0', url: 'https://polyhaven.com' }, { title: 'Free SFX Library: public domain sound effects (lavenderdotpet, plinkfx, Red Eclipse, Kenney sfx-kit and others)', author: 'Robj1925 and the authors named in audio.json', license: 'CC0 1.0', url: 'https://github.com/Robj1925/free-sfx-library' }, { title: 'Muster WWII Model Archive: T-34-85 and Tiger I, modelled in code', author: 'Kenton-GMI/muster-ww2', license: 'MIT', url: 'https://github.com/Kenton-GMI/muster-ww2' }, { title: 'Smoke and explosion flipbooks', author: 'Unity Labs Paris', license: 'CC0', url: 'https://blog.unity.com' }, { title: 'Borders and coastlines', author: 'Natural Earth', license: 'Public domain', url: 'https://www.naturalearthdata.com' }, { title: 'Terrain Tiles', author: 'Mapzen, AWS Open Data; SRTM, GMTED, ETOPO1', license: 'Open data', url: 'https://registry.opendata.aws/terrain-tiles/' }, { title: 'Offline Alps elevation', author: 'Mapterhorn, Copernicus DEM', license: 'Open data', url: 'https://mapterhorn.com' }, { title: 'Sentinel-2 cloudless 2016', author: 'EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', license: 'CC BY 4.0', url: 'https://s2maps.eu' }, { title: 'IBM Plex Sans Arabic', author: 'IBM Corp.', license: 'OFL 1.1', url: 'https://github.com/IBM/plex' }, { title: 'three.js, Jolt Physics, Mediabunny', author: 'their authors', license: 'MIT / MIT / MPL-2.0', url: 'https://threejs.org' }];
  sheet('المصادر والحقوق', [h('p.mu', {}, 'المحتوى المدمج مجاني ومتاح برخص مفتوحة. رخص CC BY تشترط ذكر أصحابها عند نشر الفيلم.'), h('div.list', { dir: 'ltr' }, [...extra, ...seen.values()].map((k) => h('div', { style: { padding: '6px 0', borderBottom: '1px solid var(--ln)', textAlign: 'left' } }, h('div', {}, k.title || k.url), h('div.mu', {}, [k.author, k.license].filter(Boolean).join(' · ')), k.url && h('div.mu', { style: { overflowWrap: 'anywhere', userSelect: 'text' } }, k.url))))], { wide: true, foot: [btn('حفظ القائمة ملفاً نصياً', async () => { await saveFile('credits.txt', new Blob([[...extra, ...seen.values()].map((k) => [k.title, k.author, k.license, k.url].filter(Boolean).join(' — ')).join('\n')], { type: 'text/plain' })); toast('حُفظت القائمة'); }, { ic: 'save' })] });
}
