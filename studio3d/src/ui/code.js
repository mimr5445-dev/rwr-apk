import { h, btn, sheet, fill, toast, seg, pickFiles } from './dom.js';
import { saveFile } from '../lib/store.js';
import { evaluate, read, write, text } from '../film/script.js';
import { guide, EXAMPLE } from '../film/guide.js';
import { keep } from './studio.js';
import { safe } from './dialogs.js';
import { nScenes } from '../lib/util.js';

let live = null, draft = ''; // what was in the box stays there until the app is closed
const plain = (x) => JSON.parse(JSON.stringify(x));
export async function copy(s) { try { await navigator.clipboard.writeText(s); return true; } catch { const a = h('textarea', { value: s, style: { position: 'fixed', opacity: 0 } }); a.value = s; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } a.remove(); return ok; } }

/** The film on stage as a script. The scene on stage is written with heights above the ground; the others keep absolute heights where they have them. */
export function script(S, one) { return write(S.movie, { only: one ? S.si : null, at: S.si, ground: S.film.ground }); }

/** text of a script -> film in the studio. Returns the report. */
export async function run(S, code, { add = false, dry = false } = {}) {
  let data; try { data = await evaluate(code); } catch (e) { return { errors: [{ path: '', m: e.message }], notes: [] }; }
  const r = read(data, S.lib, await S.stage.sky.list()); if (!r.movie || dry) return r;
  await S.saveNow(); const M = S.movie;
  if (add) { await keep(M.id, plain(M)); const n = M.scenes.length; S.edit(() => { M.scenes.push(...r.movie.scenes.map((p) => ({ ...p, aspect: M.scenes[0].aspect }))); if (M.scenes[0].name === M.name) M.scenes[0].name = 'المشهد 1'; }, { level: 'none', ui: false }); await S.scene(n); }
  else { const m = { ...r.movie, code: true }; if (M.code && M.name === m.name) { await keep(M.id, plain(M)); m.id = M.id; r.replaced = true; } await S.open(m); }
  S.saveSoon(); return r;
}

