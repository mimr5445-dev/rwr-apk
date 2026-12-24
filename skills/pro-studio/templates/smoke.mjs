// Drives an app like a user, from a JSON scenario, over the DevTools protocol. No dependencies (Node 22+).
//   On Android:  node smoke.mjs smoke.json              (app already started, adb on PATH, debuggable build)
//   In Chrome:   WEB=http://127.0.0.1:9333 node smoke.mjs smoke.json
// Exits 1 when the app does not become ready, a step marked "required" fails, or the app dies. Results: shots/
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), WEB = process.env.WEB, OUT = process.env.OUT || 'shots', T0 = Date.now();
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/report.txt`, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => { const l = `${((Date.now() - T0) / 1000).toFixed(0)}s ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}`; console.log(l); fs.appendFileSync(`${OUT}/report.txt`, l + '\n'); };
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const until = async (f, ms, step = 1000) => { let e; for (const end = Date.now() + ms; Date.now() < end; await sleep(step)) { try { const r = await f(); if (r) return r; } catch (x) { e = x; } } if (e) say('last error', e.message.slice(0, 200)); return null; };

async function connect() {
  let base = WEB;
  if (!base) { const pid = sh(`adb shell pidof ${cfg.package}`); if (!pid) return null; sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`); base = 'http://127.0.0.1:9222'; }
  const page = (await (await fetch(base + '/json')).json()).find((x) => x.type === 'page'); if (!page) return null;
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('DevTools socket refused')); });
  const wait = new Map(); let id = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data), p = m.params;
    if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') say('EXCEPTION', (p.exceptionDetails.exception?.description || p.exceptionDetails.text).slice(0, 300));
    else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') say('CONSOLE', p.args.map((a) => a.value || a.description || '').join(' ').slice(0, 300));
  };
  const send = (method, params = {}, ms = 600000) => new Promise((ok, no) => { const i = ++id, t = setTimeout(() => { wait.delete(i); no(new Error('timeout ' + method)); }, ms); wait.set(i, (m) => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); return send;
}

const send = await until(connect, 90000); if (!send) { say('no web page to test'); process.exit(1); }
const ev = async (expression, ms) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, ms); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, WEB ? Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64') : execSync('adb exec-out screencap -p', { maxBuffer: 1 << 28 }));

const acts = {
  /** the visible button, link or tab with exactly this text, title or aria-label */
  click: async (label) => { if (!(await ev(`(()=>{const L=${JSON.stringify(label)},b=[...document.querySelectorAll('button,a,[role=button],[role=tab],label')].reverse().find(b=>b.getClientRects().length&&[b.textContent.trim(),b.title,b.getAttribute('aria-label')].includes(L));b?.click();return !!b})()`))) throw new Error('no visible control: ' + label); },
  eval: (js) => ev(js), wait: (s) => sleep(s * 1000), shot,
  until: async ({ js, timeout = 60 }) => (await until(() => ev(js), timeout * 1000)) ?? Promise.reject(new Error('never became true: ' + js.slice(0, 120))),
  expect: async (js) => { const v = await ev(js); if (!v) throw new Error('expected: ' + js.slice(0, 160)); return v; },
  back: async () => { if (WEB) await ev(cfg.back || 'history.back()'); else sh('adb shell input keyevent 4'); },
  adb: async (c) => (WEB ? 'skipped in the browser' : sh('adb ' + c)),
};

say('page', await ev(`(navigator.userAgent.match(/Chrome\\/[\\d.]+/)||[''])[0]+' '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio`));
const ready = await until(() => ev(cfg.ready, 60000), (cfg.readyTimeout || 480) * 1000); say('ready', !!ready); await shot('0-start'); if (!ready) process.exit(1);
let bad = 0;
for (const s of cfg.steps || []) {
  const t = Date.now(); let last;
  try { for (const a of s.do) { const [k, v] = Object.entries(a)[0]; if (!acts[k]) throw new Error('unknown action ' + k); const r = await acts[k](v); if (r !== undefined) last = r; } say('ok  ', s.name, last ?? '', `(${((Date.now() - t) / 1000).toFixed(1)}s)`); }
  catch (e) { if (s.required) bad++; say('FAIL', s.name, e.message.slice(0, 300)); await shot('fail-' + s.name.replace(/[^\p{L}\p{N}]+/gu, '-')).catch(() => {}); }
}
const alive = await ev(cfg.ready, 60000).catch(() => false); say('still running', !!alive, 'required failures', bad); process.exit(alive && !bad ? 0 : 1);
