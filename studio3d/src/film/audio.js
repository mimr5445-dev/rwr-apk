import { clamp, hash, rng } from '../lib/util.js';
import { at } from './track.js';
import * as THREE from 'three';

const ENGINES = { t72: ['engine_tank', 'tracks'], leopard2: ['engine_tank', 'tracks'], t14: ['engine_tank', 'tracks'], t90: ['engine_tank', 'tracks'], abrams: ['engine_turbine', 'tracks'], t34_85: ['engine_tank', 'tracks'], tiger1: ['engine_diesel_2', 'tracks_chain'], bmp3: ['engine_halftrack', 'tracks'], bradley: ['engine_diesel', 'tracks'], m113: ['engine_diesel', 'tracks_chain'], pzh2000: ['engine_heavy', 'tracks'], tor_m2: ['engine_heavy', 'tracks_chain'], stryker: ['engine_heavy'], mrap: ['engine_truck'], btr80: ['engine_diesel_2'], humvee: ['engine_diesel'], grad: ['engine_diesel_2'], cargo_truck: ['engine_truck'], light_utility: ['engine_light'], technical: ['engine_light'], zu23_technical: ['engine_light'], aa23: [], buk: ['engine_heavy'], s400: ['engine_heavy'], sam_launcher: ['engine_truck'], himars: ['engine_diesel'], ballistic: ['engine_diesel_2'], fateh110: ['engine_diesel'] };
const v = new THREE.Vector3(), r = new THREE.Vector3();

