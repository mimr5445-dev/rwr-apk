import { h, btn, sheet, check, fill, toast, icon, ask } from './dom.js';
import { updates as U, LAST_UNSIGNED, mb } from '../lib/updates.js';
import { openCredits } from './dialogs.js';

const day = (t) => new Date(t).toLocaleDateString('ar-u-nu-latn-ca-gregory', { day: 'numeric', month: 'long', year: 'numeric' });
const WHY = { network: 'انقطع الاتصال. ما نزل محفوظ، وسيكمل التنزيل من حيث توقف.', space: 'لا توجد مساحة كافية في الهاتف. أفرغ بعض المساحة ثم أعد المحاولة.', damaged: 'الملف الذي نزل غير سليم فلم يُثبّت. أعد المحاولة.', signature: 'رفض Android التثبيت لأن توقيع التطبيق المثبّت مختلف.', blocked: 'منع الهاتف التثبيت. تحقق من إعدادات الحماية.', install: 'لم يكتمل التثبيت. أعد المحاولة.' };

/** The green tube. */
function tube() {
  const bar = h('i'), pc = h('b.ltr'), note = h('span'), size = h('span.ltr'), el = h('div.tube', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, bar, pc);
  return { el: h('div.dl', {}, el, h('div.dl-t', {}, note, size)), set(j) {
    const k = j.total ? j.done / j.total : 0, p = Math.floor(k * 100); bar.style.width = k * 100 + '%'; pc.textContent = p + '%'; el.setAttribute('aria-valuenow', p); el.classList.toggle('work', j.state === 'prepare' || j.state === 'install');
    note.textContent = { download: 'جارٍ التنزيل', waiting: 'انقطع الاتصال، تُعاد المحاولة', prepare: j.here ? 'اكتمل التنزيل، يُفتح الإصدار' : j.save ? 'اكتمل التنزيل، يُحفظ الملف' : 'اكتمل التنزيل، يُجهّز التحديث', install: 'أكّد التثبيت في نافذة Android' }[j.state] || ''; size.textContent = `${(j.done / 1e6).toFixed(1)} / ${(j.total / 1e6).toFixed(1)} MB`;
  } };
}

