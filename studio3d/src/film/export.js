import { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import * as THREE from 'three';

export function drawOverlay(g, W, H, film, t, { clear = true, guides = false } = {}) {
  if (clear) g.clearRect(0, 0, W, H);
  if (film.project.bars) { const h = Math.max(0, (H - W / film.project.bars) / 2); g.fillStyle = '#000'; g.fillRect(0, 0, W, h); g.fillRect(0, H - h, W, h); }
  if (guides) {
    g.save(); g.direction = 'ltr'; g.lineWidth = Math.max(1, H * 0.0016);
    g.strokeStyle = 'rgba(255,255,255,.22)';
    for (let i = 1; i < 3; i++) { const x = W * i / 3, y = H * i / 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = 'rgba(255,210,90,.5)'; const gw = W * 0.618, gh = H * 0.618, gx = (W - gw) / 2, gy = (H - gh) / 2; g.strokeRect(gx, gy, gw, gh);
    g.strokeStyle = 'rgba(120,200,255,.6)'; g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.16, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(W / 2, H / 2, 4, 0, 7); g.fill();
    g.restore();
  }
  g.direction = 'rtl'; g.textAlign = 'center';
  for (const e of film.titles(t)) {
    g.globalAlpha = Math.max(0, e.a); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = H * 0.012; g.fillStyle = '#fff'; const big = e.style === 'title', s = H * (big ? 0.085 : 0.044), y = big ? H * 0.48 : H * 0.87; g.font = `600 ${s}px "IBM Plex Sans Arabic", sans-serif`;
    if (e.style === 'place') { g.textAlign = 'right'; g.fillText(e.text, W * 0.94, H * 0.8); g.textAlign = 'center'; } else wrap(g, e.text || '', W * 0.84).forEach((l, i, a) => g.fillText(l, W / 2, y + (i - a.length + 1) * s * 1.35)); if (e.sub) { g.font = `400 ${s * 0.42}px "IBM Plex Sans Arabic", sans-serif`; g.fillText(e.sub, W / 2, y + s * 0.85); }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  if (film.project.place?.satellite) { g.save(); g.direction = 'ltr'; g.textAlign = 'left'; g.globalAlpha = 0.7; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 3; g.fillStyle = '#fff'; g.font = `400 ${Math.min(H * 0.02, W * 0.0145)}px sans-serif`; g.fillText('Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', W * 0.012, H * 0.985, W * 0.976); g.restore(); } // the licence asks for this on every exported picture
  const paint = (a, c) => { if (a > 0) { g.globalAlpha = Math.min(1, a); g.fillStyle = c; g.fillRect(-1, -1, W + 2, H + 2); g.globalAlpha = 1; } }; paint(...film.fade(t)); veil(g, W, H, film, t, paint);
}
/** Passage from one scene to the next. film.passage = { in, out }, each { type, dur, img }; img is the last picture of the scene before. */
export const PASSAGES = { cut: 'قطع مباشر', fade: 'عبر الأسود', white: 'عبر الأبيض', dissolve: 'تداخل الصورتين', wipe: 'مسح جانبي' };
function veil(g, W, H, film, t, paint) {
  const { in: a, out: b } = film.passage || {}, w = film.clock.wall(t), tint = (x) => (x.type === 'white' ? '#fff' : '#000'), solid = (x) => x && (x.type === 'fade' || x.type === 'white');
  if (a) { const d = a.dur || 1, k = solid(a) ? 1 - w / (d / 2) : 1 - w / d; if (k > 0) { if (solid(a)) paint(k, tint(a)); else if (a.img && a.type === 'dissolve') { g.globalAlpha = Math.min(1, k); g.drawImage(a.img, 0, 0, W, H); g.globalAlpha = 1; } else if (a.img && a.type === 'wipe') { const e = Math.min(1, k), x = W * e * e * (3 - 2 * e); g.save(); g.beginPath(); g.rect(0, 0, x, H); g.clip(); g.drawImage(a.img, 0, 0, W, H); g.restore(); } } }
  if (solid(b)) { const d = (b.dur || 1) / 2; paint(1 - (film.clock.length - w) / d, tint(b)); }
}
function wrap(g, t, w) { const o = []; let l = ''; for (const x of t.split(/\s+/)) { const n = l ? l + ' ' + x : x; if (g.measureText(n).width > w && l) { o.push(l); l = x; } else l = n; } if (l) o.push(l); return o; }

/** H.264 plays everywhere, but many phones encode only its simpler profiles: try them all before settling for another codec. */
async function h264(width, height, fps, bitrate) {
  const rate = (width * height) / 256 * fps, level = rate <= 108000 && width * height <= 921600 ? '1f' : rate <= 245760 ? '28' : rate <= 522240 ? '2a' : rate <= 983040 ? '33' : '34';
  for (const profile of ['6400', '4d00', '42e0', '4200']) { const codec = `avc1.${profile}${level}`; if (await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: fps }).then((r) => r.supported, () => false)) return codec; }
}

/**
 * Renders the film frame by frame (never dropping one) and muxes picture and sound into a video file.
 * parts: the scenes in order, { load(), t0, t1, length } with t0 and t1 in scene seconds and length in real seconds.
 */
export async function exportFilm({ stage, film, mixer, width, height, fps, parts, bitrate, onProgress, signal, format = 'mp4' }) {
  if (!('VideoEncoder' in window)) throw new Error('هذا الجهاز لا يدعم ترميز الفيديو. حدّث Android System WebView.');
  let fmt = format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), full, codec = format === 'mp4' && (full = await h264(width, height, fps, bitrate)) ? 'avc' : await getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs().filter((c) => (format === 'mp4' ? ['avc', 'hevc', 'vp9', 'av1'] : ['vp9', 'vp8', 'av1']).includes(c)), { width, height, bitrate });
  if (!codec) { fmt = new WebMOutputFormat(); codec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], { width, height, bitrate }); }
  if (!codec) throw new Error('لا يوجد مرمّز فيديو مناسب لهذه الدقة على هذا الجهاز.');
  const ac = await getFirstEncodableAudioCodec(fmt.getSupportedAudioCodecs(), { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 });
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height; const g = cv.getContext('2d', { alpha: false });
  const out = new Output({ format: fmt, target: new BufferTarget() }), vs = new CanvasSource(cv, { codec, ...(full && { fullCodecString: full }), bitrate, keyFrameInterval: 2, latencyMode: 'quality' }); out.addVideoTrack(vs, { frameRate: fps });
  let as = null; if (ac) { as = new AudioBufferSource({ codec: ac, bitrate: 160000 }); out.addAudioTrack(as); }
  const count = parts.map((p) => Math.max(1, Math.round(p.length * fps))), n = count.reduce((a, b) => a + b, 0), cam = new THREE.PerspectiveCamera(40, width / height, 0.08, 60000), stop = async () => { if (signal?.aborted) { await out.cancel(); throw new DOMException('cancelled', 'AbortError'); } };
  let done = 0, last = null; await out.start(); stage.beginExport(width, height);
  try {
    for (let s = 0; s < parts.length; s++) {
      const p = parts[s], many = parts.length > 1 ? `المشهد ${s + 1} من ${parts.length}: ` : ''; await stop(); onProgress?.(done / n, many + 'تجهيز'); await p.load?.(); if (film.passage?.in) film.passage.in.img = last;
      const t0 = p.t0, w0 = film.clock.wall(t0), t1 = p.t1; onProgress?.(done / n, many + 'حساب الفيزياء'); while (!film.simTo(t1, 40)) { await stop(); await new Promise((r) => setTimeout(r)); }
      if (as) {
        onProgress?.(done / n, many + 'مزج الصوت'); const a = Math.round(done / fps * 48000), oc = new OfflineAudioContext(2, Math.max(1, Math.round((done + count[s]) / fps * 48000) - a), 48000), c2 = new THREE.PerspectiveCamera(), memo = new Map();
        const ear = (t) => { const k = Math.round(t * 20); let e = memo.get(k); if (!e) { if (!film.camera(Math.min(Math.max(t, 0), t1), c2)) { c2.position.copy(stage.cam.position); c2.quaternion.copy(stage.cam.quaternion); } e = { p: c2.position.clone(), right: new THREE.Vector3(1, 0, 0).applyQuaternion(c2.quaternion) }; memo.set(k, e); } return e; };
        await mixer.schedule(oc, film, t0, t1, ear, 0); await as.add(await oc.startRendering()); if (s === parts.length - 1) as.close();
      }
      for (let i = 0; i < count[s]; i++, done++) {
        await stop(); const t = Math.min(film.clock.at(w0 + i / fps), t1); stage.renderFilm(t, cam); g.drawImage(stage.renderer.domElement, 0, 0, width, height); drawOverlay(g, width, height, film, t, { clear: false }); await vs.add(done / fps, 1 / fps); onProgress?.((done + 1) / n, 'تصيير', done + 1, n); if (i % 3 === 0) await new Promise((r) => setTimeout(r));
      }
      if (s < parts.length - 1) { last = document.createElement('canvas'); last.width = width; last.height = height; last.getContext('2d').drawImage(cv, 0, 0); }
    }
  } finally { stage.endExport(); }
  onProgress?.(1, 'إنهاء الملف'); await out.finalize(); const mp4 = fmt instanceof Mp4OutputFormat;
  return { blob: new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', codec, audio: ac };
}
