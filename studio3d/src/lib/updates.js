/** Releases of the app, read from GitHub, and the state of the update that is running. The Android side is Updater.kt. */
import { h } from '../ui/dom.js';
const API = 'https://api.github.com/repos/mimr5445-dev/rwr-apk/releases?per_page=100';
/** Builds up to this one were signed with throw-away keys: nothing can be installed over them. */
export const LAST_UNSIGNED = 14;
const SECTIONS = { 'الإضافات': 'new', 'الميزات': 'feat', 'التحسينات': 'feat', 'الإصلاحات': 'fix', 'تفاصيل أخرى': 'etc' };
const bundled = Object.fromEntries(Object.entries(import.meta.glob('../../../release-notes/*.md', { eager: true, query: '?raw', import: 'default' })).map(([f, t]) => [f.split('/').pop().slice(0, -3), t]));
const mem = { get: (k) => { try { return JSON.parse(localStorage.getItem('app.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('app.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

/** "### heading" and "- item" lines of the known sections. */
export function sections(md) {
  const out = []; let s = null;
  for (const l of (md || '').split(/\r?\n/)) { const t = /^#{1,6}\s+(.+?)\s*$/.exec(l), i = /^\s*[-*]\s+(.+)$/.exec(l); if (t) { s = SECTIONS[t[1]] ? { title: t[1], kind: SECTIONS[t[1]], items: [] } : null; if (s) out.push(s); } else if (i && s) s.items.push(i[1].replace(/\*\*|`/g, '')); }
  return out.filter((x) => x.items.length);
}
const file = (a) => ({ name: a.name, url: a.browser_download_url, size: a.size, sha256: /^sha256:([0-9a-f]{64})$/.exec(a.digest || '')?.[1] });
function read(list) {
  const out = [];
  for (const r of list) {
    if (r.draft || r.prerelease) continue; const t = /^v([\d.]+)-build\.(\d+)/.exec(r.tag_name), apk = r.assets.find((a) => a.name.endsWith('.apk')); if (!t || !apk) continue;
    const own = sections(r.body), patches = {}, back = {}; for (const a of r.assets) { const p = /^(update|return)-(\d+)-to-(\d+)\.patch$/.exec(a.name); if (p) (p[1] === 'update' ? (patches[p[2]] = file(a)) : (back[p[3]] = file(a))); }
    out.push({ tag: r.tag_name, version: t[1], code: +t[2], at: r.published_at, page: r.html_url, apk: file(apk), patches, back, notes: own.length ? own : sections(bundled[t[1]]) });
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

class Updates {
  host = window.StudioHost?.update ? window.StudioHost : null;
  list = read(mem.get('releases') || []); error = null; loading = false; job = null; #subs = new Set(); #wanted = null; #got = null;
  constructor() {
    window.onAppUpdate = (e) => this.#event(e); window.onAppReleases = (t) => this.#got?.(t);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.#wanted && this.info.canInstall) { const w = this.#wanted; this.#wanted = null; mem.set('wanted', null); this.start(w.r, w.save); } });
  }
  get info() { return this.host ? JSON.parse(this.host.appInfo()) : { code: 0, name: '', canInstall: false }; }
  get auto() { return mem.get('auto') !== false; } set auto(v) { mem.set('auto', v); }
  get newest() { const i = this.info, c = Math.max(i.code, i.installed || 0); return c ? this.list.reduce((m, r) => (r.code > (m?.code ?? c) ? r : m), null) : null; }
  on(f) { this.#subs.add(f); return () => this.#subs.delete(f); }
  tell(what) { for (const f of this.#subs) f(what); }

  /** The list as a file of the newest release, read by Android; null when it cannot be had. */
  #file() { return this.host?.fetchReleases ? new Promise((ok) => { const t = setTimeout(() => ok(null), 35000); this.#got = (s) => { clearTimeout(t); try { const l = JSON.parse(s); ok(Array.isArray(l) && l.length ? l : null); } catch { ok(null); } }; this.host.fetchReleases(); }) : null; }
  async #api() {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? 'طلبات كثيرة على الخادم. أعد المحاولة بعد قليل.' : `الخادم رد بالرمز ${r.status}.`);
    return r.json();
  }
  async check() {
    if (this.loading) return; this.loading = true; this.error = null; this.tell('list');
    try {
      const raw = ((await this.#file()) || (await this.#api())).map(({ tag_name, draft, prerelease, body, published_at, html_url, assets }) => ({ tag_name, draft, prerelease, body, published_at, html_url, assets: assets.map(({ name, size, digest, browser_download_url }) => ({ name, size, digest, browser_download_url })) }));
      this.list = read(raw); mem.set('releases', raw); mem.set('checked', Date.now());
    } catch (e) { this.error = e.name === 'TypeError' || e.name === 'TimeoutError' ? 'لا يوجد اتصال بالإنترنت.' : e.message; }
    this.loading = false; this.tell('list');
  }
  /** Quiet look at most every six hours. */
  async checkSoon() { if (this.host && this.auto && navigator.onLine && Date.now() - (mem.get('checked') || 0) > 6 * 3600e3) await this.check(); return this.auto ? this.newest : null; }
  /** The first start after an update. */
  justUpdated() { const { code, name } = this.info, was = mem.get('code'); if (code) mem.set('code', code); return was && code > was ? name : null; }

  /** The earlier release in use inside the installed app, if any. */
  get visiting() { const i = this.info; return !!i.installed && i.installed !== i.code; }
  /** What pressing the button of a release would fetch. here: it opens inside the installed app instead of being installed. */
  plan(r) {
    const { code: c, installed: n = c, canOpen } = this.info; if (this.host && canOpen && r.code === n && c !== n) return { over: false, here: true, patch: false, file: null };
    if (this.host && canOpen && r.code < n && r.code !== c && r.code > LAST_UNSIGNED) { const patch = r.code > c ? r.patches[c] : this.list.find((x) => x.code === n)?.back[r.code]; return { over: false, here: true, patch: !!patch, file: patch || r.apk }; }
    const over = !!this.host && c > LAST_UNSIGNED && r.code > c, patch = over && r.patches[c]; return { over, here: false, patch: !!patch, file: patch || r.apk };
  }
  get running() { return this.job && !['error', 'cancelled', 'saved', 'opened', 'permission'].includes(this.job.state); }
  start(r, save) {
    if (this.running) return; const p = this.plan(r); if (save) { p.over = p.patch = p.here = false; p.file = r.apk; } if (p.here && !p.file) { this.job = { r, here: true, state: 'prepare', done: 1, total: 1 }; this.tell('job'); this.host.openInstalled(); return; }
    this.job = { r, save: !p.over && !p.here, here: p.here, patch: p.patch, state: 'download', done: 0, total: p.file.size }; this.tell('job');
    const { url, size, sha256 } = p.file; if (!sha256) { this.#event({ state: 'error', kind: 'damaged' }); return; }
    if (p.over || p.here) this.host[p.here ? 'openVersion' : 'update'](JSON.stringify({ url, size, sha256, patch: p.patch, apkSha256: r.apk.sha256 }));
    else this.host.saveApk(JSON.stringify({ url, size, sha256, name: `scenario-studio-v${r.version}-build.${r.code}.apk` }));
  }
  cancel() { this.host.cancelUpdate(); }
  /** Android 11+ closes the app when the owner allows it to install, so remember what was asked for. */
  allow() { this.#wanted = this.job; mem.set('wanted', { tag: this.job.r.tag, at: Date.now() }); this.host.allowUpdates(); }
  /** After such a restart: the release to go on with. */
  resume() { const w = mem.get('wanted'); mem.set('wanted', null); return w && Date.now() - w.at < 600e3 && this.info.canInstall ? this.list.find((r) => r.tag === w.tag && r.code > this.info.code) : null; }
  #event(e) { if (!this.job) return; const was = this.job.state; Object.assign(this.job, e); if (e.state === 'prepare') this.job.done = this.job.total; this.tell(was === e.state ? 'progress' : 'job'); }
}
export const updates = new Updates();

export const mb = (n) => { const m = n / 1e6; return h('span.ltr', {}, m < 0.1 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${m < 10 ? m.toFixed(1) : Math.round(m)} MB`); };
