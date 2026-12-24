// Canonical humanoid skeleton. Every motion in the studio is stored against this skeleton, never against a specific model,
// so any clip drives any rigged human (Mixamo, 3ds Max Biped, Unreal, Rigify, VRM, MakeHuman, ...).
const F = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
export const BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'];
export const PARENT = { hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest', head: 'neck' };
for (const s of ['l', 'r']) {
  const add = (n, p) => { BONES.push(s + n); PARENT[s + n] = p; };
  add('Shoulder', 'upperChest'); add('UpperArm', s + 'Shoulder'); add('LowerArm', s + 'UpperArm'); add('Hand', s + 'LowerArm');
  for (const f of F) for (let i = 1; i <= 3; i++) add(f + i, i === 1 ? s + 'Hand' : s + f + (i - 1));
  add('UpperLeg', 'hips'); add('LowerLeg', s + 'UpperLeg'); add('Foot', s + 'LowerLeg'); add('Toe', s + 'Foot');
}
export const NB = BONES.length;
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const PI = BONES.map((b) => (PARENT[b] === null ? -1 : BI[PARENT[b]]));
export const REQUIRED = ['hips', 'head', 'lUpperArm', 'lLowerArm', 'lHand', 'rUpperArm', 'rLowerArm', 'rHand', 'lUpperLeg', 'lLowerLeg', 'lFoot', 'rUpperLeg', 'rLowerLeg', 'rFoot'];
export const ARABIC = {
  hips: 'الحوض', spine: 'أسفل الظهر', chest: 'الصدر', upperChest: 'أعلى الصدر', neck: 'الرقبة', head: 'الرأس',
  Shoulder: 'الكتف', UpperArm: 'العضد', LowerArm: 'الساعد', Hand: 'الكف', UpperLeg: 'الفخذ', LowerLeg: 'الساق', Foot: 'القدم', Toe: 'أصابع القدم',
  Thumb: 'الإبهام', Index: 'السبابة', Middle: 'الوسطى', Ring: 'البنصر', Pinky: 'الخنصر',
};
export function arabicBone(b) {
  if (ARABIC[b]) return ARABIC[b];
  const m = /^([lr])([A-Za-z]+?)(\d?)$/.exec(b);
  return m ? `${ARABIC[m[2]] || m[2]}${m[3] ? ' ' + m[3] : ''} ${m[1] === 'l' ? 'الأيسر' : 'الأيمن'}` : b;
}

const SKIP = /twist|roll|helper|nub|_end|end$|\bik|_ik|ik_|pole|ctrl|control|socket|weapon|pouch|attach|dummy|headtop|headfront|breast|holster|ribbon|muscle|eye|lid|brow|lip|cheek|tongue|mouth|nose|jaw|caninus|masseter/i;

function sideOf(raw) {
  if (/left/i.test(raw)) return 'l';
  if (/right/i.test(raw)) return 'r';
  if (/(^|[_\s.\-:])l([_\s.\-:]|$)/i.test(raw) || /[a-z0-9]L$/.test(raw)) return 'l';
  if (/(^|[_\s.\-:])r([_\s.\-:]|$)/i.test(raw) || /[a-z0-9]R$/.test(raw)) return 'r';
  return '';
}
function classify(raw) {
  if (SKIP.test(raw)) return null;
  const n = raw.replace(/^mixamorig\d*[:_]?/i, '').replace(/^(bip\d*|b|def|org|j_bip_[clr]|j_sec|cc_base|valvebiped|genesis\w*?|sk|joint)[_:\s.\-]+/i, '').toLowerCase();
  const s = sideOf(raw), k = n.replace(/left|right/g, '').replace(/(^|[_\s.\-:])[lr](?=[_\s.\-:]|$)/g, '').replace(/[^a-z0-9]/g, '');
  const fm = /(thumb|index|middle|mid|ring|pinky|pinkie|little)[a-z]*0*(\d)?/.exec(k);
  if (fm && s) {
    const f = { thumb: 'Thumb', index: 'Index', middle: 'Middle', mid: 'Middle', ring: 'Ring', pinky: 'Pinky', pinkie: 'Pinky', little: 'Pinky' }[fm[1]];
    if (/metacarpal/.test(k)) return null;
    const pm = /proximal/.test(k) ? 1 : /intermediate/.test(k) ? 2 : /distal/.test(k) ? 3 : 0;
    return { finger: f, side: s, n: pm || +(fm[2] || 1) };
  }
  const bf = /^finger(\d)(\d)?$/.exec(k); // 3ds Max Biped: Finger0, Finger01, Finger02
  if (bf && s && +bf[1] < 5) return { finger: F[+bf[1]], side: s, n: +(bf[2] || 0) + 1 };
  if (/^(hips?|pelvis|hip)$/.test(k) || /pelvis$/.test(k)) return { part: 'hips' };
  if (/spine|chest|torso|abdomen|waist|upperbody/.test(k) && !s) return { part: 'spineChain' };
  if (/neck/.test(k)) return { part: 'neck' };
  if (/^head\d*$/.test(k)) return { part: 'head' };
  if (!s) return null;
  if (/shoulder|clavicle|collar/.test(k)) return { part: s + 'Shoulder' };
  if (/fore?arm|lowerarm|lowarm|elbow/.test(k)) return { part: s + 'LowerArm' };
  if (/upperarm|uparm|^arm$|^arm1$/.test(k)) return { part: s + 'UpperArm' };
  if (/^(hand|wrist)\d*$/.test(k)) return { part: s + 'Hand' };
  if (/thigh|upleg|upperleg/.test(k)) return { part: s + 'UpperLeg' };
  if (/calf|shin|lowerleg|lowleg|^leg$|knee/.test(k)) return { part: s + 'LowerLeg' };
  if (/foot|ankle/.test(k)) return { part: s + 'Foot' };
  if (/toe|ball/.test(k)) return { part: s + 'Toe' };
  return null;
}

/** Guess which model bone plays each canonical role. Returns { map: {canonical: Object3D}, missing: [] } */
export function mapBones(root, override = {}) {
  const list = [], byName = new Map();
  const walk = (o, d) => { list.push([o, d]); if (o.name && !byName.has(o.name)) byName.set(o.name, o); o.children.forEach((c) => walk(c, d + 1)); };
  walk(root, 0);
  const isBone = list.some(([o]) => o.isBone);
  const map = {}, spine = [];
  for (const [o] of list) {
    if (!o.name || o.isMesh || (isBone && !o.isBone && !/bip|hips|pelvis/i.test(o.name))) continue;
    const c = classify(o.name);
    if (!c) continue;
    if (c.part === 'spineChain') spine.push(o);
    else if (c.finger) { if (c.n <= 3) map[c.side + c.finger + c.n] ??= o; }
    else map[c.part] ??= o; // walk is top-down, so the shallowest match wins
  }
  const under = (o, p) => { for (let q = o.parent; q; q = q.parent) if (q === p) return true; return false; };
  // keep only spine bones that actually lead from hips to head
  const chain = spine.filter((o) => (!map.hips || under(o, map.hips)) && (!map.head || under(map.head, o)));
  if (chain.length === 1) map.spine = chain[0];
  else if (chain.length === 2) { map.spine = chain[0]; map.upperChest = chain[1]; }
  else if (chain.length >= 3) { map.spine = chain[0]; map.chest = chain[1]; map.upperChest = chain[chain.length - 1]; }
  if (!map.hips && map.lUpperLeg) map.hips = map.lUpperLeg.parent;
  for (const [k, n] of Object.entries(override)) { if (n === null) delete map[k]; else if (byName.has(n)) map[k] = byName.get(n); }
  return { map, missing: REQUIRED.filter((b) => !map[b]), nodes: list.map(([o]) => o).filter((o) => o.name && !o.isMesh) };
}
