// Drives the installed app over the WebView's DevTools socket. Fails only when the studio does not start or dies.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const pkg = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), T0 = Date.now();
const say = (...a) => { const l = `${((Date.now() - T0) / 1000).toFixed(0)}s ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}`; console.log(l); fs.appendFileSync('shots/report.txt', l + '\n'); };
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const shot = (n) => { try { fs.writeFileSync(`shots/${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 1 << 28 })); } catch (e) { say('screencap', e.message); } };
const until = async (f, ms, step = 2000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(step)) { const r = await f().catch(() => null); if (r) return r; } return null; };

async function connect() {
  const pid = sh(`adb shell pidof ${pkg}`); if (!pid) return null;
  sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((x) => x.type === 'page'); if (!page) return null;
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const wait = new Map(); let id = 0;
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') say('EXCEPTION', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') say('ERROR', m.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 300)); };
  const send = (method, params = {}, ms = 600000) => new Promise((ok, no) => { const i = ++id, t = setTimeout(() => { wait.delete(i); no(new Error('timeout ' + method)); }, ms); wait.set(i, (m) => { clearTimeout(t); ok(m); }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  return async (expression, ms) => { const m = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, ms), r = m.result; if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r?.result?.value; };
}

const ev = await until(connect, 90000); if (!ev) { shot('0-no-page'); say('no web page'); process.exit(1); }
say('page', await ev(`navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]+' '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio`));
const ready = await until(() => ev(`!!window.studio && !document.getElementById('boot')`, 60000), 480000);
say('ready', !!ready, await ev(`document.getElementById('boot-note')?.textContent||''`).catch(() => '')); shot('1-start'); if (!ready) process.exit(1);

const click = (t) => ev(`(()=>{const b=[...document.querySelectorAll('button')].reverse().find(b=>b.offsetParent&&(b.textContent.trim()===${JSON.stringify(t)}||b.title===${JSON.stringify(t)}));b?.click();return !!b})()`);
const step = async (n, f) => { const t = Date.now(); try { say(n, (await f()) ?? 'ok', `(${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { say(n, 'FAILED', e.message.slice(0, 300)); } };
await sleep(8000); shot('2-studio');
await step('gpu', () => ev(`(()=>{const g=studio.stage.renderer.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)})()`));
await step('video encoders', () => ev(`(async()=>{if(!window.VideoEncoder)return 'none';const o=[];for(const [w,h] of [[1280,720],[1920,1080]])for(const codec of ['avc1.640028','avc1.42001f','vp09.00.40.08','vp8'])o.push(w+' '+codec+' '+(await VideoEncoder.isConfigSupported({codec,width:w,height:h,bitrate:6e6,framerate:24}).then(r=>r.supported,()=>'err')));for(const codec of ['mp4a.40.2','opus'])o.push(codec+' '+(await AudioEncoder.isConfigSupported({codec,sampleRate:48000,numberOfChannels:2,bitrate:128000}).then(r=>r.supported,()=>'err')));return o.join(', ')})()`));
await step('explosion', async () => { await ev(`studio.setThrough(true);studio.seek(12.4)`); await sleep(15000); shot('3-explosion'); });
await step('library', async () => { const ok = await click('إضافة'); await sleep(5000); shot('4-library'); return ok; });
await step('back key closes the panel', async () => { sh('adb shell input keyevent 4'); await sleep(4000); return { open: await ev(`document.querySelectorAll('.veil,.full').length`), front: sh('adb shell dumpsys activity activities | grep -m1 topResumedActivity').includes(pkg) }; });
await step('globe', async () => { const ok = await click('الموقع'); await sleep(15000); shot('5-globe'); sh('adb shell input keyevent 4'); await sleep(3000); return ok; });
await step('lab', async () => { const ok = await click('المختبر'); await until(() => ev(`!!document.querySelector('.full.lab')`), 60000); await sleep(25000); shot('6-lab'); sh('adb shell input keyevent 4'); await sleep(3000); return { ok, stillOpen: await ev(`!!document.querySelector('.full.lab')`) }; });
await step('export', async () => {
  await ev(`new MutationObserver(()=>{const m=/(حُفظ الفيلم|توقف التصدير)[^\\n]{0,80}/.exec(document.body.textContent);if(m)window.__said??=m[0]}).observe(document.body,{childList:true,subtree:true,characterData:true})`);
  await ev(`studio.edit(p=>{p.duration=0.5},{level:'act'})`); await sleep(5000); await click('تصدير'); await sleep(2000);
  await ev(`(()=>{const s=document.querySelector('.sheet select');s.value=720;s.dispatchEvent(new Event('change'))})()`); await click('24 سينمائي'); await click('تصدير الفيديو');
  const done = await until(async () => { return ev(`window.__said`, 120000); }, 600000, 4000); shot('7-export');
  return `${done} ${sh('adb shell ls -l /sdcard/Movies/ScenarioStudio').replace(/\n/g, ' ')}`;
});
sh('adb shell "cp /sdcard/Movies/ScenarioStudio/*.mp4 /data/local/tmp/film.mp4"'); sh('adb pull /data/local/tmp/film.mp4 shots/film.mp4');
const alive = !!sh(`adb shell pidof ${pkg}`), page = await ev(`!!window.studio`, 60000).catch(() => false); say('alive', alive, page); process.exit(alive && page ? 0 : 1);