export function openCode(S, given) {
  if (live?.box.isConnected) { if (given) live.set(given); return; } S.pause(); let add = false;
  const box = h('textarea', { spellcheck: false, autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'الكود', placeholder: 'الصق كود المشهد أو الفيلم هنا، أو افتح ملفاً' }), rep = h('div'); box.value = draft; box.addEventListener('input', () => { draft = box.value; fill(rep); });
  const set = (v) => { box.value = draft = v; box.scrollTop = 0; fill(rep); };
  const report = (r) => { const bad = r.errors.length, line = (x) => h('li', {}, x.path && h('code', {}, x.path), x.path && ' ', x.m), words = () => ['The app reported these problems in your film code. Fix all of them and send the complete film again.', '', ...r.errors.map((x) => `ERROR ${x.path}: ${x.m}`), ...r.notes.map((x) => `NOTE ${x.path}: ${x.m}`)].join('\n');
    fill(rep, h('div.rep' + (bad ? '.bad' : ''), { role: 'status' }, h('b', {}, bad ? `لم يُبنَ الفيلم. عدد الأخطاء ${r.errors.length}` : `الكود سليم. ${nScenes(r.movie.scenes.length)}`), h('ul', {}, r.errors.map(line), r.notes.map(line)), (bad || r.notes.length > 0) && btn('نسخ التقرير لإرساله إلى النموذج', async () => toast((await copy(words())) ? 'نُسخ التقرير' : 'تعذر النسخ', false), { ic: 'copy', cls: 'sm' }))); rep.scrollIntoView({ block: 'nearest' }); };
  let busy = false; const go = (dry) => async () => {
    if (busy) return; if (!box.value.trim()) return toast('الصق الكود أولاً أو افتح ملفاً.', true); busy = true; bRun.disabled = bTry.disabled = true;
    try { if (dry) return report(await run(S, box.value, { dry })); const r = await run(S, box.value, { add }); if (!r.movie) return report(r); s.close(); const n = r.movie.scenes.length; toast(`بُني الفيلم: ${nScenes(n)}${r.notes.length ? `، مع ${r.notes.length} ملاحظة` : ''}${r.replaced ? '. النسخة السابقة محفوظة في «أفلامي»' : ''}`); if (!add) { await S.playAll(); } else await S.play(); }
    catch (e) { console.error(e); toast('تعذر بناء الفيلم: ' + (e.message || e), true); } finally { busy = false; bRun.disabled = bTry.disabled = false; }
  };
  const bRun = btn('تشغيل وبناء', go(false), { ic: 'play', cls: 'pri' }), bTry = btn('فحص فقط', go(true), { ic: 'check' });
  const open = async (f) => { if (!f) return; if (f.size > 40e6) return toast('الملف كبير جداً.', true); const t = await f.text(); if (t.includes('\u0000')) return toast('هذا ليس ملف كود.', true); set(t); };
  const out = (one) => { const mine = [...new Set(S.movie.scenes.flatMap((p) => [...p.actors.flatMap((a) => [a.asset, a.weapon]), p.ambience, p.music]))].filter((x) => x && (S.lib.item(x) || S.lib.sounds.get(x)) && !(S.lib.item(x) || S.lib.sounds.get(x)).builtin); if (mine.length) toast('في الفيلم ملفات استوردتها أنت، ولن تكون موجودة على جهاز آخر إلا إن استُوردت فيه.', true); return text(script(S, one)); };
  const save = (one) => async () => { try { const n = `${safe(one ? S.p.name : S.movie.name)}.json`; await saveFile(n, new Blob([out(one)], { type: 'application/json' })); toast('حُفظ ' + n + (window.StudioHost ? ' في التنزيلات، مجلد ScenarioStudio' : '')); } catch (e) { toast(e.message || 'تعذر الحفظ', true); } };
  const manual = async () => guide(S.lib, await S.stage.sky.list()), many = S.movie.scenes.length > 1, wrap = h('div.code', {},
    h('div.src', {}, h('div.bar', {}, btn('فتح ملف', async () => open((await pickFiles('', false))[0]), { ic: 'up', cls: 'sm' }), btn('لصق', async () => { try { const t = await navigator.clipboard.readText(); if (t) set(t); else toast('الحافظة فارغة.', true); } catch { box.focus(); toast('اضغط مطولاً داخل المربع ثم اختر لصق.'); } }, { ic: 'copy', cls: 'sm' }), btn('مثال', () => set(text(EXAMPLE)), { ic: 'film', cls: 'sm' }), btn('كود الفيلم المفتوح', () => set(out(false)), { ic: 'code', cls: 'sm' }), btn('مسح', () => set(''), { ic: 'trash', cls: 'sm ghost' })), box, rep, seg([[false, 'فيلم جديد'], [true, 'أضف المشاهد إلى الفيلم المفتوح']], add, (v) => { add = v; })),
    h('div.help', {}, h('h3', {}, 'اجعل أي نموذج ذكاء مخرجاً'), h('ol', {}, h('li', {}, 'نزّل دليل المخرج وأرسله إلى أي نموذج ذكاء.'), h('li', {}, 'اطلب منه المشهد أو الفيلم بكلماتك.'), h('li', {}, 'الصق الكود الذي يرد به هنا أو افتح ملفه، ثم اضغط تشغيل.')), btn('تنزيل دليل المخرج', async () => { try { await saveFile('scenario-studio-director-guide.txt', new Blob([await manual()], { type: 'text/plain' })); toast('حُفظ الدليل' + (window.StudioHost ? ' في التنزيلات، مجلد ScenarioStudio' : '')); } catch (e) { toast(e.message || 'تعذر الحفظ', true); } }, { ic: 'save', cls: 'pri' }), btn('نسخ الدليل', async () => { const t = await manual(); toast((await copy(t)) ? 'نُسخ الدليل. الصقه في محادثة النموذج.' : 'تعذر النسخ. نزّل الملف بدلاً من ذلك.'); }, { ic: 'copy' }),
      h('h3', {}, 'تصدير ما في الاستوديو كوداً'), btn(many ? 'حفظ الفيلم كله' : 'حفظ الفيلم', save(false), { ic: 'save' }), many && btn('حفظ هذا المشهد', save(true), { ic: 'save' }), btn('نسخ الكود', async () => toast((await copy(out(false))) ? 'نُسخ الكود' : 'تعذر النسخ'), { ic: 'copy' })));
  wrap.addEventListener('dragover', (e) => e.preventDefault()); wrap.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); open(f); } });
  const s = sheet('الكود', wrap, { wide: true, foot: [bRun, bTry] }); live = { box, set }; if (given) set(given);
}
