/** Ready-made shots around a subject. Sizes come from the loaded model, so the same shot fits a soldier and a ship. */
export const SHOTS = {
  lock: 'ثابتة', close: 'قريبة', back: 'من الخلف', side: 'مرافقة جانبية', low: 'منخفضة',
  orbit: 'دوران', push: 'اقتراب', air: 'جوية', pan: 'مسح أفقي', tilt: 'مسح رأسي',
  dolly_in: 'دولي للداخل', dolly_out: 'دولي للخارج', truck_l: 'انزلاق يسار', truck_r: 'انزلاق يمين',
  ped_up: 'رفع الكاميرا', ped_down: 'خفض الكاميرا', tracking: 'تتبع', crane: 'رافعة', jib: 'جيب',
  drone: 'درون', pov: 'من عين العنصر', ots: 'فوق الكتف', zoom_in: 'تقريب', zoom_out: 'إبعاد', arc: 'قوس', whip: 'مسح سريع'
};

/** focal length in mm -> field of view in degrees (full frame, 24mm height) */
export const mmToFov = (mm) => Math.atan(12 / mm) * 360 / Math.PI;
export const fovToMm = (fov) => 12 / Math.tan((fov || 40) * Math.PI / 360);
/** common lenses and their Arabic name */
export const LENSES = { 14: 'واسعة جداً', 18: 'واسعة', 24: 'واسعة', 35: 'عادية', 50: 'عادية', 85: 'تليفوتو', 135: 'تليفوتو بعيد', 200: 'تليفوتو بعيد جداً' };
export const lensName = (fov) => { const mm = Math.round(fovToMm(fov)); return `${mm} مم — ${LENSES[[14, 18, 24, 35, 50, 85, 135, 200].reduce((a, b) => Math.abs(b - mm) < Math.abs(a - mm) ? b : a, 35)] || ''}`; };

