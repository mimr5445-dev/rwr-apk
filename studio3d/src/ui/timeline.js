import { h, btn, toast } from './dom.js';
import { fmtTime, clamp } from '../lib/util.js';
import { actLabel } from './inspector.js';
const LAB = 112;

/** Transport and tracks: one lane for the camera, one for events, one per actor. */
export class Timeline {
  constructor(S) {
    this.S = S; this.pps = 34; this.clock = h('div.clock'); this.bp = btn('', () => (S.playing ? S.pause() : S.play()), { ic: 'play', cls: 'pri', title: 'تشغيل' });
    this.bKey = btn('', () => { S.autoKey = !S.autoKey; this.bKey.setAttribute('aria-pressed', S.autoKey); toast(S.autoKey ? 'السحب يسجّل نقطة حركة عند المؤشر' : 'السحب يعدّل الموضع فقط'); }, { ic: 'key', title: 'تسجيل نقاط الحركة تلقائياً عند السحب', on: false, cls: 'ghost' });
    this.trans = h('div.trans', {}, btn('', () => S.seek(0), { ic: 'start', title: 'إلى البداية', cls: 'ghost' }), this.bp, this.clock, this.bKey, S.note, h('span.sp'), btn('', () => this.zoom(1 / 1.35), { ic: 'down', cls: 'ghost', title: 'تصغير الخط الزمني' }), btn('', () => this.zoom(1.35), { ic: 'up', cls: 'ghost', title: 'تكبير الخط الزمني' }), (this.bMin = btn('', () => { const e = this.el.classList; if (e.contains('min')) { e.remove('min'); e.remove('tall'); } else if (this.tall) { this.tall = false; e.add('min'); this.lanes.style.setProperty('--th', ''); } else { this.tall = true; this.lanes.style.setProperty('--th', '42vh'); } S.resize(); }, { ic: 'menu', cls: 'ghost', title: 'ارتفاع المسارات' })));
    this.lanes = h('div.lanes'); this.el = h('section.time', { 'aria-label': 'الخط الزمني' }, this.trans, this.lanes); this.#drag();
  }
  zoom(k) { const c = this.lanes.scrollLeft + this.lanes.clientWidth / 2 - LAB, t = c / this.pps; this.pps = clamp(this.pps * k, 4, 260); this.render(); this.lanes.scrollLeft = t * this.pps - this.lanes.clientWidth / 2 + LAB; }
  x(t) { return LAB + t * this.pps; }
  playing(on) { this.bp.replaceWith((this.bp = btn('', () => (this.S.playing ? this.S.pause() : this.S.play()), { ic: on ? 'pause' : 'play', cls: 'pri', title: on ? 'إيقاف' : 'تشغيل' }))); this.head(); }
  head() { const S = this.S; if (!S.p) return; if (!this.cb) this.clock.replaceChildren((this.cb = h('b')), (this.cd = h('span'))); this.cb.textContent = fmtTime(S.t); this.cd.textContent = ' / ' + fmtTime(S.p.duration).slice(0, 5); if (this.hd) { const x = this.x(S.t); this.hd.style.left = x + 'px'; if (S.playing) { const L = this.lanes, a = x - L.scrollLeft; if (a > L.clientWidth - 40 || a < LAB) L.scrollLeft = x - LAB - 30; } } }
  cooked(t) { if (this.ck) this.ck.style.width = Math.min(t, this.S.p.duration) * this.pps + 'px'; }
  render() {
    const S = this.S, P = S.p; if (!P) return; const W = LAB + P.duration * this.pps + 60, sel = S.sel; const inn = h('div.in', { style: { width: W + 'px' } }); const st = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * this.pps > 46) || 120;
    const ruler = h('div.ruler', {}, (this.ck = h('i'))); for (let t = 0; t <= P.duration + 1e-6; t += st) ruler.append(h('span', { style: { left: this.x(t) + 'px' } }, st < 1 ? t.toFixed(st < 0.25 ? 1 : 2) : fmtTime(t).slice(0, 5))); inn.append(ruler);
    const lane = (label, on, tap, kids) => inn.append(h('div.lane' + (on ? '.on' : ''), {}, h('button.lab', { type: 'button', onclick: tap }, label), kids));
    const kf = (t, d, cls = '') => { const el = h('button.kf' + cls, { type: 'button', style: { left: this.x(t) + 'px' }, 'aria-label': 'مفتاح ' + fmtTime(t) }); el._d = d; return el; };
    const bl = (e, d, cls, text) => { const el = h('button.blk.' + e.type + cls, { type: 'button', style: { left: this.x(e.t) + 'px', width: Math.max((e.dur || 0.35) * this.pps, 14) + 'px' } }, text, e.dur !== undefined && h('em')); el._d = d; return el; };
    lane('الكاميرا', sel?.type === 'cam', () => S.select({ type: 'cam', id: P.cams[0]?.id }), P.cams.map((k) => kf(k.t, { k, cam: 1 }, (k.cut ? '.cut' : '') + (sel?.id === k.id ? '.on' : ''))));
    if (P.speed?.length) { const K = [...P.speed].sort((a, b) => a.t - b.t); lane('السرعة', false, () => S.select({ type: 'scene' }), K.map((k) => { const nx = K.find((x) => x.t > k.t && !x.freeze), w = (k.freeze ? 0.3 : (nx ? nx.t : P.duration) - k.t) * this.pps, el = h('button.blk.spd' + (k.freeze ? '.halt' : k.rate < 1 ? '.slow' : ''), { type: 'button', style: { left: this.x(k.t) + 'px', width: Math.max(w - 1, 14) + 'px' } }, k.freeze ? 'تجميد ' + k.freeze + ' ث' : k.rate + '×'); el._d = { e: k, sp: 1 }; return el; })); }
    lane('الأحداث', sel?.type === 'events' || sel?.type === 'event', () => S.select({ type: 'events' }), P.events.map((e) => bl(e, { e, ev: 1 }, sel?.id === e.id ? '.on' : '', actLabel(e, S))));
    for (const d of P.actors) { const ks = [...d.keys].sort((a, b) => a.t - b.t), on = sel?.id === d.id, kids = []; const p1 = d.path?.length ? d.path[d.path.length - 1][0] : 0; if (p1) kids.push(h('div.span', { style: { left: this.x(d.path[0][0]) + 'px', width: (p1 - d.path[0][0]) * this.pps + 'px', background: '#ef4444' } })); else if (ks.length > 1) kids.push(h('div.span', { style: { left: this.x(ks[0].t) + 'px', width: (ks[ks.length - 1].t - ks[0].t) * this.pps + 'px' } })); if (!p1 && ks.length > 1) kids.push(...ks.map((k) => kf(k.t, { k, d }, on && sel.key === k ? '.on' : ''))); kids.push(...d.acts.map((a) => bl(a, { e: a, d }, sel?.act === a ? '.on' : '', actLabel(a, S)))); lane(S.name(d.id), on, () => S.select({ type: 'actor', id: d.id }), kids); }
    this.hd = h('div.head'); inn.append(this.hd); const sx = this.lanes.scrollLeft, sy = this.lanes.scrollTop; this.lanes.replaceChildren(inn); this.lanes.scrollLeft = sx; this.lanes.scrollTop = sy; this.head(); if (S.cooked) this.cooked(P.duration);
  }
  #drag() {
    const S = this.S; let g = null; const T = (e) => (e.clientX - this.lanes.getBoundingClientRect().left + this.lanes.scrollLeft - LAB) / this.pps; const snap = (t) => { const c = [S.t, 0, S.p.duration]; for (const x of c) if (Math.abs(x - t) * this.pps < 7) return x; return Math.round(t * 20) / 20; };
    this.lanes.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.kf,.blk'); if (e.target.closest('.ruler')) { g = { scrub: 1 }; S.seek(T(e)); this.lanes.setPointerCapture(e.pointerId); return; } if (!el) { if (e.target.classList.contains('lane') && T(e) >= 0) S.seek(T(e)); return; } e.preventDefault(); const d = el._d, o = d.e || d.k; g = { d, o, x: e.clientX, t: o.t, dur: o.dur, trim: e.target.tagName === 'EM', el, moved: false }; this.lanes.setPointerCapture(e.pointerId);
    });
    this.lanes.addEventListener('pointermove', (e) => {
      if (!g) return; if (g.scrub) return S.seek(T(e)); const dx = e.clientX - g.x; if (!g.moved && Math.abs(dx) < 5) return; g.moved = true; const dt = dx / this.pps;
      S.edit(() => { if (g.trim) g.o.dur = Math.max(0.1, snap(g.t + g.dur + dt) - g.t); else g.o.t = Math.max(0, snap(g.t + dt)); }, { key: 'tl' + g.x, ui: false }); g.el.style.left = this.x(g.o.t) + 'px'; if (g.o.dur !== undefined && g.el.classList.contains('blk')) g.el.style.width = Math.max(g.o.dur * this.pps, 14) + 'px';
    });
    const up = () => { const q = g; g = null; if (!q || q.scrub) return; const { d, o } = q; if (q.moved) { if (d.cam) S.p.cams.sort((a, b) => a.t - b.t); if (d.sp) S.p.speed.sort((a, b) => a.t - b.t); d.d?.keys.sort((a, b) => a.t - b.t); d.d?.acts.sort((a, b) => a.t - b.t); S.ui(); return; } if (d.cam) { S.seek(o.t); S.select({ type: 'cam', id: o.id }); } else if (d.sp) { S.seek(o.t); S.select({ type: 'scene' }); } else if (d.ev) S.select({ type: 'event', id: o.id }); else if (d.k) { S.seek(o.t); S.select({ type: 'actor', id: d.d.id, key: o }); } else S.select({ type: 'actor', id: d.d.id, act: o, tab: 'acts' }); };
    this.lanes.addEventListener('pointerup', up); this.lanes.addEventListener('pointercancel', up);
    this.lanes.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });
  }
}
