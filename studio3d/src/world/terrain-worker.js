// Builds the three terrain meshes away from the UI thread. The height arrays are copied to the
// worker, while the main thread keeps its own arrays for physics and picking.
const heightAt = (levels, x, z) => {
  for (const L of levels) {
    if (Math.abs(x) >= L.half - L.cell || Math.abs(z) >= L.half - L.cell) continue;
    const u = (x + L.half) / L.cell, v = (z + L.half) / L.cell, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, o = j * L.n + i, d = L.d;
    const a = d[o], b = d[o + 1], c = d[o + L.n], e = d[o + L.n + 1];
    return fz > fx ? a + (c - a) * fz + (e - c) * fx : a + (b - a) * fx + (e - b) * fz;
  }
  return 0;
};

const mesh = (levels, li) => {
  const { n, cell, half, d } = levels[li], pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx = [];
  const inner = li ? levels[li - 1].half : 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * n + i, x = i * cell - half, z = j * cell - half; let y = d[o];
    if (li && Math.abs(x) < inner && Math.abs(z) < inner) y = li > 0 && Math.max(Math.abs(x), Math.abs(z)) > inner - cell * 1.5 ? Math.min(y, heightAt(levels, x, z)) - cell * 0.12 : y - cell;
    pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
    const hx = d[o + (i < n - 1 ? 1 : 0)] - d[o - (i > 0 ? 1 : 0)], hz = d[o + (j < n - 1 ? n : 0)] - d[o - (j > 0 ? n : 0)], w = 2 * cell, l = 1 / Math.hypot(hx, w, hz);
    nor[o * 3] = -hx * l; nor[o * 3 + 1] = w * l; nor[o * 3 + 2] = -hz * l;
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    if (li) { const x = i * cell - half, z = j * cell - half, m = inner - cell * 1.6; if (x > -m && x + cell < m && z > -m && z + cell < m) continue; }
    const o = j * n + i; idx.push(o, o + n, o + n + 1, o, o + n + 1, o + 1);
  }
  const Index = n * n > 65535 ? Uint32Array : Uint16Array;
  return { pos, nor, idx: new Index(idx) };
};

self.onmessage = (event) => {
  const id = event.data?.id;
  try {
    const levels = event.data.levels, out = levels.map((_, i) => mesh(levels, i));
    self.postMessage({ id, out }, out.flatMap((m) => [m.pos.buffer, m.nor.buffer, m.idx.buffer]));
  } catch (error) { self.postMessage({ id, error: String(error?.message || error) }); }
};
