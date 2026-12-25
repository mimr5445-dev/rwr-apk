// Samples the packed worldwide height/water images for the globe vertices.
// The main thread keeps its own images for the place panel and terrain fallback.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

self.onmessage = (event) => {
  const id = event.data?.id;
  try {
    const { h, water, hw, hh, ww, wh, points } = event.data, count = points.length / 2, out = new Float64Array(count);
    const at = (d, W, H, x, y) => d[(clamp(y, 0, H - 1) * W + ((x % W) + W) % W) * 4];
    const bil = (d, W, H, lat, lon) => {
      const x = (lon + 180) / 360 * W - 0.5, y = (90 - lat) / 180 * H - 0.5, i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
      return (at(d, W, H, i, j) * (1 - u) + at(d, W, H, i + 1, j) * u) * (1 - v) + (at(d, W, H, i, j + 1) * (1 - u) + at(d, W, H, i + 1, j + 1) * u) * v;
    };
    for (let i = 0; i < count; i++) {
      const lat = points[i * 2], lon = points[i * 2 + 1], height = bil(h, hw, hh, lat, lon) / 255 * 6400, wet = bil(water, ww, wh, lat, lon) / 255;
      out[i] = 1 + Math.max(0, height * (wet > 0.5 ? 0 : 1)) / 6371000 * 9;
    }
    self.postMessage({ id, out }, [out.buffer]);
  } catch (error) { self.postMessage({ id, error: String(error?.message || error) }); }
};
