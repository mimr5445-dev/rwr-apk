import * as THREE from 'three';
import { h, btn, icon, toast, ask } from './dom.js';
import { Stage } from '../stage.js';
import { newProject, ORDNANCE } from '../film/film.js';
import { atAngle } from '../film/track.js';
import { drawOverlay } from '../film/export.js';
import { Mixer } from '../film/audio.js';
import { db } from '../lib/store.js';
import { clamp, uid, fmtTime } from '../lib/util.js';
import { Timeline } from './timeline.js';
import { Inspector } from './inspector.js';
import { openLibrary } from './library.js';
import { openSettings } from './settings.js';
import { updates } from '../lib/updates.js';
import { openProjects, openExport, starter } from './dialogs.js';
import { openCode } from './code.js';
import { openScenes } from './scenes.js';
import { asMovie } from '../film/script.js';
import { shotKeys } from '../film/shots.js';
import { Clock } from '../film/clock.js';
import { openWorld } from '../world/globe.js';
import { openLab } from '../lab/lab.js';
import { Pilot } from './pilot.js';

const V = THREE.Vector3, v1 = new V(), v2 = new V(), v3 = new V();
export const FLY = ['jet', 'heli', 'prop'];
export const PACES = { soldier: [['crawl', 'زحف', 0.6], ['walk', 'مشي', 1.35], ['jog', 'هرولة', 2.6], ['run', 'ركض', 4.2], ['sprint', 'عدو', 6]], machine: [['slow', 'بطيء', 0.25], ['mid', 'متوسط', 0.55], ['fast', 'سريع', 0.9]] };

