import { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import * as THREE from 'three';

export function drawOverlay(g, W, H, film, t, { clear = true } = {}) {
  if (clear) g.clearRect(0, 0, W, H);
  if (film.project.bars) { const h = Math.max(0, (H - W / film.project.bars) / 2); g.fillStyle = '#000'; g.fillRect(0, 0, W, h); g.fillRect(0, H - h, W, h); }
  g.direction = 'rtl'; g.textAlign = 'center';
  for (const e of film.titles(t)) {
    g.globalAlpha = Math.max(0, e.a); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = H * 0.012; g.fillStyle = '#fff'; const big = e.style === 'title', s = H * (big ? 0.085 : 0.044), y = big ? H * 0.48 : H * 0.87; g.font = `600 ${s}px "IBM Plex Sans Arabic", sans-serif`;
    if (e.style === 'place') { g.textAlign = 'right'; g.fillText(e.text, W * 0.94, H * 0.8); g.textAlign = 'center'; } else wrap(g, e.text || '', W * 0.84).forEach((l, i, a) => g.fillText(l, W / 2, y + (i - a.length + 1) * s * 1.35)); if (e.sub) { g.font = `400 ${s * 0.42}px "IBM Plex Sans Arabic", sans-serif`; g.fillText(e.sub, W / 2, y + s * 0.85); }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  if (film.project.place?.satellite) { g.save(); g.direction = 'ltr'; g.textAlign = 'left'; g.globalAlpha = 0.7; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 3; g.fillStyle = '#fff'; g.font = `400 ${Math.min(H * 0.02, W * 0.0145)}px sans-serif`; g.fillText('Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', W * 0.012, H * 0.985, W * 0.976); g.restore(); } // the licence asks for this on every exported picture
  const f = film.fade(t); if (f > 0) { g.globalAlpha = f; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
function wrap(g, t, w) { const o = []; let l = ''; for (const x of t.split(/\s+/)) { const n = l ? l + ' ' + x : x; if (g.measureText(n).width > w && l) { o.push(l); l = x; } else l = n; } if (l) o.push(l); return o; }

/** H.264 plays everywhere, but many phones encode only its simpler profiles: try them all before settling for another codec. */
async function h264(width, height, fps, bitrate) {
  const rate = (width * height) / 256 * fps, level = rate <= 108000 && width * height <= 921600 ? '1f' : rate <= 245760 ? '28' : rate <= 522240 ? '2a' : rate <= 983040 ? '33' : '34';
  for (const profile of ['6400', '4d00', '42e0', '4200']) { const codec = `avc1.${profile}${level}`; if (await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: fps }).then((r) => r.supported, () => false)) return codec; }
}

/** Renders the film frame by frame (never dropping one) and muxes picture and sound into a video file. */
export async function exportFilm({ stage, film, mixer, width, height, fps, t0 = 0, t1, bitrate, onProgress, signal, format = 'mp4' }) {
  if (!('VideoEncoder' in window)) throw new Error('هذا الجهاز لا يدعم ترميز الفيديو. حدّث Android System WebView.');
  let fmt = format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), full, codec = format === 'mp4' && (full = await h264(width, height, fps, bitrate)) ? 'avc' : await getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs().filter((c) => (format === 'mp4' ? ['avc', 'hevc', 'vp9', 'av1'] : ['vp9', 'vp8', 'av1']).includes(c)), { width, height, bitrate });
  if (!codec) { fmt = new WebMOutputFormat(); codec = await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], { width, height, bitrate }); }
  if (!codec) throw new Error('لا يوجد مرمّز فيديو مناسب لهذه الدقة على هذا الجهاز.');
  const ac = await getFirstEncodableAudioCodec(fmt.getSupportedAudioCodecs(), { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 });
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height; const g = cv.getContext('2d', { alpha: false });
  const out = new Output({ format: fmt, target: new BufferTarget() }), vs = new CanvasSource(cv, { codec, ...(full && { fullCodecString: full }), bitrate, keyFrameInterval: 2, latencyMode: 'quality' }); out.addVideoTrack(vs, { frameRate: fps });
  let as = null; if (ac) { as = new AudioBufferSource({ codec: ac, bitrate: 160000 }); out.addAudioTrack(as); }
  const n = Math.max(1, Math.round((t1 - t0) * fps)), cam = new THREE.PerspectiveCamera(40, width / height, 0.08, 60000);
  await out.start();
  if (as) { onProgress?.(0, 'مزج الصوت'); const oc = new OfflineAudioContext(2, Math.ceil((t1 - t0) * 48000), 48000), c2 = new THREE.PerspectiveCamera(); const memo = new Map(); const ear = (t) => { const k = Math.round(t * 20); let e = memo.get(k); if (!e) { film.camera(Math.min(Math.max(t, 0), t1), c2); e = { p: c2.position.clone(), right: new THREE.Vector3(1, 0, 0).applyQuaternion(c2.quaternion) }; memo.set(k, e); } return e; }; await mixer.schedule(oc, film, t0, t1, ear, 0); await as.add(await oc.startRendering()); as.close(); }
  stage.beginExport(width, height);
  try {
    for (let i = 0; i < n; i++) {
      if (signal?.aborted) { await out.cancel(); throw new DOMException('cancelled', 'AbortError'); }
      const t = t0 + i / fps; film.simTo(t); stage.renderFilm(t, cam); g.drawImage(stage.renderer.domElement, 0, 0, width, height); drawOverlay(g, width, height, film, t, { clear: false }); await vs.add(i / fps, 1 / fps); onProgress?.((i + 1) / n, 'تصيير', i + 1, n); if (i % 3 === 0) await new Promise((r) => setTimeout(r));
    }
  } finally { stage.endExport(); }
  onProgress?.(1, 'إنهاء الملف'); await out.finalize(); const mp4 = fmt instanceof Mp4OutputFormat;
  return { blob: new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', codec, audio: ac };
}
