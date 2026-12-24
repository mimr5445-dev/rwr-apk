import { clamp, smooth } from '../lib/util.js';
const H = 1 / 120;

/**
 * Slow and fast motion. A scene is written in its own seconds; the clock says how many real seconds of film they take.
 * speed: [{ t, rate, ease }] from t on the scene runs at rate (0.25 = four times slower), reached over ease scene seconds;
 *        [{ t, freeze }]     the picture stands still for so many real seconds.
 */
export class Clock {
  constructor(speed, duration) {
    const keys = (speed || []).filter((k) => k.t < duration).sort((a, b) => a.t - b.t); this.duration = duration; this.flat = !keys.length; if (this.flat) return;
    this.keys = []; let was = 1; for (const k of keys) if (k.freeze) continue; else { const p = this.keys[this.keys.length - 1]; if (p) was = this.#ramp(p, k.t); this.keys.push({ t: k.t, rate: clamp(k.rate ?? 1, 0.02, 16), ease: Math.max(k.ease ?? 0, 0), was }); }
    const n = Math.ceil(duration / H - 1e-6) + 1, W = (this.W = new Float64Array(n)); let f = 0; const F = keys.filter((k) => k.freeze);
    for (let i = 1; i < n; i++) { const a = (i - 1) * H, b = i * H; let d = H / this.rate(a + H / 2); while (f < F.length && F[f].t < b) d += clamp(F[f++].freeze, 0, 60); W[i] = W[i - 1] + d; }
  }
  #ramp(k, t) { return k.ease > 0 ? k.was + (k.rate - k.was) * smooth(0, k.ease, t - k.t) : k.rate; }
  /** scene seconds per real second at scene time t */
  rate(t) { if (this.flat) return 1; let k = null; for (const x of this.keys) if (x.t <= t) k = x; return k ? this.#ramp(k, t) : 1; }
  /** real time at which the scene reaches t */
  wall(t) { if (this.flat) return t; const f = clamp(t / H, 0, this.W.length - 1), i = Math.min(Math.floor(f), this.W.length - 2), v = this.W[i] + (this.W[i + 1] - this.W[i]) * (f - i); return t < 0 ? t : v; }
  /** scene time shown at real time w */
  at(w) { if (this.flat) return w; const W = this.W; if (w <= 0) return w; let a = 0, b = W.length - 1; if (w >= W[b]) return this.duration; while (b - a > 1) { const m = (a + b) >> 1; if (W[m] <= w) a = m; else b = m; } return (a + (w - W[a]) / (W[b] - W[a])) * H; }
  get length() { return this.wall(this.duration); }
  /** how much a sound drops or rises: less than the picture, as film editors do */
  pitch(t) { return this.flat ? 1 : clamp(this.rate(t), 0.3, 2.2) ** 0.55; }
}