export function openSettings(S) {
  const now = h('div.now'), list = h('div.rels'), me = U.info; let live = null; const open = new Set();
  const go = async (r, save) => { await S.saveNow(); U.start(r, save); };
  const visit = async (r) => { if (r.code < me.installed && !(await ask('الرجوع إلى إصدار سابق', `سيعمل الاستوديو بالإصدار ${r.version} داخل التطبيق نفسه، بلا حذف شيء. أفلامك باقية، لكن الأفلام متعددة المشاهد والمبنية بالكود لا يعرضها إصدار أقدم من 2.2.0. تعود إلى الإصدار الحالي من هذه الصفحة متى شئت.`, 'ارجع إليه'))) return; go(r); };
  const action = (r) => {
    const j = U.job?.r.tag === r.tag ? U.job : null, p = U.plan(r), newer = me.code && r.code > me.code;
    if (j && U.running) { live = tube(); live.set(j); return h('div.act', {}, live.el, ['download', 'waiting'].includes(j.state) && btn('إيقاف', () => U.cancel(), { cls: 'sm' })); }
    const msg = j?.state === 'permission' ? h('p.warn', {}, 'يحتاج Android إلى إذنك مرة واحدة ليثبّت التطبيق تحديثاته.', btn('السماح', () => U.allow(), { cls: 'sm pri' })) : j?.state === 'error' ? h('p.warn', { role: 'alert' }, WHY[j.kind] || WHY.install) : j?.state === 'saved' ? h('p.good', {}, 'حُفظ في ', h('span.ltr', {}, j.where)) : j?.state === 'cancelled' ? h('p.mu', {}, 'توقف التحديث. يمكنك المتابعة لاحقاً.') : null;
    if (!U.host) return h('div.act', {}, h('a.btn', { href: r.apk.url }, icon('save'), h('span', {}, 'تنزيل')), h('span.mu', {}, mb(r.apk.size)));
    const busy = U.running, main = p.here ? btn(r.code === me.installed ? 'العودة إلى الإصدار المثبّت' : 'الرجوع إلى هذا الإصدار', () => visit(r), { ic: 'undo', cls: r.code === me.installed ? 'gn' : '', disabled: busy }) : p.over ? btn('تحديث', () => go(r), { ic: 'save', cls: 'gn', disabled: busy }) : btn('تنزيل', () => go(r, true), { ic: 'save', disabled: busy });
    const size = !p.file ? h('span.mu', {}, 'بلا تنزيل') : p.patch ? h('span', {}, p.here ? 'حجم التنزيل ' : 'حجم التحديث ', h('b', {}, mb(p.file.size)), h('span.mu', {}, ' (التطبيق كاملاً ', mb(r.apk.size), ')')) : h('span', {}, 'الحجم ', h('b', {}, mb(r.apk.size)));
    const hint = r.code === me.code || p.here ? null : r.code <= LAST_UNSIGNED && !newer ? 'توقيع قديم. لا يُثبّت إلا بعد حذف التطبيق الحالي.' : !newer ? 'إصدار أقدم. لا يُثبّت إلا بعد حذف التطبيق الحالي.' : null;
    return h('div.act', {}, msg, h('div.get', {}, main, size), hint && h('p.mu', {}, hint));
  };
  const card = (r, i) => {
    const mine = r.code === me.code, neu = me.code && r.code > me.code, d = h('details.rel' + (neu ? '.neu' : ''), { open: open.has(r.tag) || i === 0 || mine || U.job?.r.tag === r.tag, ontoggle: () => (d.open ? open.add(r.tag) : open.delete(r.tag)) },
      h('summary', {}, icon('down'), h('strong', {}, 'الإصدار ', h('span.ltr', {}, r.version)), mine && h('em', {}, U.visiting ? 'يعمل الآن' : 'المثبّت الآن'), neu && h('em.gn', {}, 'جديد'), h('span.sp'), h('span.mu', {}, day(r.at), ' · بناء ', r.code)),
      action(r), r.notes.map((s) => h('section.' + s.kind, {}, h('h3', {}, s.title), h('ul', {}, s.items.map((t) => h('li', { dir: 'auto' }, t)))))); return d;
  };
  const draw = () => {
    live = null; const n = U.newest;
    fill(now, h('div', {}, h('strong', {}, U.host ? U.visiting ? ['يعمل الآن الإصدار ', h('span.ltr', {}, me.name), '، والمثبّت ', h('span.ltr', {}, me.installedName)] : ['الإصدار المثبّت ', h('span.ltr', {}, me.name)] : 'إصدارات التطبيق'), h('div.mu', { 'aria-live': 'polite' }, U.loading ? 'جارٍ البحث عن تحديثات' : U.error || (n ? ['يتوفر الإصدار ', h('span.ltr', {}, n.version)] : U.host && U.list.length ? 'لديك أحدث إصدار' : ''))), btn('المصادر والحقوق', () => openCredits(S), { ic: 'info', cls: 'sm ghost' }), btn('بحث عن تحديث', () => U.check(), { cls: 'sm', disabled: U.loading }));
    fill(list, U.list.length ? U.list.map(card) : h('p.mu', {}, U.loading ? 'جارٍ تحميل قائمة الإصدارات' : 'لم تُحمّل قائمة الإصدارات بعد. تحقق من الاتصال ثم اضغط «بحث عن تحديث».'));
  };
  const off = U.on((w) => { if (w === 'progress' && live) live.set(U.job); else draw(); });
  sheet('الإعدادات والتحديثات', [now, U.host && check('تنبيهي عند صدور إصدار جديد', U.auto, (v) => { U.auto = v; }), list], { wide: true, onclose: () => { off(); S.topBar(); } });
  draw(); U.check();
}

/** After the studio is open: say that an update was installed, or that one is available. */
export async function greet(S) {
  const v = U.justUpdated(); if (v) toast(`تم التحديث إلى الإصدار ${v}`);
  const w = U.resume(); if (w) { openSettings(S); U.start(w); return; }
  const n = await U.checkSoon(); if (n) { S.topBar(); toast(`يتوفر الإصدار ${n.version}. افتح الإعدادات لتنزيله.`); }
}
