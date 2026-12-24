// Talks to the installed app on an emulator over the WebView's DevTools socket.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
fs.mkdirSync('shots', { recursive: true });
export const pkg = 'com.aistudio.scenariostudio.rwxkmt', sleep = (ms) => new Promise((r) => setTimeout(r, ms)), T0 = Date.now();
export const say = (...a) => { const l = `${((Date.now() - T0) / 1000).toFixed(0)}s ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}`; console.log(l); fs.appendFileSync('shots/report.txt', l + '\n'); };
export const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
export const shot = (n) => { try { fs.writeFileSync(`shots/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 1 << 28 })); } catch (e) { say('screencap', e.message); } };
export const until = async (f, ms, step = 2000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(step)) { const r = await f().catch(() => null); if (r) return r; } return null; };

export async function connect() {
  const pid = sh(`adb shell pidof ${pkg}`); if (!pid) return null;
  sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((x) => x.type === 'page'); if (!page) return null;
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const wait = new Map(); let id = 0;
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') say('EXCEPTION', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') say('ERROR', m.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 300)); };
  const send = (method, params = {}, ms = 600000) => new Promise((ok, no) => { const i = ++id, t = setTimeout(() => { wait.delete(i); no(new Error('timeout ' + method)); }, ms); wait.set(i, (m) => { clearTimeout(t); ok(m); }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  const ev = async (expression, ms) => { const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, ms), r = m.result; if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r?.result?.value; };
  ev.gone = () => ws.readyState > 1; return ev;
}
export const click = (ev, t) => ev(`(()=>{const b=[...document.querySelectorAll('button')].reverse().find(b=>b.offsetParent&&(b.textContent.trim()===${JSON.stringify(t)}||b.title===${JSON.stringify(t)}));b?.click();return !!b})()`);
/** Opens the app and waits for the studio. */
export async function open() {
  const ev = await until(connect, 90000); if (!ev) { shot('0-no-page'); say('no web page'); process.exit(1); }
  const ready = await until(() => ev(`!!window.studio && !document.getElementById('boot')`, 60000), 480000);
  say('ready', !!ready, await ev(`document.getElementById('boot-note')?.textContent||''`).catch(() => '')); return ready ? ev : null;
}