export class Studio {
  constructor(root, lib) {
    this.root = root; this.lib = lib; this.t = 0; this.sel = null; this.undoS = []; this.redoS = []; this.dirty = true; this.pace = { soldier: 'walk', machine: 'mid' }; this.autoKey = false; this.snap = true; this.quality = 0; this.view = { path: true };
    this.canvas = h('canvas', { 'aria-label': 'مشهد الفيلم' }); this.ov = h('canvas.ov'); this.hint = h('div.hint'); this.note = h('span.note', { role: 'status' }); this.guides = false;
    this.top = h('header.top'); this.rail = h('nav.rail', { 'aria-label': 'أدوات' }); this.viewEl = h('main.view', {}, this.canvas, this.ov, this.hint, (this.vt = h('div.vtools')));
    this.el = h('div.studio', {}, this.top, this.rail, this.viewEl); root.append(this.el);
    this.stage = new Stage(this.canvas, lib); this.film = this.stage.film; this.mixer = new Mixer(lib); this.film.ctx.voice = (a, x) => (a.sound ? this.mixer.level(a.sound, x) : null);
    this.side = new Inspector(this); this.tl = new Timeline(this); this.el.append(this.side.el, this.tl.el); this.pilot = new Pilot(this);
    this.#rail(); this.#tools(); this.#pointer(); new ResizeObserver(() => this.resize()).observe(this.viewEl); addEventListener('keydown', (e) => this.#key(e));
    addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.saveNow(); } });
    this.stage.ctl.addEventListener('change', () => (this.dirty = true)); this.last = 0; const loop = (n) => { requestAnimationFrame(loop); this.#frame(n); }; requestAnimationFrame(loop);
  }
  resize() { const r = this.viewEl.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return; this.stage.resize(r.width, r.height, devicePixelRatio); const d = Math.min(devicePixelRatio, 2); this.ov.width = r.width * d; this.ov.height = r.height * d; this.od = d; this._ovClear = false; this.dirty = true; }

  // --- project -------------------------------------------------------------------------------------------------------------
  /** p: a film ({ scenes }) or a project of a single scene */
  async open(p, at = 0) {
    this.pause(); this.reel = false; this.movie = asMovie(p); this.undoS = []; this.redoS = []; this.keptAt = 0; await this.scene(Math.min(at, this.movie.scenes.length - 1));
    db.put('projects', { id: 'last', ref: this.movie.id }).catch(() => {});
  }
  /** puts one scene of the film on stage; the last picture stays up until it is ready */
  async scene(i, { through } = {}) {
    this.#halt(); while (this.applying) await new Promise((r) => setTimeout(r, 30)); const p = (this.p = this.movie.scenes[i]); this.si = i; this.sel = null; this.t = 0; this.mode = null; this.pending = 0; this.setHint(); this.applying = this.loading = true; this.busy('بناء الموقع');
    try { await this.stage.world(p, (n) => this.worldNote(n)); this.busy('تحميل النماذج'); this.film.project = p; this.links(); await this.film.sync(); this.report(); this.mixer.preload(this.film).catch(() => {}); } finally { this.applying = this.loading = false; this.busy(null); this.cooked = false; }
    if (p.cams.length) this.goCam(p.cams[0]); else this.frameAll(); this.setThrough(through ?? !!p.cams.length); this.topBar(); this.ui(); if (this.pending) this.#apply();
  }
  /** what a scene needs to know about its neighbours: how it begins and ends, and where the film music has got to */
  links() {
    const M = this.movie, i = this.si, S = M.scenes; for (const s of S) { s.aspect = this.p.aspect; if (this.p.bars) s.bars = this.p.bars; else delete s.bars; }
    this.film.passage = { in: i && S[i].passage ? { ...S[i].passage } : null, out: S[i + 1]?.passage || null }; this.film.score = M.music ? { id: M.music, gain: M.musicGain, loop: M.musicLoop !== false, from: S.slice(0, i).reduce((a, s) => a + this.length(s), 0) } : null;
  }
  /** real seconds a scene lasts, slow and fast motion included */
  length(s) { return new Clock(s.speed, s.duration).length; }
  get total() { return this.movie.scenes.reduce((a, s) => a + this.length(s), 0); }
  /** the whole film, scene after scene */
  async playAll(from = 0) { this.pause(); if (this.si !== from) await this.scene(from); this.t = 0; if (this.p.cams.length) this.setThrough(true); this.reel = this.movie.scenes.length > 1; await this.play(true); }
  async #next() {
    const S = this.stage, r = S.frame(), k = this.canvas.width / S.w, c = h('canvas', { width: Math.round(r.w * k), height: Math.round(r.h * k) }), g = c.getContext('2d'); S.render(this.t); this.#overlay(); g.drawImage(this.canvas, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, c.width, c.height); g.drawImage(this.ov, r.x * this.od, r.y * this.od, r.w * this.od, r.h * this.od, 0, 0, c.width, c.height);
    const i = this.si + 1; this.#halt(); try { await this.scene(i); if (!this.reel) return; if (this.film.passage.in) this.film.passage.in.img = c; await this.play(true); } catch (e) { this.reel = false; toast('توقف الفيلم: ' + (e.message || e), true); }
  }
  /** the scenes as the video export wants them */
  parts(all, t0, t1) { const f = this.film; if (!all) return [{ t0, t1, length: f.clock.wall(t1) - f.clock.wall(t0) }]; return this.movie.scenes.map((s, i) => ({ t0: 0, t1: s.duration, length: this.length(s), load: () => (this.si === i ? null : this.scene(i)) })); }
  worldNote(n) { this.src = n; if (n === 'coarse') toast('لا يوجد اتصال: تضاريس هذا الموقع تقريبية. تُحمَّل التضاريس الدقيقة عند الاتصال.'); if (n === 'no-satellite') toast('تعذر تحميل صور الأقمار. تحقق من الاتصال.', true); }
  report() { for (const r of this.film.rt.values()) if (r.error) toast(`${r.def.name || r.it?.name || r.def.asset}: ${r.error}`, true); }
  busy(m) { this.note.textContent = m ? m + '…' : ''; this.isBusy = !!m; }
  actor(id = this.sel?.id) { return this.p.actors.find((a) => a.id === id); }
  rt(id = this.sel?.id) { return this.film.rt.get(id); }
  item(d) { return this.lib.item(d?.asset); }
  name(id) { const d = this.actor(id); return d ? d.name || this.item(d)?.name || d.asset : 'محذوف'; }
  isSoldier(d) { return this.item(d)?.kind === 'characters'; }
  isFly(d) { return FLY.includes(this.item(d)?.drive); }

  /** Every change goes through here: undo, recompile, save. level: 'act' | 'asset' | 'world' | 'none' */
  edit(fn, { level = 'act', key, ui = true } = {}) {
    const now = performance.now(); if (!key || key !== this.lastKey || now - this.lastAt > 900) { this.undoS.push(this.#snap()); if (this.undoS.length > 40) this.undoS.shift(); } this.lastKey = key; this.lastAt = now; this.redoS = [];
    if (this.playing) this.pause(); const out = fn(this.p); this.#after(level, ui); return out;
  }
  #snap() { return JSON.stringify({ i: this.si, m: this.movie }); }
  #after(level, ui = true) { this.links(); this.film.cameraDirty(); const o = { none: 0, act: 1, asset: 2, world: 3 }; this.pending = Math.max(this.pending || 0, o[level]); this.saveSoon(); if (ui) this.ui(); this.dirty = true; if (this.pending >= 2) this.#apply(); }
  async #apply() { const l = this.pending; this.pending = 0; if (!l) return; if (l === 1) { this.film.compile(); this.film.cameraDirty(); this.mixer.preload(this.film).catch(() => {}); this.dirty = true; this.cooked = false; return; } if (this.applying) { this.pending = Math.max(this.pending, l); return; } this.applying = true; try { if (l === 3) { this.busy('بناء الموقع'); await this.stage.world(this.p, (n) => this.worldNote(n)); } this.busy('تحميل النماذج'); await this.film.sync(); this.report(); this.mixer.preload(this.film).catch(() => {}); } catch (e) { toast('تعذر تحديث المشهد: ' + (e.message || e), true); } finally { this.applying = false; this.busy(null); this.dirty = true; this.cooked = false; this.ui(); if (this.pending) this.#apply(); } }
  /** finish a pending edit before an operation that must see it immediately (play, export, driving) */
  async flush() { while (this.applying) await new Promise((r) => setTimeout(r, 30)); if (this.pending) await this.#apply(); while (this.applying) await new Promise((r) => setTimeout(r, 30)); }
  history(d) { const A = d < 0 ? this.undoS : this.redoS, B = d < 0 ? this.redoS : this.undoS; if (!A.length) return; const cur = this.#snap(), old = this.p, was = this.si; B.push(cur); const z = JSON.parse(A.pop()); this.movie = z.m; this.si = z.i; this.p = z.m.scenes[z.i]; this.film.project = this.p; if (was !== this.si) { this.sel = null; this.t = 0; } this.t = Math.min(this.t, this.p.duration); this.topBar(); this.lastKey = null; if (this.sel?.type === 'actor') { if (!this.actor()) this.sel = null; else { if (this.sel.act) this.sel.act = this.actor().acts.find((a) => a.id === this.sel.act.id); this.sel.key = null; } } const w = JSON.stringify([old.place, old.sky]) !== JSON.stringify([this.p.place, this.p.sky]); this.#after(w ? 'world' : 'asset'); }
  saveSoon() { clearTimeout(this.st); this.st = setTimeout(() => this.saveNow(), 1200); }
  async saveNow() { if (!this.p) return; clearTimeout(this.st); const M = this.movie, at = Date.now(); try { const m = JSON.parse(JSON.stringify(M)), rec = { id: M.id, at, ...(m.scenes.length > 1 || m.music || m.code || m.scenes[0].speed ? { film: m } : { p: { ...m.scenes[0], id: M.id, name: M.name, ...(m.code && { code: true }) } }) }; if (this.thumbOf !== M.id) { this.thumb = null; this.thumbAt = -1e9; this.thumbOf = M.id; } if (!this.stage.exporting && !this.loading && !this.playing && !this.pilot.on && performance.now() - this.thumbAt > 60000) { this.thumbAt = performance.now(); this.stage.render(this.t); const c = h('canvas', { width: 240, height: 135 }), s = this.canvas, k = Math.min(s.width / 16, s.height / 9); c.getContext('2d').drawImage(s, (s.width - k * 16) / 2, (s.height - k * 9) / 2, k * 16, k * 9, 0, 0, 240, 135); this.thumb = await new Promise((ok) => c.toBlob((b) => { if (!b) return ok(null); const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }, 'image/jpeg', 0.7)); this.dirty = true; } rec.thumb = this.thumb; await db.put('projects', rec); if (at - (this.keptAt || 0) > 600000) { this.keptAt = at; await keep(M.id, m); } } catch (e) { toast('تعذر حفظ المشروع: مساحة التخزين ممتلئة أو محظورة.', true); console.warn(e); } }

  // --- chrome ----------------------------------------------------------------------------------------------------------------
  topBar() {
    const n = this.movie.scenes.length; this.top.replaceChildren(btn('', () => openProjects(this), { ic: 'menu', cls: 'ghost', title: 'الأفلام' }), h('span.name', {}, this.movie.name), btn(n > 1 ? `المشهد ${this.si + 1} من ${n}` : 'المشاهد', () => openScenes(this), { ic: 'film', cls: 'ghost sm' }), h('span.sp'), (this.bu = btn('', () => this.history(-1), { ic: 'undo', cls: 'ghost', title: 'تراجع', disabled: !this.undoS.length })), (this.br = btn('', () => this.history(1), { ic: 'redo', cls: 'ghost', title: 'إعادة', disabled: !this.redoS.length })), btn('كود', () => openCode(this), { ic: 'code', cls: 'ghost', title: 'تشغيل وتصدير الكود' }), btn('الموقع', () => openWorld(this), { ic: 'globe', cls: 'ghost' }), btn('المختبر', () => openLab(this), { ic: 'bone', cls: 'ghost', title: 'مختبر الحركة والعظام' }), btn('', () => openSettings(this), { ic: 'gear', cls: 'ghost' + (updates.newest ? ' dot' : ''), title: 'الإعدادات والتحديثات' }), btn('تصدير', () => openExport(this), { ic: 'save', cls: 'pri' }));
  }
  #rail() {
    const R = (t, ic, fn, c = '') => this.rail.append(h('button' + c, { type: 'button', onclick: fn }, icon(ic), t));
    R('إضافة', 'add', () => openLibrary(this), '.pri'); R('كاميرا', 'cam', () => this.addCam()); R('حدث', 'fire', () => this.select({ type: 'events' })); R('المشهد', 'sun', () => this.select({ type: 'scene' })); R('العناصر', 'person', () => this.select({ type: 'list' }));
  }
  #tools() {
    this.bThrough = btn('', () => { this.stage.through = !this.stage.through; if (this.stage.through && !this.p.cams.length) { this.stage.through = false; toast('أضف لقطة كاميرا أولاً: حرّك المشهد ثم اضغط «كاميرا».'); } this.bThrough.setAttribute('aria-pressed', this.stage.through); this.dirty = true; }, { ic: 'eye', title: 'النظر من كاميرا الفيلم', on: false });
    this.bShow = btn('', () => this.full(!this.wide), { ic: 'full', title: 'ملء الشاشة', on: false });
    this.bGuides = btn('', () => { this.guides = !this.guides; this.bGuides.setAttribute('aria-pressed', this.guides); this.dirty = true; }, { ic: 'frame', title: 'إرشادات التكوين (الثلث الذهبي)', on: false });
    this.vt.append(this.bThrough, btn('', () => this.focusSel(), { ic: 'focus', title: 'التركيز على المحدد' }), this.bGuides, this.bShow);
  }
  /** The picture alone. The controls lie over it and go away while the film plays; a touch, the button or Back brings everything back. */
  full(on) { this.wide = on; this.el.classList.toggle('show', on); this.bShow.setAttribute('aria-pressed', on); this.bShow.title = on ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'; this.bShow.setAttribute('aria-label', this.bShow.title); this.bShow.replaceChildren(icon(on ? 'x' : 'full')); if (on) { this.setHint(); this.mode = null; } this.wake(); this.resize(); this.tl.render(); }
  wake() { clearTimeout(this.wk); this.el.classList.remove('idle'); if (this.wide) this.wk = setTimeout(() => this.wide && this.playing && this.el.classList.add('idle'), 2600); }
  select(s) { document.activeElement?.blur?.(); this.sel = s; this.mode = null; this.setHint(); this.ui(); }
  ui() { this.side.render(); this.tl.render(); if (this.bu) { this.bu.disabled = !this.undoS.length; this.br.disabled = !this.redoS.length; } this.dirty = true; }
  setHint(text, done, label = 'تم') { this.hint.replaceChildren(); if (text) this.hint.append(h('div', {}, text, btn(label, done, { cls: 'sm pri' }))); }

  // --- time -------------------------------------------------------------------------------------------------------------------
  seek(t) { if (this.playing) this.pause(); this.t = clamp(t, 0, this.p.duration); this.dirty = true; this.tl.head(); }
  async play(reel) {
    if (this.loading) { this.reel = false; return; } if (this.playing || this.starting) return; if (!reel) this.reel = false; this.starting = true; if (this.t >= this.p.duration - 0.05) this.t = 0;
    await this.flush(); const A = this.mixer.ctx; A.resume();
    try { this.busy('حساب الفيزياء'); while (!this.film.simTo(this.p.duration, 24)) await new Promise((r) => setTimeout(r)); this.busy('تجهيز الصوت'); const ear = this.#ear(), t0 = this.t; const s = await Promise.race([this.mixer.schedule(A, this.film, t0, this.p.duration, ear).catch((e) => (console.warn(e), null)), new Promise((r) => setTimeout(() => r(null), 9000))]); this.busy(null); this.snd = s; this.base = { w: this.film.clock.wall(t0), at: s ? s.start : A.currentTime + 0.02, wall: performance.now() }; this.playing = true; this.ft = []; this.tl.playing(true); this.wake(); } finally { this.starting = false; this.busy(null); }
  }
  pause() { this.reel = false; this.#halt(); }
  #halt() { this.wake(); if (!this.playing) return; this.playing = false; this.snd?.stop(); this.snd = null; this.tl.playing(false); this.dirty = true; if (this.quality) { this.stage.scale = 1; this.resize(); } }
  #ear() { const c = new THREE.PerspectiveCamera(), right = new V(), m = new Map(); const thr = this.stage.through && this.p.cams.length, cp = this.stage.cam.position.clone(), cr = new V(1, 0, 0).applyQuaternion(this.stage.cam.quaternion); return (t) => { if (!thr) return { p: cp, right: cr }; const k = Math.round(t * 20); let e = m.get(k); if (!e) { this.film.camera(clamp(t, 0, this.p.duration), c); e = { p: c.position.clone(), right: right.set(1, 0, 0).applyQuaternion(c.quaternion).clone() }; m.set(k, e); } return e; }; }
  #frame(now) {
    if (!this.p || this.paused || this.stage.exporting || this.loading) return; const S = this.stage, f = this.film; if (this.applying) { S.ctl.update(); if (now - this.last < 100) return; }
    if (this.pending && !this.applying && now - (this.lc || 0) > 90) { this.lc = now; this.#apply(); }
    if (this.playing) {
      const A = this.mixer.ctx; const el = this.snd && A.state === 'running' ? A.currentTime - this.base.at : (performance.now() - this.base.wall) / 1000; this.t = clamp(f.clock.at(this.base.w + Math.max(0, el)), 0, this.p.duration); this.tl.head(); if (this.t >= this.p.duration - 1e-3) { if (this.reel && this.si < this.movie.scenes.length - 1) { this.#next(); return; } this.pause(); }
      const d = now - this.last; this.ft.push(d); if (this.ft.length > 24) { const m = this.ft.sort((a, b) => a - b)[12]; this.ft = []; if (m > 46) { if (S.scale > 0.5) { S.scale = Math.max(0.5, S.scale * 0.8); this.quality = 1; S.resize(S.w, S.h, devicePixelRatio); } if (!S.slow) { S.slow = 1; S.shadows(1024); } } }
      this.dirty = true;
    } else if (this.pilot.on) { this.pilot.frame(now); this.dirty = true; }
    this.last = now; const moved = S.ctl.enabled && S.ctl.update();
    if (!this.playing && !this.pilot.on && !this.applying) { const ok = f.simTo(this.t, 14); if (!ok) this.dirty = true; else if (!this.cooked) { if (f.simTo(this.p.duration, 5)) this.cooked = true; this.tl.cooked(this.cooked ? this.p.duration : f.sim.i / 60); this.dirty = true; } }
    if (!this.dirty && !moved) return; this.dirty = false; try { S.render(this.t, this.playing); this.#overlay(); } catch (e) { if (this.err !== e.message) { this.err = e.message; console.error(e); toast('خطأ في العرض: ' + e.message, true); } }
  }

  // --- overlay --------------------------------------------------------------------------------------------------------------
  scr(p, out = {}) { v3.copy(p).project(this.stage.cam); out.x = (v3.x + 1) / 2 * this.stage.w; out.y = (1 - v3.y) / 2 * this.stage.h; out.ok = v3.z < 1 && v3.z > -1; return out; }
  #overlay() {
    const S = this.stage, thr = S.through && this.p.cams.length;
    // The free-camera editor hides its overlay while playing; do not clear an already empty canvas every frame.
    if (!thr && this._ovClear && (this.playing || this.el.classList.contains('show'))) return;
    const g = this.ov.getContext('2d'), W = S.w, H = S.h; g.setTransform(this.od, 0, 0, this.od, 0, 0); g.clearRect(0, 0, W, H); this.hot = []; this._ovClear = false;
    if (thr) { const r = S.frame(); g.save(); g.translate(r.x, r.y); g.beginPath(); g.rect(-1, -1, r.w + 2, r.h + 2); g.clip(); drawOverlay(g, r.w, r.h, this.film, this.t, { clear: false, guides: this.guides }); g.restore(); return; }
    if (this.playing || this.el.classList.contains('show')) { this._ovClear = true; return; } const line = (pts, c, w = 2, dash = []) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); let up = true; for (const p of pts) { const q = this.scr(p); if (!q.ok) { up = true; continue; } up ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y); up = false; } g.stroke(); g.setLineDash([]); };
    const dot = (p, c, label, big) => { const q = this.scr(p); if (!q.ok) return null; const r = big ? 8 : 6; g.beginPath(); g.arc(q.x, q.y, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0b1118'; g.stroke(); if (label) { g.font = '600 11px "IBM Plex Sans Arabic"'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeText(label, q.x, q.y - 12); g.fillStyle = '#fff'; g.fillText(label, q.x, q.y - 12); } return q; };
    const s = this.sel, d = s?.type === 'actor' && this.actor(), r = d && this.rt();
    if (r?.track && r.unit) {
      this.film.position(r, Math.min(this.t, r.dead), v1); const R = r.type === 'soldier' ? 0.55 : Math.max(r.unit.half[0], r.unit.half[2]) * 1.05 * (d.scale || 1), ring = []; const fly = this.isFly(d); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, x = v1.x + Math.cos(a) * R, z = v1.z + Math.sin(a) * R; ring.push(new V(x, fly ? v1.y : this.film.ground(x, z) + 0.04, z)); } line(ring, '#63c7d6');
      const y = atAngle(r.track.yaw, this.t), n = new V(v1.x + Math.sin(y) * R * 1.5, 0, v1.z + Math.cos(y) * R * 1.5); n.y = fly ? v1.y : this.film.ground(n.x, n.z) + 0.05; line([ring[0].set(v1.x + Math.sin(y) * R, n.y, v1.z + Math.cos(y) * R), n], '#63c7d6', 3); if (fly) line([v1.clone(), new V(v1.x, this.film.ground(v1.x, v1.z), v1.z)], '#63c7d680', 1, [4, 4]);
      const ks = [...d.keys].sort((a, b) => a.t - b.t), e = d.path?.length ? d.path[d.path.length - 1][0] : ks.length ? ks[ks.length - 1].t : 0; if (e > 0) { const P = []; const st = Math.max(0.1, e / 160); for (let t = ks[0].t; t <= e + 1e-3; t += st) { this.film.position(r, t, v2); P.push(v2.clone().setY(v2.y + 0.06)); } line(P, d.path ? '#ef4444' : '#e8b954', 2.5); }
      if (ks.length > 1 || this.mode === 'path') for (const k of ks) { this.film.position(r, k.t, v2); const q = dot(v2.clone().setY(v2.y + 0.06), k === s.key ? '#fff' : '#e8b954', fmtTime(k.t).slice(0, 7), k === s.key); if (q) this.hot.push({ x: q.x, y: q.y, k, kind: 'key' }); }
      for (const a of d.acts) if (a.target && (a === s.act || Math.abs(a.t - this.t) < (a.dur || 1))) { const T = this.film.targetOf(a.target, this.t, new V()); if (T) { this.film.position(r, this.t, v1); v1.y += 1.2; line([v1.clone(), T], '#ef4444aa', 1.5, [6, 5]); const q = dot(T, '#ef4444', a.target.a ? this.name(a.target.a) : ''); if (q && a.target.p) this.hot.push({ x: q.x, y: q.y, a, kind: 'aim' }); } }
    }
    if (s?.type === 'cam') { const ks = [...this.p.cams].sort((a, b) => a.t - b.t), c = (this.tc ??= new THREE.PerspectiveCamera()); const P = []; const sg = []; for (const k of ks) { if (k.cut && sg.length) { P.push([...sg]); sg.length = 0; } sg.push(k); } if (sg.length) P.push(sg); for (const q of P) if (q.length > 1) { const L = []; for (let i = 0; i <= 40; i++) { const t = q[0].t + (q[q.length - 1].t - q[0].t) * i / 40; this.film.camera(t - (i === 40 ? 1e-3 : 0), c); L.push(c.position.clone()); } line(L, '#e8b95499', 2, [7, 4]); }
      for (const k of ks) { this.film.camera(k.t, c); const o = c.position.clone(), F = Math.max(0.5, o.distanceTo(S.cam.position) * 0.055), a = Math.tan(c.fov * Math.PI / 360) * F, w = a * 16 / 9, on = k.id === s.id, col = on ? '#fff' : '#e8b954', X = [[-w, a], [w, a], [w, -a], [-w, -a]].map(([x, y]) => new V(x, y, -F).applyQuaternion(c.quaternion).add(o)); line([...X, X[0]], col, on ? 2.5 : 1.5); for (const x of X) line([o, x], col, 1); const q = dot(o, col, fmtTime(k.t).slice(0, 7)); if (q) this.hot.push({ x: q.x, y: q.y, k, kind: 'cam' }); } }
    for (const e of this.p.events) if (e.p) { const on = s?.type === 'event' && s.id === e.id; if (!on && s?.type !== 'events' && Math.abs(e.t - this.t) > 1.5) continue; const q = dot(v2.set(e.p[0], this.film.ground(e.p[0], e.p[2]) + (e.h || 0), e.p[2]).clone(), on ? '#fff' : '#ef4444', 'انفجار'); if (q) this.hot.push({ x: q.x, y: q.y, e, kind: 'event' }); }
  }

  // --- touch -----------------------------------------------------------------------------------------------------------------
  #xy(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  hit(x, y, fly, base) { if (!fly) return this.stage.groundAt(x, y); this.stage.ray.setFromCamera(new THREE.Vector2(x / this.stage.w * 2 - 1, 1 - y / this.stage.h * 2), this.stage.cam); const o = this.stage.ray.ray.origin, d = this.stage.ray.ray.direction, k = (base - o.y) / d.y; return k > 0 && k < 6000 ? o.clone().addScaledVector(d, k) : null; }
  #pointer() {
    const c = this.canvas; let dn = null, n = 0;
    c.addEventListener('pointerdown', (e) => {
      n++; const hid = this.el.classList.contains('idle'); this.wake(); if (this.loading) { n = 0; return; } if (this.stage.through && !this.playing && !this.pilot.on && !this.wide && this.p.cams.length) this.leaveFilm(); const [x, y] = this.#xy(e); if (n > 1) { if (dn?.drag) dn.drag = null; dn = null; return; } dn = { x, y, id: e.pointerId, moved: false, hid }; if (this.stage.through || this.playing || this.pilot.on) return;
      const hot = (this.hot || []).map((o) => ({ o, d: Math.hypot(o.x - x, o.y - y) })).filter((o) => o.d < 22).sort((a, b) => a.d - b.d)[0]?.o;
      if (hot && this.mode !== 'target') { dn.hot = hot; const base = hot.kind === 'key' && this.isFly(this.actor()) ? this.film.position(this.rt(), hot.k.t, new V()).y : null; if (hot.kind === 'key') { this.sel.key = hot.k; dn.drag = (p) => { hot.k.x = p.x; hot.k.z = p.z; }; dn.fly = base; } else if (hot.kind === 'event') dn.drag = (p) => { hot.e.p = [p.x, p.y, p.z]; }; else if (hot.kind === 'aim') dn.drag = (p) => { hot.a.target = { p: [p.x, p.y + 0.6, p.z] }; }; }
      else if (this.sel?.type === 'actor' && !this.mode && this.stage.pick(x, y) === this.sel.id && this.actor() && !this.actor().path) {
        const d = this.actor(), r = this.rt(), P = this.film.position(r, this.t, new V()), fly = this.isFly(d) ? P.y : null, h0 = this.hit(x, y, fly !== null, fly); if (h0) { const off = P.clone().sub(h0).setY(0); dn.fly = fly; dn.drag = (p, first) => { if (first) dn.k = this.keyFor(d, this.t, P); dn.k.x = p.x + off.x; dn.k.z = p.z + off.z; }; }
      }
      if (dn.drag) this.stage.ctl.enabled = false;
    }, true);
    c.addEventListener('pointermove', (e) => { if (!dn || e.pointerId !== dn.id) return; const [x, y] = this.#xy(e); if (!dn.moved && Math.hypot(x - dn.x, y - dn.y) < 7) return; const first = !dn.moved; dn.moved = true; if (dn.drag) { const p = this.hit(x, y, dn.fly != null, dn.fly); if (p) this.edit(() => dn.drag(p, first), { key: 'drag' + dn.x + dn.y, ui: false }); } });
    const end = (e) => { n = Math.max(0, n - 1); if (!dn || e.pointerId !== dn.id) return; const d = dn; dn = null; this.stage.ctl.enabled = true; if (d.moved) { if (d.drag) this.ui(); return; } if (e.type === 'pointerup') this.#tap(d); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }
  #tap(d) {
    if (this.playing) return d.hid ? undefined : this.pause(); if (this.stage.through || this.pilot.on) return; const { x, y } = d;
    if (this.mode === 'target') { const id = this.stage.pick(x, y), cb = this.onTarget; if (id && id !== this.noTarget) { this.endMode(); return cb({ a: id }); } const p = this.stage.groundAt(x, y); if (p) { this.endMode(); cb({ p: [p.x, p.y + 0.6, p.z] }); } return; }
    if (d.hot) { if (d.hot.kind === 'cam') this.select({ type: 'cam', id: d.hot.k.id }); else if (d.hot.kind === 'event') this.select({ type: 'event', id: d.hot.e.id }); else if (d.hot.kind === 'key') { this.seek(d.hot.k.t); this.ui(); } return; }
    if (this.mode === 'path') { const dd = this.actor(), fly = this.isFly(dd), p = this.hit(x, y, fly, fly ? this.film.position(this.rt(), 1e9, new V()).y : 0); if (p) this.waypoint(dd, p); return; }
    const id = this.stage.pick(x, y); if (id) { if (this.sel?.id !== id) this.select({ type: 'actor', id }); } else if (this.sel) this.select(null);
  }
  endMode() { this.mode = null; this.setHint(); this.dirty = true; }
  pickTarget(text, cb, not) { this.pause(); this.stage.through = false; this.bThrough.setAttribute('aria-pressed', 'false'); this.mode = 'target'; this.noTarget = not; this.onTarget = cb; this.setHint(text, () => this.endMode(), 'إلغاء'); }
  pathMode() { if (this.mode === 'path') { this.endMode(); this.ui(); return; } this.mode = 'path'; this.setHint('المس الأرض لإضافة نقاط الطريق', () => { this.endMode(); this.ui(); }); this.ui(); }

  // --- editing actions --------------------------------------------------------------------------------------------------------
  keyFor(d, t, at) { const n = d.keys.reduce((b, k) => (Math.abs(k.t - t) < Math.abs(b.t - t) ? k : b), d.keys[0]); if (Math.abs(n.t - t) < 0.12) return n; if (!this.autoKey) return n; const k = { t: +t.toFixed(2), x: at.x, z: at.z }; if (this.isFly(d)) k.y = at.y - this.film.ground(at.x, at.z); d.keys.push(k); d.keys.sort((a, b) => a.t - b.t); return k; }
  speed(d) { const s = this.isSoldier(d), id = this.pace[s ? 'soldier' : 'machine'], v = PACES[s ? 'soldier' : 'machine'].find((x) => x[0] === id)[2]; return s ? v : v * (this.item(d)?.speed || 15); }
  waypoint(d, p, extra = {}) {
    this.edit((P) => { if (d.path) delete d.path; d.keys.sort((a, b) => a.t - b.t); let l = d.keys[d.keys.length - 1]; if (l.t < this.t - 0.1 && !this.isFly(d)) { l = { ...l, t: +this.t.toFixed(2) }; d.keys.push(l); } const y0 = l.y ?? 0, y1 = extra.y ?? l.y, L = Math.hypot(p.x - l.x, p.z - l.z, (y1 ?? 0) - y0); const k = { t: +(l.t + Math.max(L / this.speed(d), 0.3)).toFixed(2), x: p.x, z: p.z, ...extra }; if (y1 !== undefined) k.y = y1; d.keys.push(k); if (k.t > P.duration) { P.duration = Math.ceil(k.t + 1); toast(`صار طول الفيلم ${P.duration} ثانية`); } });
  }
  addActor(asset) {
    const it = this.lib.item(asset); if (!it) return; const c = this.stage.groundAt(this.stage.w / 2, this.stage.h * 0.58) || this.stage.ctl.target.clone(); const ship = it.drive === 'ship', fly = FLY.includes(it.drive); if (c.distanceTo(this.stage.cam.position) > (ship || fly ? 1500 : 160)) c.copy(this.stage.ctl.target); const yaw = Math.atan2(this.stage.cam.position.x - c.x, this.stage.cam.position.z - c.z);
    const taken = (x, z) => this.p.actors.some((a) => a.keys[0] && Math.hypot(a.keys[0].x - x, a.keys[0].z - z) < (it.kind === 'characters' ? 1.2 : ship ? 120 : 7)); let k = 0; while (taken(c.x, c.z) && k++ < 40) c.x += it.kind === 'characters' ? 1.5 : ship ? 90 : 8;
    const d = { id: uid('a'), asset, keys: [{ t: 0, x: c.x, z: c.z, yaw }], acts: [] }; if (it.kind === 'characters') Object.assign(d, { weapon: it.weapon ?? 'm4a1', ready: 'ready', stance: 'stand' });
    if (it.drive === 'jet' || it.drive === 'prop') { const y = it.drive === 'jet' ? 180 : 110, r = new V(1, 0, 0).applyQuaternion(this.stage.cam.quaternion).setY(0).normalize(), T = this.p.duration, L = (it.speed || 80) * 0.75 * T; d.keys = [{ t: 0, x: c.x - r.x * L / 2, z: c.z - r.z * L / 2, y }, { t: T, x: c.x + r.x * L / 2, z: c.z + r.z * L / 2, y }]; } else if (it.drive === 'heli') d.keys[0].y = 18;
    if (ship && !this.stage.terrain.isSea && this.stage.terrain.seaLevel < -1e5) toast('السفن تحتاج موقعاً بحرياً. اختر موقعاً في البحر من «الموقع».');
    if (it.kind === 'weapons' || it.kind === 'missiles') d.weapon = undefined; this.edit((p) => p.actors.push(d), { level: 'asset' }); this.select({ type: 'actor', id: d.id });
  }
  duplicate(d) { const c = JSON.parse(JSON.stringify(d)); c.id = uid('a'); const o = this.isSoldier(d) ? 1.6 : 9; for (const k of c.keys) k.x += o; delete c.path; c.acts.forEach((a) => (a.id = uid('t'))); this.edit((p) => p.actors.push(c), { level: 'asset' }); this.select({ type: 'actor', id: c.id }); }
  async removeActor(d) { if (d.acts.length > 2 && !(await ask('حذف العنصر', `حذف ${this.name(d.id)} مع أفعاله ومساره؟`, 'حذف', true))) return; this.sel = null; this.edit((p) => { p.actors = p.actors.filter((a) => a !== d); for (const a of p.actors) a.acts = a.acts.filter((x) => x.target?.a !== d.id); for (const c of p.cams) { if (c.follow === d.id) { const w = this.camWorld(c); delete c.follow; delete c.agl; c.pos = w.pos; c.tgt = w.tgt; } if (c.look === d.id) delete c.look; } }, { level: 'asset' }); }
  addAct(d, a) { a = { id: uid('t'), t: +this.t.toFixed(2), ...a }; this.edit((p) => { d.acts.push(a); d.acts.sort((x, y) => x.t - y.t); if (a.t + (a.dur || 1) > p.duration) p.duration = Math.ceil(a.t + (a.dur || 1) + 1); }); this.sel = { type: 'actor', id: d.id, act: a, tab: 'acts' }; this.ui(); return a; }
  addEvent(e) { e = { id: uid('e'), t: +this.t.toFixed(2), ...e }; this.edit((p) => p.events.push(e)); this.select({ type: 'event', id: e.id }); return e; }

  // --- cameras -----------------------------------------------------------------------------------------------------------------
  /** camera key given relative to a followed subject <-> world space */
  camWorld(k) { const c = new THREE.PerspectiveCamera(), sv = this.p.cams; this.p.cams = [{ ...k, look: undefined, hand: 0, cut: true }]; this.film.camera(k.t, c); this.p.cams = sv; return { pos: c.position.toArray(), tgt: this.film.focus.toArray() }; }
  setFollow(k, id, heading) { const w = this.camWorld(k); k.follow = id || undefined; k.heading = heading || undefined; delete k.agl; if (!id) { k.pos = w.pos; k.tgt = w.tgt; return; } this.toFollow(k, new V(...w.pos), new V(...w.tgt)); }
  toFollow(k, pos, tgt) { if (!k.follow) { k.pos = pos.toArray(); k.tgt = tgt.toArray(); delete k.agl; return; } const r = this.rt(k.follow), b = this.film.position(r, k.t, new V()), y = k.heading ? -atAngle(r.track.yaw, k.t) : 0, X = new V(0, 1, 0); k.pos = pos.clone().sub(b).applyAxisAngle(X, y).toArray(); k.tgt = tgt.clone().sub(b).applyAxisAngle(X, y).toArray(); }
  addCam(over = {}) { const S = this.stage; if (S.through) { toast('أوقف عدسة الفيلم أولاً لاختيار زاوية جديدة.'); return; } const near = this.p.cams.find((c) => Math.abs(c.t - this.t) < 0.05); const k = near && !over.fresh ? near : { id: uid('c'), t: +this.t.toFixed(2), fov: S.cam.fov, hand: 0.25 }; this.edit((p) => { if (!near || over.fresh) { const prev = p.cams.filter((c) => c.t < k.t).sort((a, b) => b.t - a.t)[0]; k.cut = !prev; p.cams.push(k); } k.fov = S.cam.fov; this.toFollow(k, S.cam.position, S.ctl.target); p.cams.sort((a, b) => a.t - b.t); }); this.select({ type: 'cam', id: k.id }); toast(near ? 'حُدّثت اللقطة' : 'أُضيفت لقطة عند ' + fmtTime(k.t).slice(0, 7)); }
  setThrough(on) { this.stage.through = on; this.bThrough.setAttribute('aria-pressed', on); this.dirty = true; }
  /** Touching the film view hands the same viewpoint to the free camera, so the director can walk away from the shot. */
  leaveFilm() {
    const S = this.stage, f = S.filmCam, dir = f.getWorldDirection(new V()), o = f.position, d = clamp(this.film.focus ? o.distanceTo(this.film.focus) : 10, 3, 300);
    S.cam.position.copy(o); S.ctl.target.copy(o).addScaledVector(dir, d); S.cam.fov = f.fov; S.cam.updateProjectionMatrix(); S.cam.lookAt(S.ctl.target); S.cam.updateMatrixWorld(); this.setThrough(false); if (!this.toldFree) { this.toldFree = true; toast('مشاهدة حرة. زر العين يعيدك إلى كاميرا الفيلم.'); }
  }
  goCam(k) { const w = this.camWorld(k); this.stage.cam.position.fromArray(w.pos); this.stage.ctl.target.fromArray(w.tgt); this.stage.cam.fov = k.fov || 40; this.stage.cam.updateProjectionMatrix(); this.dirty = true; }
  /** ready-made shots around a subject */
  shot(kind, id) {
    const r = this.rt(id); if (!r?.unit) return; const t = +this.t.toFixed(2), end = Math.min(this.p.duration, t + 6), L = shotKeys(kind, id, r, t, end, (o) => ({ id: uid('c'), ...o }));
    this.edit((p) => { p.cams = p.cams.filter((c) => c.t < t - 0.02 || c.t > L[L.length - 1].t + 0.02); const nx = p.cams.filter((c) => c.t > t).sort((a, b) => a.t - b.t)[0]; if (nx) nx.cut = true; p.cams.push(...L); p.cams.sort((a, b) => a.t - b.t); }); this.select({ type: 'cam', id: L[0].id }); this.stage.through = true; this.bThrough.setAttribute('aria-pressed', 'true'); this.dirty = true;
  }

  focusSel() { const r = this.sel?.type === 'actor' && this.rt(); if (r?.track) { this.film.position(r, this.t, v1); const R = r.type === 'soldier' ? 1.2 : r.unit.radius; v1.y += r.type === 'soldier' ? 1 : r.unit.center[1]; this.stage.fly(v1.clone(), R * 3.6 + 1); } else this.frameAll(true); }
  frameAll(fly) { const b = new THREE.Box3(); for (const r of this.film.rt.values()) if (r.track && r.it.drive !== 'jet' && r.it.drive !== 'prop') { this.film.position(r, this.t, v1); b.expandByPoint(v1); } if (b.isEmpty()) b.expandByPoint(v1.set(0, this.film.ground(0, 0) + 1, 0)); const c = b.getCenter(new V()), d = clamp(b.getSize(v2).length() * 1.1 + 9, 9, 700); c.y += 1; if (fly) this.stage.fly(c, d); else { this.stage.ctl.target.copy(c); this.stage.cam.position.copy(c).add(new V(0.55, 0.32, 0.78).multiplyScalar(d)); } this.dirty = true; }
  #key(e) { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('.veil,.full')) return; const k = e.key; if (k === ' ') { e.preventDefault(); this.playing ? this.pause() : this.play(); } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); this.history(e.shiftKey ? 1 : -1); } else if (k === 'Delete' && this.sel?.type === 'actor') { if (this.sel.act) this.side.dropAct(this.actor(), this.sel.act); else this.removeActor(this.actor()); } else if (k === 'ArrowLeft') this.seek(this.t - (e.shiftKey ? 1 : 1 / 30)); else if (k === 'ArrowRight') this.seek(this.t + (e.shiftKey ? 1 : 1 / 30)); else if (k === 'Escape') { this.endMode(); this.select(null); } }
}

// --- earlier copies of a film -----------------------------------------------------------------------------------------------------
/** Kept beside the films as { of }: versions of the app that do not know them simply leave them alone. */
export const copies = async (id) => (await db.all('projects')).filter((r) => r.of === id).sort((a, b) => b.at - a.at);
export async function keep(id, movie) { const L = await copies(id), s = JSON.stringify(movie.scenes); if (L[0] && JSON.stringify(L[0].film.scenes) === s) return; await db.put('projects', { id: `copy_${id}_${Date.now()}`, of: id, at: Date.now(), film: movie }); for (const r of L.slice(11)) await db.del('projects', r.id); }
export { newProject, starter, ORDNANCE };
