import { h, btn, sheet, fill, field, toast, ask, select, slider } from './dom.js';
import { newProject } from '../film/film.js';
import { PASSAGES } from '../film/export.js';
import { uid, fmtTime } from '../lib/util.js';

/** The scenes of the film in order: add, copy, move, join, play them all. */
export function openScenes(S) {
  S.pause(); const M = () => S.movie, box = h('div'), busy = (f) => async (e) => { e?.stopPropagation?.(); if (S.loading) return; await f(); draw(); };
  const change = (f) => S.edit(f, { level: 'none', ui: false }), names = () => { const m = M(); if (m.scenes.length > 1 && m.scenes[0].name === m.name) m.scenes[0].name = 'المشهد 1'; };
  const put = async (p, i) => { change(() => { M().scenes.splice(i, 0, p); names(); }); await S.scene(i); };
  const move = (i, d) => busy(async () => { const cur = S.p; change((_, L = M().scenes) => { [L[i], L[i + d]] = [L[i + d], L[i]]; S.si = L.indexOf(cur); }); S.links(); S.topBar(); });
  const row = (p, i) => { const n = M().scenes.length, on = i === S.si; return h('div.scn' + (on ? '.on' : ''), { onclick: busy(async () => { if (!on) await S.scene(i); s.close(); }) }, h('i', {}, i + 1), h('b', {}, p.name), i > 0 && h('select', { 'aria-label': 'الانتقال من المشهد السابق', onclick: (e) => e.stopPropagation(), onchange: (e) => { change(() => { const t = e.target.value; if (t === 'cut') delete p.passage; else p.passage = { dur: 1, ...p.passage, type: t }; }); draw(); } }, Object.entries(PASSAGES).map(([k, t]) => h('option', { value: k, selected: (p.passage?.type || 'cut') === k }, t))), h('time', {}, fmtTime(S.length(p)).slice(0, 7)),
    btn('', move(i, -1), { ic: 'up', cls: 'ghost', title: 'تقديم المشهد', disabled: i === 0 }), btn('', move(i, 1), { ic: 'down', cls: 'ghost', title: 'تأخير المشهد', disabled: i === n - 1 }), btn('', busy(() => put({ ...JSON.parse(JSON.stringify(p)), id: uid('film_'), name: p.name + ' (نسخة)' }, i + 1)), { ic: 'copy', cls: 'ghost', title: 'نسخ المشهد' }),
    btn('', busy(async () => { if (n === 1) return toast('الفيلم يحتاج مشهداً واحداً على الأقل.', true); if (!(await ask('حذف المشهد', `حذف «${p.name}» بكل ما فيه؟`, 'حذف', true))) return; change(() => { M().scenes.splice(i, 1); if (i < S.si) S.si--; }); if (on) await S.scene(Math.min(i, M().scenes.length - 1)); else { S.links(); S.topBar(); } }), { ic: 'trash', cls: 'ghost', title: 'حذف المشهد' })); };
  const draw = () => {
    const m = M(), tunes = [...S.lib.sounds.values()].filter((x) => x.category === 'imported' || x.category === 'ambience');
    fill(box, field('اسم الفيلم', m.name, (v) => { change(() => { m.name = v || 'فيلم'; if (m.scenes.length === 1) m.scenes[0].name = m.name; }); S.topBar(); }), h('div', { style: { margin: '8px 0' } }, m.scenes.map(row)),
      h('p.mu', {}, `مدة الفيلم ${fmtTime(S.total).slice(0, 5)}`), h('div.grid2', {}, select('موسيقى الفيلم كله', [['', 'بلا موسيقى'], ...tunes.map((x) => [x.id, x.name])], m.music || '', (v) => { change(() => { if (v) m.music = v; else delete m.music; }); draw(); }), m.music && slider('مستوى الموسيقى', { min: 0, max: 1.5, step: 0.05, value: m.musicGain ?? 0.5, onchange: (v) => change(() => { m.musicGain = v; }) })));
  };
  const blank = () => { const p = newProject(), c = S.p; p.name = `المشهد ${M().scenes.length + 1}`; p.place = { ...c.place }; p.sky = { ...c.sky }; p.ambience = c.ambience; p.ambienceGain = c.ambienceGain; p.aspect = c.aspect; return p; };
  const s = sheet('مشاهد الفيلم', box, { wide: true, foot: [btn('تشغيل الفيلم كله', () => { s.close(); S.playAll().catch((e) => toast(e.message, true)); }, { ic: 'play', cls: 'pri' }), btn('مشهد جديد', busy(() => put(blank(), M().scenes.length)), { ic: 'add' })] }); draw();
}
