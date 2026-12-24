// Small updates: the bytes a new APK does not share with an installed one.
//   node apk-patch.mjs make  <old.apk> <new.apk> <out.patch>
//   node apk-patch.mjs apply <old.apk> <in.patch> <out.apk>
// Unchanged files keep the same bytes inside both APKs, so they become "copy" steps and only the rest is stored.
// The result is byte for byte the published APK, which is what keeps its signature valid.
//
// "SSP1", int64 old size, int64 new size, sha256 of old, sha256 of new, then gzip of the steps:
//   1 int64 offset int32 length   copy from the old APK
//   2 int32 length bytes          new bytes
//   0                             end                                   (all numbers big endian; read by Updater.kt)
import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const B = 64, MULT = 0x01000193, sha = (b) => crypto.createHash('sha256').update(b).digest();
const POW = (() => { let p = 1; for (let i = 1; i < B; i++) p = Math.imul(p, MULT); return p; })();
const hashAt = (b, i) => { let h = 0; for (let k = 0; k < B; k++) h = (Math.imul(h, MULT) + b[i + k]) | 0; return h; };

export function make(old, neu) {
  const bits = 22, table = new Int32Array(1 << bits).fill(-1), slot = (h) => Math.imul(h, 0x9e3779b1) >>> (32 - bits);
  for (let i = 0; i + B <= old.length; i += B) { const s = slot(hashAt(old, i)); if (table[s] < 0) table[s] = i; }
  const steps = [], data = (a, b) => { for (; a < b; a += 1 << 20) { const c = neu.subarray(a, Math.min(b, a + (1 << 20))), h = Buffer.alloc(5); h[0] = 2; h.writeInt32BE(c.length, 1); steps.push(h, c); } };
  let from = 0, i = 0, h = neu.length >= B ? hashAt(neu, 0) : 0, next = 0; // next: where the last copy ended in the old file; most files follow each other
  while (i + B <= neu.length) {
    let at = -1; const t = table[slot(h)];
    if (next + B <= old.length && old.compare(neu, i, i + B, next, next + B) === 0) at = next; else if (t >= 0 && old.compare(neu, i, i + B, t, t + B) === 0) at = t;
    if (at < 0) { if (i + B < neu.length) h = (Math.imul((h - Math.imul(neu[i], POW)) | 0, MULT) + neu[i + B]) | 0; i++; continue; }
    let a = at, s = i, e = i + B, o = at + B;
    while (s > from && a > 0 && neu[s - 1] === old[a - 1]) { s--; a--; }
    while (e < neu.length && o < old.length && neu[e] === old[o]) { e++; o++; }
    data(from, s); const c = Buffer.alloc(13); c[0] = 1; c.writeBigInt64BE(BigInt(a), 1); c.writeInt32BE(e - s, 9); steps.push(c);
    from = i = e; next = o; if (i + B <= neu.length) h = hashAt(neu, i);
  }
  data(from, neu.length); steps.push(Buffer.from([0]));
  const head = Buffer.alloc(20); head.write('SSP1'); head.writeBigInt64BE(BigInt(old.length), 4); head.writeBigInt64BE(BigInt(neu.length), 12);
  return Buffer.concat([head, sha(old), sha(neu), zlib.gzipSync(Buffer.concat(steps), { level: 9 })]);
}

export function apply(old, patch) {
  if (patch.toString('latin1', 0, 4) !== 'SSP1') throw new Error('not a patch'); if (!sha(old).equals(patch.subarray(20, 52))) throw new Error('made for another APK');
  const s = zlib.gunzipSync(patch.subarray(84)), out = []; let i = 0;
  for (;;) { const op = s[i++]; if (op === 0) break; if (op === 1) { const o = Number(s.readBigInt64BE(i)), n = s.readInt32BE(i + 8); i += 12; out.push(old.subarray(o, o + n)); } else if (op === 2) { const n = s.readInt32BE(i); i += 4; out.push(s.subarray(i, i + n)); i += n; } else throw new Error('damaged patch'); }
  const r = Buffer.concat(out); if (!sha(r).equals(patch.subarray(52, 84))) throw new Error('result does not match'); return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, a, b, out] = process.argv.slice(2), A = fs.readFileSync(a), C = fs.readFileSync(b);
  if (cmd === 'make') { const p = make(A, C); if (!apply(A, p).equals(C)) throw new Error('self check failed'); fs.writeFileSync(out, p); console.log(`${out}: ${(p.length / 1e6).toFixed(2)} MB instead of ${(C.length / 1e6).toFixed(1)} MB`); }
  else if (cmd === 'apply') fs.writeFileSync(out, apply(A, C)); else throw new Error('use make or apply');
}