export class Mixer {
  constructor(lib) { this.lib = lib; this.buf = new Map(); this.volume = 1; }
  get ctx() { return (this._ctx ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' })); }
  load(id) {
    if (!this.buf.has(id)) { const s = this.lib.sounds.get(id); this.buf.set(id, !s ? Promise.resolve(null) : fetch(s.url).then((q) => q.arrayBuffer()).then((b) => new OfflineAudioContext(2, 1, 48000).decodeAudioData(b)).then((b) => { b.env = envelope(b); return b; }).catch(() => null)); }
    return this.buf.get(id);
  }
  engines(rt) { const own = rt.def.sounds?.move; if (own) return [own]; const d = rt.it.drive; return ENGINES[rt.it.id] || { tracked: ['engine_heavy', 'tracks'], wheeled: ['engine_truck'], jet: ['engine_jet'], heli: ['engine_rotor', 'engine_turbine'], prop: ['engine_prop'], ship: ['engine_heavy'] }[d] || []; }
  /** every sound the film uses */
  used(film) { const s = new Set(film.audio.map((a) => a.id)); if (film.audio.some((a) => a.boom)) s.add('boom_far'); for (const q of film.rt.values()) if (q.unit && q.it.drive) this.engines(q).forEach((e) => s.add(e)); if ([...film.rt.values()].some((q) => q.type === 'soldier')) for (let i = 1; i < 5; i++) s.add('step_' + i); if (film.project.ambience) s.add(film.project.ambience); if (this.music(film)) s.add(this.music(film).id); return s; }
  /** the music of a scene, or that of the whole film, which goes on from scene to scene */
  music(film) { const p = film.project; return p.music ? { id: p.music, gain: p.musicGain, from: 0 } : film.score || null; }
  /**
   * Decode the scene's sounds after compilation, in small batches. The promises are cached by load(),
   * so playing immediately still shares the same work instead of fetching and decoding it a second time.
   */
  preload(film) {
    return Promise.resolve().then(async () => {
      const ids = [...this.used(film)].filter((id) => !this.buf.has(id)), idle = () => new Promise((r) => typeof requestIdleCallback === 'function' ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 32));
      for (let i = 0; i < ids.length; i += 2) { await Promise.all(ids.slice(i, i + 2).map((id) => this.load(id))); await idle(); }
    });
  }

  /** Lay the soundtrack for [t0,t1] on any audio context, live or offline. ear(t) -> {p, right} */
  async schedule(ctx, film, t0, t1, ear, start) {
    const ids = this.used(film), B = new Map(); await Promise.all([...ids].map(async (i) => B.set(i, await this.load(i)))); if (start === undefined) start = ctx.currentTime + 0.06;
    const out = ctx.createGain(); out.gain.value = this.volume; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.22; const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(comp).connect(out).connect(ctx.destination);
    const rev = ctx.createConvolver(); rev.buffer = tail(ctx); const wet = ctx.createGain(); wet.gain.value = 0.5; rev.connect(wet).connect(comp); const nodes = [];
    const C = film.clock, w0 = C.wall(t0), T = (t) => start + C.wall(t) - w0; // slow and fast motion stretch the sound as well
    const shot = (b, t, { g, pan, lp, rate = 1, wetG = 0, cut, loop }) => {
      rate *= C.pitch(t); const len = cut ? C.wall(t + cut) - C.wall(t) : b.duration / rate, off = t < t0 ? w0 - C.wall(t) : 0; loop = loop && len * rate > b.duration + 0.05; if (off >= len || t >= t1 || g < 0.004) return; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; s.loop = !!loop; const a = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; a.gain.value = g; p.pan.value = pan; s.connect(f).connect(a).connect(p).connect(bus); if (wetG) { const w = ctx.createGain(); w.gain.value = wetG; a.connect(w).connect(rev); } const at_ = T(Math.max(t, t0)); s.start(at_, off * rate % b.duration); if (cut) { a.gain.setValueAtTime(g, at_ + len - off - 0.05 > at_ ? at_ + len - off - 0.05 : at_); a.gain.linearRampToValueAtTime(0, at_ + len - off); s.stop(at_ + len - off + 0.02); } nodes.push(s); return s;
    };
    const hear = (p, t, loud = 1) => { const e = ear(t), d = Math.max(e.p.distanceTo(p), 0.5), ref = 7 * loud; v.copy(p).sub(e.p).divideScalar(d); return { d, g: ref / (ref + Math.max(0, d - ref * 0.4)), pan: clamp(v.dot(e.right) * 0.85, -0.9, 0.9), lp: clamp(20000 * Math.exp(-d / (420 * loud ** 0.5)), 380, 20000), delay: d / 343 }; };
    let count = 0;
    for (const a of film.audio) {
      const b = B.get(a.id); if (!b) continue; if (a.t > t1) break; if (a.flat) { shot(b, a.t, { g: a.g, pan: 0, lp: 20000, cut: a.cut, loop: a.loop, rate: a.rate || 1 }); continue; }
      if (a.follow) { this.#moving(ctx, C, b, a.t, a.t + a.dur, t0, t1, T, bus, nodes, (t) => { const h = hear(a.follow(t, new THREE.Vector3()), t, a.loud); return { g: h.g * a.g * Math.min(1, (t - a.t) * 6), pan: h.pan, lp: h.lp, rate: 1 }; }); continue; }
      const p = a.p || (a.r ? film.position(a.r, Math.min(a.t, a.r.dead), new THREE.Vector3()).clone() : null); if (!p) continue; const h = hear(p, a.t, a.loud || 1); if (a.near && h.d > a.near * 2.5) continue; const t = a.t + (a.cut ? 0 : h.delay); if (h.g * a.g < 0.006 || t > t1) continue; if (++count > 900) break;
      const far = a.boom && h.d > 260 ? B.get('boom_far') : null; shot(far || b, t, { g: a.g * h.g, pan: h.pan, lp: h.lp, rate: a.rate || 1, cut: a.cut, loop: a.loop, wetG: a.boom || (a.loud || 1) > 2 ? 0.5 : 0.14 });
    }
    for (const q of film.rt.values()) {
      if (!q.unit || !q.track) continue; const K = q.track;
      if (q.it.drive && q.def.engine !== false) this.engines(q).forEach((id, n) => {
        const b = B.get(id); if (!b) return; const trk = /^tracks/.test(id), jet = id === 'engine_jet', rot = id === 'engine_rotor', loud = jet ? 9 : rot ? 5 : q.it.drive === 'ship' ? 6 : 2.2, top = q.it.speed || 20, p = new THREE.Vector3();
        this.#moving(ctx, C, b, q.def.enter || 0, Math.min(q.dead, q.def.exit || 1e9, t1), t0, t1, T, bus, nodes, (t) => { film.position(q, t, p); const h = hear(p, t, loud), s = clamp(at(K.speed, t) / top, 0, 1.3), t2 = t + 0.05; const d2 = film.position(q, t2, new THREE.Vector3()).distanceTo(ear(t2).p), dop = clamp(1 / (1 + (d2 - h.d) / 0.05 / 343), 0.7, 1.5); return { g: h.g * (trk ? s * 1.1 : jet || rot ? 0.85 : 0.36 + 0.5 * s) * (n && !trk ? 0.35 : 0.8), pan: h.pan, lp: h.lp, rate: (trk ? 0.7 + 0.6 * s : jet || rot ? 0.95 + 0.08 * s : 0.8 + 0.62 * s) * dop }; });
      });
      if (q.type === 'soldier') { const ph = q.unit.phase; let last = Math.floor(ph[0] * 2), R = rng(hash(q.def.id)); for (let i = 1; i < K.N && i / 30 < Math.min(t1, q.dead); i++) { const s = Math.floor(ph[i] * 2); if (s === last) continue; last = s; const t = i / 30; if (t < t0 - 0.3 || K.speed[i] < 0.3) continue; v.set(K.x[i], K.y[i], K.z[i]); const h = hear(v.clone(), t, 0.35); if (h.d > 45) continue; const set = film.project.place?.ground, g = /grass|mud/.test(set || '') ? 'step_grass' : /rock|gravel/.test(set || '') ? 'step_gravel' : /cracked/.test(set || '') ? 'step_stone' : null; const b = (g && B.get(g)) || B.get('step_' + (1 + Math.floor(R() * 4))); if (b && ++count < 1400) shot(b, t, { g: h.g * clamp(0.4 + K.speed[i] * 0.16, 0, 1.1), pan: h.pan, lp: h.lp, rate: 0.92 + R() * 0.16 }); } }
    }
    const am = B.get(film.project.ambience); if (am) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = am; s.loop = true; g.gain.value = film.project.ambienceGain ?? 0.35; s.connect(g).connect(bus); s.start(start, w0 % am.duration); s.stop(T(t1)); nodes.push(s); }
    const mm = this.music(film), mu = mm && B.get(mm.id), mo = (mm?.from || 0) + w0; if (mu && (mo < mu.duration || mm.loop)) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = mu; s.loop = !!mm.loop; g.gain.value = mm.gain ?? 0.5; s.connect(g).connect(out); s.start(start, mo % mu.duration); s.stop(T(t1)); nodes.push(s); }
    return { start, stop() { for (const n of nodes) try { n.stop(); } catch { /* already over */ } out.gain.value = 0; setTimeout(() => out.disconnect(), 60); } };
  }
  #moving(ctx, C, b, a0, a1, t0, t1, T, bus, nodes, f) {
    const s0 = Math.max(a0, t0), s1 = Math.min(a1, t1); if (s1 - s0 < 0.12) return; const W = C.wall(s0), D = C.wall(s1) - W; if (D < 0.03) return; const n = Math.max(2, Math.ceil(D * 10)), G = new Float32Array(n), P = new Float32Array(n), L = new Float32Array(n), R = new Float32Array(n); let mx = 0;
    for (let i = 0; i < n; i++) { const t = clamp(C.at(W + D * i / (n - 1)), s0, s1), o = f(t); G[i] = o.g; P[i] = o.pan; L[i] = o.lp; R[i] = o.rate * C.pitch(t); mx = Math.max(mx, o.g); } if (mx < 0.006) return; if (a1 <= t1) G[n - 1] = 0;
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), l = ctx.createBiquadFilter(); l.type = 'lowpass'; s.buffer = b; s.loop = true; s.connect(l).connect(g).connect(p).connect(bus); const d = D - 0.01, w = T(s0); g.gain.setValueCurveAtTime(G, w, d); p.pan.setValueCurveAtTime(P, w, d); l.frequency.setValueCurveAtTime(L, w, d); s.playbackRate.setValueCurveAtTime(R, w, d); s.start(w, (s0 * 0.7) % b.duration); s.stop(T(s1)); nodes.push(s);
  }
  async preview(id) { this.pv?.stop(); const b = await this.load(id); if (!b) return; await this.ctx.resume(); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(); s.stop(this.ctx.currentTime + Math.min(b.duration, 6)); this.pv = s; }
  level(id, x) { const q = this.lv ??= {}; if (q[id] === undefined) { q[id] = null; this.load(id).then((b) => (q[id] = b?.env)); } const e = q[id]; return e ? e[clamp(Math.floor(x * 40), 0, e.length - 1)] : 0; }
}
function envelope(b) { const d = b.getChannelData(0), n = Math.floor(b.sampleRate / 40), o = new Float32Array(Math.ceil(d.length / n)); let m = 1e-3; for (let i = 0; i < o.length; i++) { let s = 0; for (let j = 0; j < n; j += 4) s += (d[i * n + j] || 0) ** 2; o[i] = Math.sqrt(s / (n / 4)); m = Math.max(m, o[i]); } return o.map((x) => Math.min(1, x / m * 1.3)); }
function tail(ctx) { const n = Math.floor(ctx.sampleRate * 2.6), b = ctx.createBuffer(2, n, ctx.sampleRate), R = rng(77); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate, k = 0.06 + 0.3 * Math.exp(-t * 3); l += ((R() * 2 - 1) - l) * k; d[i] = l * Math.exp(-t * 2.3) * (t < 0.04 ? 0 : 1) * (1 + 0.8 * Math.sin(t * 11) ** 4) * 0.5; } } return b; }
