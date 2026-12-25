// Installs the previous release, updates it from inside the app through the small update, then goes back and forward again.
//   node update-test.mjs <folder with the old APK> <release.json of the new one> <new build number> <release.json of the old one>
import fs from 'node:fs';
import { pkg, sleep, say, sh, shot, until, open, connect, click } from './smoke.device.mjs';
const [dir, json, want, before0] = process.argv.slice(2), rel = JSON.parse(fs.readFileSync(json)), prev = JSON.parse(fs.readFileSync(before0)), fail = (m) => { say('FAILED', m); shot('failed'); fs.writeFileSync('shots/logcat.txt', sh('adb logcat -d -s ScenarioStudio:V AndroidRuntime:E PackageInstaller:V PackageInstallerSession:V | tail -n 200')); process.exit(1); };
process.on('uncaughtException', (e) => fail(String(e?.stack || e).slice(0, 400)));
const code = () => /versionCode=(\d+)/.exec(sh(`adb shell dumpsys package ${pkg}`))?.[1], start = () => sh(`adb shell am start -W -n ${pkg}/com.example.StudioActivity`);
say('install', sh(`adb install -r ${dir}/${fs.readdirSync(dir).find((f) => f.endsWith('.apk'))}`)); const old = code(); say('installed build', old);
sh('adb shell settings put secure immersive_mode_confirmations confirmed'); sh('adb shell settings put global hide_error_dialogs 1'); sh('adb logcat -c'); start();
let ev = await open(); if (!ev) fail('the previous release does not start');
await ev(`studio.edit(p=>{(studio.movie||p).name='يبقى بعد التحديث';p.duration=17},{level:'none'});studio.saveNow()`);
const list = JSON.stringify(JSON.stringify([{ ...rel, prerelease: false }, prev])), pid = () => sh(`adb shell pidof ${pkg}`), shotOnce = new Set();
/** Taps a control of Android itself by its text, as the owner would. */
const nodes = () => { sh('adb shell rm -f /sdcard/ui.xml'); sh('adb shell uiautomator dump /sdcard/ui.xml'); return [...sh('adb shell cat /sdcard/ui.xml').matchAll(/<node [^>]*>/g)].map((m) => ({ text: /text="([^"]*)"/.exec(m[0])?.[1] || '', at: /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0])?.slice(1).map(Number) })); };
const press = ({ at: [x1, y1, x2, y2] }) => sh(`adb shell input tap ${(x1 + x2) >> 1} ${(y1 + y2) >> 1}`);
/** The slow emulator reports its own home screen as frozen, and that message covers everything else. */
const clear = async () => { for (let i = 0; i < 6; i++) { const N = nodes(), about = N.find((n) => /responding|keeps stopping/.test(n.text)), b = about && N.find((n) => n.at && /^(Close app|Wait|OK)$/.test(n.text)); if (!b) return N; say('dismissed', about.text); if (/Scenario/.test(about.text)) shot('app-frozen'); press(/Scenario/.test(about.text) ? N.find((n) => n.text === 'Wait') || b : b); await sleep(2500); } return nodes(); };
const tap = (re, ms = 60000) => until(async () => { const n = (await clear()).find((x) => x.at && re.test(x.text)); if (!n) return null; shot('tap-' + (shotOnce.add(re), shotOnce.size)); press(n); return n.text; }, ms, 1500);
/** The release is not public yet, so the page is given the list it will get once it is. */
const page = async () => {
  await ev(`(()=>{const f=window.fetch;window.fetch=(u,o)=>String(u).startsWith('https://api.github.com/')?Promise.resolve(new Response(${list})):f(u,o);const g=window.onAppReleases;if(g)window.onAppReleases=()=>g(${list});window.__s=[];const e0=window.onAppUpdate;window.onAppUpdate=e=>{const l=__s.at(-1);if(l?.state===e.state)Object.assign(l,e);else __s.push({...e});e0(e)}})()`);
  if (!(await ev(`!!document.querySelector('.rel')`))) await click(ev, 'الإعدادات والتحديثات'); await sleep(4000);
};
const steps = () => ev(`JSON.stringify(__s)`, 20000);
await clear(); await page(); shot('1-available'); say('page', await ev(`document.querySelector('.rel').innerText.replace(/\\s+/g,' ').slice(0,300)`));
if (!(await click(ev, 'تحديث'))) fail('no update button');
if (!(await until(async () => /"permission"/.test(await steps()), 60000, 1000))) fail('permission was not asked for: ' + (await steps()));
const before = pid(); shot('2-permission'); await click(ev, 'السماح'); say('allowed', (await tap(/^Allow from this source$/, 120000)) || fail('the permission switch was not found')); await sleep(3000); shot('3-allowed'); sh('adb shell input keyevent 4'); await sleep(3000);
if (pid() !== before) { say('Android restarted the app'); start(); ev = await open(); if (!ev) fail('the app does not start again'); await page(); }
await sleep(3000); if (!(await ev(`__s.length>0&&__s.at(-1).state!=='permission'||!!document.querySelector('.tube')`))) { say('asking again'); await click(ev, 'تحديث'); }
const asked = await until(async () => { const s = await steps(); if (/"error"/.test(s)) fail(s); return (/"install"/.test(s) || (await ev(`/أكّد التثبيت/.test(document.body.innerText)`))) && s; }, 300000, 500); say('steps', asked || (await steps())); shot('4-asked'); if (!asked) fail('the installer was not reached');
say('question', (await tap(/^(Update|Install)$/i, 120000)) || fail('no question from Android'));
if (!(await until(async () => code() === String(want), 180000))) fail(`still build ${code()}`); say('updated', old, '->', code());
await sleep(4000); start(); const now = await open(); if (!now) fail('the updated app does not start'); await sleep(3000); shot('5-updated');
const name = await now(`(studio.movie||studio.p).name+' '+studio.p.duration`); say('project kept', name); say('info', await now(`StudioHost.appInfo()`)); if (name !== 'يبقى بعد التحديث 17') fail('the project was lost');
// Back to the release before, inside the app, and forward again from the updates page of that release.
const running = async (build) => { const e = await until(async () => { const x = await connect(); return x && JSON.parse(await x(`StudioHost.appInfo()`, 20000)).code === Number(build) && x; }, 300000); if (!e) fail(`build ${build} does not run`); const r = await open(); if (!r) fail(`build ${build} does not start`); await sleep(3000); return r; };
ev = now; await page(); await ev(`document.querySelectorAll('.rel').forEach(d=>d.open=true)`); await sleep(1000); shot('6-can-go-back'); say('offer', await ev(`[...document.querySelectorAll('.rel .act')].map(x=>x.innerText.replace(/\\s+/g,' ')).join(' | ')`));
if (!(await click(ev, 'الرجوع إلى هذا الإصدار'))) fail('no way back is offered'); await sleep(2000); await click(ev, 'ارجع إليه'); const went = await until(async () => { const s = await steps().catch(() => 'reopened'); return /"error"|"opened"|reopened|undefined/.test(s || 'undefined') && (s || 'reopened'); }, 60000, 300); say('went back', went); if (/"error"/.test(went || '')) fail(went);
ev = await running(old); shot('7-earlier'); say('earlier release runs', await ev(`StudioHost.appInfo()`), 'installed', code(), 'page is older', await ev(`!document.querySelector('[title="تشغيل وتصدير الكود"]')`), 'project', await ev(`(studio.movie||studio.p).name+' '+studio.p.duration`)); if ((await ev(`(studio.movie||studio.p).name+' '+studio.p.duration`)) !== name) fail('the project is missing in the earlier release');
await page(); if (!(await click(ev, 'العودة إلى الإصدار المثبّت')) && !(await click(ev, 'تحديث'))) fail('the earlier release offers no way forward');
ev = await running(want); shot('8-forward'); say('forward again', await ev(`StudioHost.appInfo()`), await ev(`(studio.movie||studio.p).name+' '+studio.p.duration`)); if ((await ev(`(studio.movie||studio.p).name+' '+studio.p.duration`)) !== name) fail('the project was lost on the way back');
say('OK');
process.exit(0);
