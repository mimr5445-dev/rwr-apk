/** Ready-made shots around a subject. Sizes come from the loaded model, so the same shot fits a soldier and a ship. */
export const SHOTS = { close: 'قريبة', back: 'من الخلف', side: 'مرافقة جانبية', low: 'منخفضة', orbit: 'دوران', push: 'اقتراب', air: 'جوية' };

/** r = runtime of the subject, make(o) = a camera key with an id. Offsets are from the subject: +z ahead of it, -x its right hand. */
export function shotKeys(kind, id, r, t, end, make) {
  const s = r.type === 'soldier', k = s ? 1 : r.def.scale || 1, R = s ? 1 : Math.max(r.unit.half[2], r.unit.half[0]) * 1.05 * k, H = s ? r.unit.char.height : r.unit.half[1] * 2 * k, m = H * 0.55, K = (o) => make({ t, fov: 38, hand: 0.35, follow: id, ...o });
  return {
    back: () => [K({ heading: true, pos: [s ? 0.7 : R * 0.6, H * 1.05 + R * 0.35, -R * 3.2], tgt: [0, H * 0.75, R * 2], cut: true })],
    side: () => [K({ heading: true, pos: [R * 3.2, m, R * 0.8], tgt: [0, m, 0], cut: true })],
    close: () => [K({ heading: true, pos: s ? [0.35, H * 0.95, 1.15] : [R * 0.9, H * 0.7, R * 1.5], tgt: s ? [0, H * 0.94, 0] : [0, H * 0.6, 0], fov: 34, cut: true })],
    low: () => [K({ heading: true, pos: [R * 0.8, 0.35, R * 2.6], tgt: [0, H * 0.7, 0], fov: 30, cut: true })],
    orbit: () => [0, 1, 2, 3, 4].map((i) => K({ t: +(t + (end - t) * i / 4).toFixed(2), pos: [Math.sin(i * 0.8) * R * 3.4, H * 0.9 + R * 0.4, Math.cos(i * 0.8) * R * 3.4], tgt: [0, m, 0], hand: 0.1, cut: i === 0 })),
    air: () => [K({ pos: [R * 6 + 10, R * 7 + 22, R * 6 + 10], tgt: [0, 0, 0], fov: 32, cut: true, hand: 0.1 })],
    push: () => [K({ heading: true, pos: [0.6, m, R * 6 + 3], tgt: [0, m, 0], cut: true }), K({ t: end, heading: true, pos: [0.3, H * 0.85, R * 1.6 + 0.4], tgt: [0, H * 0.85, 0] })],
  }[kind]();
}
