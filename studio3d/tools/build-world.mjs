// Terrain materials, skies, globe textures and boundary data.
// usage: node tools/build-world.mjs <dir with upstream clones> <extracted basemap_data dir>
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PMTiles } from 'pmtiles';
const SRC = path.resolve(process.argv[2]), BASEMAP = path.resolve(process.argv[3]);
const OUT = path.resolve(import.meta.dirname, '../../app/src/main/assets/studio3d/content/world');
const NM = path.resolve(import.meta.dirname, '../node_modules');
for (const d of ['ground', 'sky', 'globe', 'terrain', 'fx']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
const webp = (i, o, w, h, q = 82) => sharp(i, { limitInputPixels: false }).resize(w, h, { fit: 'fill' }).webp({ quality: q }).toFile(path.join(OUT, o));

const T = path.join(SRC, 'aegis-protocol/assets/textures/terrain');
for (const g of ['sand', 'gravel_desert', 'desert_rock', 'cracked_ground', 'temperate_grass', 'temperate_mud']) {
  await webp(`${T}/${g}_albedo.jpg`, `ground/${g}_c.webp`, 1024, 1024);
  await webp(`${T}/${g}_normal.jpg`, `ground/${g}_n.webp`, 1024, 1024, 86);
}
const M = path.join(SRC, 'aegis-protocol/assets/textures/materials');
await webp(`${M}/desert_grime_1k_albedo.jpg`, 'ground/grime_c.webp', 512, 512);
await webp(`${M}/painted_armor_2k_normal.jpg`, 'ground/armor_n.webp', 512, 512, 88);
await webp(`${M}/painted_armor_2k_roughness.jpg`, 'ground/armor_r.webp', 512, 512);
const X = path.join(SRC, 'rust-harbor-iron-rain/public/assets/ambience/vfx');
for (const f of ['explosion01_5x5', 'flame03_16x4', 'wispysmoke02_8x8']) fs.copyFileSync(`${X}/${f}.webp`, `${OUT}/fx/${f}.webp`);

// HDRIs: small HDR for lighting, tone-mapped 4k-wide-equivalent backdrop, plus the measured sun direction.
function readHDR(file) {
  const b = fs.readFileSync(file); let p = b.indexOf('\n\n') + 2; const e = b.indexOf('\n', p);
  const [, h, , w] = b.toString('latin1', p, e).split(' ').map((x, i) => (i % 2 ? +x : x)); p = e + 1;
  const out = new Float32Array(w * h * 3), line = Buffer.alloc(w * 4);
  for (let y = 0; y < h; y++) {
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; while (n--) line[c * w + x++] = v; } else while (n--) line[c * w + x++] = b[p++]; }
    for (let x = 0; x < w; x++) { const f = 2 ** (line[3 * w + x] - 136); for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = line[c * w + x] * f; }
  }
  return { w, h, d: out };
}
function writeHDR(file, w, h, d) {
  const px = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { const m = Math.max(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]); if (m < 1e-32) continue; const e = Math.ceil(Math.log2(m)), s = 256 / 2 ** e; for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.min(255, d[i * 3 + c] * s); px[i * 4 + 3] = e + 128; }
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), px]));
}
const skies = [];
for (const [id, name, f] of [['desert_day', 'نهار صحراوي', 'aegis-protocol/assets/textures/sky/goegap_2k.hdr'], ['quarry', 'محجر — ضوء جانبي', 'aegis-protocol/assets/textures/sky/quarry_01_2k.hdr'], ['overcast', 'غائم', 'aegis-protocol/assets/textures/sky/rogland_overcast_2k.hdr'], ['sunset', 'غروب', 'rust-harbor-iron-rain/public/assets/hdr/bambanani_sunset_2k.hdr'], ['autumn', 'سماء صافية', 'rust-harbor-iron-rain/public/assets/hdri/autumn_field_puresky_2k.hdr']]) {
  const { w, h, d } = readHDR(path.join(SRC, f)), k = w / 512, sw = 512, sh = h / k, s = new Float32Array(sw * sh * 3);
  let best = -1, bx = 0, by = 0, sky = 0, n = 0;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = ((y * k + j) * w + x * k + i) * 3; r += d[o]; g += d[o + 1]; b += d[o + 2]; }
    const o = (y * sw + x) * 3, kk = k * k; s[o] = r / kk; s[o + 1] = g / kk; s[o + 2] = b / kk;
    const l = (r + g + b) / 3 / kk; if (y < sh / 2) { sky += Math.min(l, 4); n++; if (l > best) { best = l; bx = x; by = y; } }
  }
  const mean = sky / n;
  // the sun is drawn by the directional light, so clamp it in the lighting map to avoid double exposure
  for (let i = 0; i < s.length; i++) s[i] = Math.min(s[i], mean * 12);
  writeHDR(`${OUT}/sky/${id}.hdr`, sw, sh, s);
  const ldr = Buffer.alloc(w * h * 3), ex = 0.55 / mean;
  for (let i = 0; i < ldr.length; i++) { const v = d[i] * ex, t = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); ldr[i] = 255 * Math.min(1, t) ** (1 / 2.2); }
  await sharp(ldr, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 86 }).toFile(`${OUT}/sky/${id}.webp`);
  const phi = (bx + 0.5) / sw * 2 * Math.PI, th = (by + 0.5) / sh * Math.PI; // matches three.js equirect mapping
  const dir = [-Math.sin(th) * Math.cos(phi), Math.cos(th), -Math.sin(th) * Math.sin(phi)];
  skies.push({ id, name, mean: +mean.toFixed(3), sun: dir.map((v) => +v.toFixed(3)), sunPower: +Math.min(1, best / mean / 40).toFixed(2) });
}
fs.writeFileSync(`${OUT}/sky/skies.json`, JSON.stringify(skies));
console.log(skies);

// Globe
await webp(`${BASEMAP}/bmng.jpg`, 'globe/day.webp', 5400, 2700, 80);
await webp(`${NM}/three-globe/example/img/earth-night.jpg`, 'globe/night.webp', 2048, 1024, 76);
await sharp(`${NM}/three-globe/example/img/earth-topology.png`).png({ compressionLevel: 9 }).toFile(`${OUT}/globe/height.png`);
await webp(`${NM}/three-globe/example/img/earth-water.png`, 'globe/water.webp', 1600, 800, 80);
fs.copyFileSync(`${NM}/world-atlas/countries-50m.json`, `${OUT}/globe/countries-50m.json`);
fs.copyFileSync(`${NM}/world-atlas/land-10m.json`, `${OUT}/globe/land-10m.json`);

// One real terrain tile (Copernicus DEM via Mapterhorn, terrarium encoding) ships offline; the rest streams.
const fd = fs.openSync(path.join(SRC, 'dt/pmtiles/raster/terrain.pmtiles'));
const pm = new PMTiles({ getKey: () => 'x', getBytes: async (o, l) => { const b = Buffer.alloc(l); fs.readSync(fd, b, 0, l, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; } });
const [z, x, y] = [8, 136, 89];
const tile = await pm.getZxy(z, x, y);
fs.writeFileSync(`${OUT}/terrain/alps_${z}_${x}_${y}.webp`, Buffer.from(tile.data));
fs.writeFileSync(`${OUT}/terrain/offline.json`, JSON.stringify([{ z, x, y, size: 512, file: `terrain/alps_${z}_${x}_${y}.webp`, name: 'جبال الألب (إنسبروك)' }]));
