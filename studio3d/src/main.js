import './ui/style.css';
import { Library } from './film/assets.js';
import { Studio } from './ui/studio.js';
import { starter } from './ui/dialogs.js';
import { loadPhysics } from './phys/phys.js';
import { db } from './lib/store.js';
import { greet } from './ui/settings.js';
import { openCode } from './ui/code.js';

const $ = (i) => document.getElementById(i), step = (t, k) => { const n = $('boot-note'); if (n) { n.textContent = t; $('boot-bar').style.width = k * 100 + '%'; } };
async function boot() {
  const t = document.createElement('canvas').getContext('webgl2'); if (!t) throw new Error('هذا الجهاز لا يدعم WebGL 2 المطلوب للعرض ثلاثي الأبعاد. حدّث Android System WebView.'); t.getExtension('WEBGL_lose_context')?.loseContext();
  const lib = new Library(); step('تحميل المكتبة', 0.1); await lib.load(); step('تحميل محرك الفيزياء', 0.3); await loadPhysics(); step('تحميل الحركات', 0.45); await lib.loadMotions(); step('بناء المشهد', 0.7); await document.fonts?.ready;
  const S = new Studio($('app'), lib); window.studio = S; const last = await db.get('projects', 'last').catch(() => null), rec = last && (await db.get('projects', last.ref).catch(() => null)); let p = rec?.film || rec?.p || starter();
  try { await S.open(p); } catch (e) { if (!rec) throw e; console.error(e); await S.open(starter()); } step('', 1); $('boot').remove(); window.StudioHost?.ready?.(); greet(S).catch((e) => console.warn(e));
  // film code sent to the app from a chat or the file manager
  const shared = (window.onShared = () => { const t = window.StudioHost?.takeShared?.(); if (t) openCode(S, t); }); shared();
}
/** Android's back button: close the topmost panel, else clear the selection. Returns false when nothing is left to close. */
window.studioBack = () => {
  const S = window.studio, top = [...document.querySelectorAll('.veil,.full')].pop(); if (!S) return false;
  if (top) { [...top.querySelectorAll('button')].find((b) => ['إغلاق', 'إلغاء'].includes((b.getAttribute('aria-label') || b.title || b.textContent).trim()))?.click(); return true; }
  if (S.wide) { S.full(false); return true; } if (S.pilot.on) { S.pilot.stop(); return true; } if (S.mode) { S.endMode(); return true; } if (S.sel) { S.select(null); return true; } return false;
};
boot().catch((e) => { console.error(e); step(e.message || String(e), 0); });