/** r = runtime of the subject, make(o) = a camera key with an id. Offsets are from the subject: +z ahead of it, -x its right hand. */
export function shotKeys(kind, id, r, t, end, make) {
  const s = r.type === 'soldier', k = s ? 1 : r.def.scale || 1, R = s ? 1 : Math.max(r.unit.half[2], r.unit.half[0]) * 1.05 * k, H = s ? r.unit.char.height : r.unit.half[1] * 2 * k, m = H * 0.55, K = (o, tt) => make({ t: tt ?? t, fov: 38, hand: 0.35, follow: id, ...o });
  const keys = {
    back: () => [K({ heading: true, pos: [s ? 0.7 : R * 0.6, H * 1.05 + R * 0.35, -R * 3.2], tgt: [0, H * 0.75, R * 2], cut: true })],
    side: () => [K({ heading: true, pos: [R * 3.2, m, R * 0.8], tgt: [0, m, 0], cut: true })],
    close: () => [K({ heading: true, pos: s ? [0.35, H * 0.95, 1.15] : [R * 0.9, H * 0.7, R * 1.5], tgt: s ? [0, H * 0.94, 0] : [0, H * 0.6, 0], fov: 34, cut: true })],
    low: () => [K({ heading: true, pos: [R * 0.8, 0.35, R * 2.6], tgt: [0, H * 0.7, 0], fov: 30, cut: true })],
    orbit: () => [0, 1, 2, 3, 4].map((i) => K({ t: +(t + (end - t) * i / 4).toFixed(2), pos: [Math.sin(i * 0.8) * R * 3.4, H * 0.9 + R * 0.4, Math.cos(i * 0.8) * R * 3.4], tgt: [0, m, 0], hand: 0.1, cut: i === 0 })),
    air: () => [K({ pos: [R * 6 + 10, R * 7 + 22, R * 6 + 10], tgt: [0, 0, 0], fov: 32, cut: true, hand: 0.1 })],
    push: () => [K({ heading: true, pos: [0.6, m, R * 6 + 3], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [0.3, H * 0.85, R * 1.6 + 0.4], tgt: [0, H * 0.85, 0] })],
    // --- filmmaker techniques -------------------------------------------------------------------------------------------
    lock: () => [K({ heading: true, pos: [R * 2.4, m, R * 3.4], tgt: [0, m, 0], hand: 0, cut: true })],
    pan: () => [K({ heading: true, pos: [R * 2.8, H * 0.7, R * 0.3], tgt: [R * 0.8, m, R * 1.1], cut: true }), K({ t: end, heading: true, pos: [R * 2.8, H * 0.7, R * 0.3], tgt: [R * 0.8, m, -R * 1.1] })],
    tilt: () => [K({ heading: true, pos: [R * 1.6, 0.4, R * 2.2], tgt: [0, 0.2, 0], cut: true }), K({ t: end, heading: true, pos: [R * 1.6, 0.4, R * 2.2], tgt: [0, H * 1.1, 0] })],
    dolly_in: () => [K({ heading: true, pos: [0.8, m, R * 7], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [0.4, H * 0.85, R * 1.6 + 0.4], tgt: [0, H * 0.85, 0] })],
    dolly_out: () => [K({ heading: true, pos: [0.4, H * 0.85, R * 1.6 + 0.4], tgt: [0, H * 0.85, 0], cut: true }), K({ t: end, heading: true, pos: [0.8, m, R * 7], tgt: [0, m, 0] })],
    truck_l: () => [K({ heading: true, pos: [R * 3.4, m, 0.4], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [-R * 3.4, m, 0.4], tgt: [0, m, 0] })],
    truck_r: () => [K({ heading: true, pos: [-R * 3.4, m, 0.4], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [R * 3.4, m, 0.4], tgt: [0, m, 0] })],
    ped_up: () => [K({ heading: true, pos: [R * 2.6, m, R * 3], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [R * 2.6, m + H * 2.6, R * 3], tgt: [0, m, 0] })],
    ped_down: () => [K({ heading: true, pos: [R * 2.6, m + H * 2.6, R * 3], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [R * 2.6, m, R * 3], tgt: [0, m, 0] })],
    tracking: () => [K({ heading: true, pos: [R * 3.2, m, R * 0.8], tgt: [0, m, 0], cut: true })],
    crane: () => [K({ heading: true, pos: [R * 4, H * 2.2 + R * 0.8, R * 4], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [R * 1.6, H * 0.9, R * 1.6], tgt: [0, m, 0] })],
    jib: () => [K({ heading: true, pos: [R * 1.2, 0.5, R * 1.6], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [R * 5, H * 2 + R, R * 5], tgt: [0, m, 0] })],
    drone: () => [K({ pos: [R * 5 + 8, R * 6 + 20, R * 5 + 8], tgt: [0, 0, 0], fov: 32, cut: true, hand: 0.1 })],
    pov: () => [K({ heading: true, pos: [0.1, H * 0.95, 0.2], tgt: [0, H * 0.9, R * 3], fov: 60, cut: true, hand: 0 })],
    ots: () => [K({ heading: true, pos: [R * 0.5, H * 1.05, -R * 1.3], tgt: [0, H * 0.9, R * 2], fov: 40, cut: true })],
    zoom_in: () => [K({ heading: true, pos: [0.5, m, R * 4], tgt: [0, m, 0], fov: 60, cut: true }), K({ t: end, heading: true, pos: [0.5, m, R * 4], tgt: [0, m, 0], fov: 20 })],
    zoom_out: () => [K({ heading: true, pos: [0.5, m, R * 4], tgt: [0, m, 0], fov: 20, cut: true }), K({ t: end, heading: true, pos: [0.5, m, R * 4], tgt: [0, m, 0], fov: 60 })],
    arc: () => [0, 1, 2, 3].map((i) => K({ t: +(t + (end - t) * i / 3).toFixed(2), pos: [Math.sin(i * 1.1) * R * 3.4, H * 0.95 + R * 0.4, Math.cos(i * 1.1) * R * 3.4], tgt: [0, m, 0], hand: 0.1, cut: i === 0 })),
    whip: () => [K({ heading: true, pos: [0, m, R * 3], tgt: [0, m, 0], fov: 50, cut: true, hand: 0.5 }), K({ t: end, heading: true, pos: [R * 3 * Math.sin(1.7), m, R * 3 * Math.cos(1.7)], tgt: [0, m, 0], fov: 50, hand: 0.5 })],
  };
  return (keys[kind] || (() => []))();
}
