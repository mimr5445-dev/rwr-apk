// Installs the previous release, updates it from inside the app through the small update, and checks the result.
//   node update-test.mjs <folder with the old APK> <release.json of the new one> <new build number>
import fs from 'node:fs';
import { pkg, sleep, say, sh, shot, until, open, click } from './smoke.device.mjs';
const [dir, json, want] = process.argv.slice(2), rel = JSON.parse(fs.readFileSync(json)), fail = (m) => { say('FAILED', m); shot('failed'); fs.writeFileSync('shots/logcat.txt', sh('adb logcat -d -s ScenarioStudio:V AndroidRuntime:E PackageInstaller:V PackageInstallerSession:V | tail -n 200')); process.exit(1); };
const code = () => /versionCode=(\d+)/.exec(sh(`adb shell dumpsys package ${pkg}`))?.[1], start = () => sh(`adb shell am start -W -n ${pkg}/com.example.StudioActivity`);
say('install', sh(`adb install -r ${dir}/${fs.readdirSync(dir).find((f) => f.endsWith('.apk'))}`)); const old = code(); say('installed build', old);
sh('adb shell settings put secure immersive_mode_confirmations confirmed'); sh(`adb shell appops set ${pkg} REQUEST_INSTALL_PACKAGES allow`); sh('adb logcat -c'); start();
const ev = await open(); if (!ev) fail('the previous release does not start');
await ev(`studio.edit(p=>{p.name='يبقى بعد التحديث'},{level:'none'});studio.saveNow()`);
// The release is not public yet, so give the page the list it will get once it is.
const list = [{ ...rel, prerelease: false }];
await ev(`(()=>{const f=window.fetch;window.fetch=(u,o)=>String(u).startsWith('https://api.github.com/')?Promise.resolve(new Response(${JSON.stringify(JSON.stringify(list))})):f(u,o);const g=window.onAppReleases;if(g)window.onAppReleases=()=>g(${JSON.stringify(JSON.stringify(list))})})()`);
await click(ev, 'الإعدادات والتحديثات'); await sleep(4000); shot('1-available'); say('page', await ev(`document.querySelector('.rel').innerText.replace(/\\s+/g,' ').slice(0,300)`));
await ev(`(()=>{window.__s=[];const f=window.onAppUpdate;window.onAppUpdate=e=>{const l=__s.at(-1);if(l?.state===e.state)Object.assign(l,e);else __s.push({...e});f(e)}})()`);
if (!(await click(ev, 'تحديث'))) fail('no update button');
const asked = await until(async () => { const s = await ev(`JSON.stringify(__s)`, 20000); if (/"error"/.test(s)) fail(s); return /"install"/.test(s) && s; }, 300000, 500); shot('2-asked'); say('steps', asked); if (!asked) fail('the installer was not reached');
// Android's own question, answered as the owner would.
const tap = await until(async () => { sh('adb shell uiautomator dump /sdcard/ui.xml'); const x = sh('adb shell cat /sdcard/ui.xml'), n = [...x.matchAll(/<node [^>]*>/g)].map((m) => m[0]).find((s) => /text="(Update|Install)"/i.test(s) && /clickable="true"/.test(s)), b = n && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (!b) return null; shot('3-question'); const [, a, c, d, e] = b.map(Number); sh(`adb shell input tap ${(a + d) >> 1} ${(c + e) >> 1}`); return n.slice(0, 200); }, 120000); if (!tap) fail('no question from Android');
if (!(await until(async () => code() === String(want), 180000))) fail(`still build ${code()}`); say('updated', old, '->', code());
await sleep(4000); start(); const now = await open(); if (!now) fail('the updated app does not start'); await sleep(3000); shot('4-updated');
const name = await now(`studio.p.name`); say('project kept', name); say('info', await now(`StudioHost.appInfo()`)); if (name !== 'يبقى بعد التحديث') fail('the project was lost'); say('OK');
process.exit(0);
