// Drives the installed app. Fails only when the studio does not start or dies.
import { pkg, sleep, say, sh, shot, until, open, click as press } from './smoke.device.mjs';

const ev = await open(); shot('1-start'); if (!ev) process.exit(1);
say('page', await ev(`navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]+' '+innerWidth+'x'+innerHeight+' @'+devicePixelRatio`));

const click = (t) => press(ev, t);
const step = async (n, f) => { const t = Date.now(); try { say(n, (await f()) ?? 'ok', `(${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { say(n, 'FAILED', e.message.slice(0, 300)); } };
await sleep(8000); shot('2-studio');
await step('gpu', () => ev(`(()=>{const g=studio.stage.renderer.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)})()`));
await step('video encoders', () => ev(`(async()=>{if(!window.VideoEncoder)return 'none';const o=[];for(const [w,h] of [[1280,720],[1920,1080]])for(const codec of ['avc1.640028','avc1.42001f','vp09.00.40.08','vp8'])o.push(w+' '+codec+' '+(await VideoEncoder.isConfigSupported({codec,width:w,height:h,bitrate:6e6,framerate:24}).then(r=>r.supported,()=>'err')));for(const codec of ['mp4a.40.2','opus'])o.push(codec+' '+(await AudioEncoder.isConfigSupported({codec,sampleRate:48000,numberOfChannels:2,bitrate:128000}).then(r=>r.supported,()=>'err')));return o.join(', ')})()`));
await step('explosion', async () => { await ev(`studio.setThrough(true);studio.seek(12.4)`); await sleep(15000); shot('3-explosion'); });
await step('library', async () => { const ok = await click('إضافة'); await sleep(5000); shot('4-library'); return ok; });
await step('back key closes the panel', async () => { sh('adb shell input keyevent 4'); await sleep(4000); return { open: await ev(`document.querySelectorAll('.veil,.full').length`), front: sh('adb shell dumpsys activity activities | grep -m1 topResumedActivity').includes(pkg) }; });
await step('globe', async () => { const ok = await click('الموقع'); await sleep(15000); shot('5-globe'); sh('adb shell input keyevent 4'); await sleep(3000); return ok; });
await step('lab', async () => { const ok = await click('المختبر'); await until(() => ev(`!!document.querySelector('.full.lab')`), 60000); await sleep(25000); shot('6-lab'); sh('adb shell input keyevent 4'); await sleep(3000); return { ok, stillOpen: await ev(`!!document.querySelector('.full.lab')`) }; });
await step('updates', async () => { const ok = await click('الإعدادات والتحديثات'); await until(() => ev(`document.querySelectorAll('.rel').length>0`), 40000); await sleep(2500); shot('6b-updates'); const r = await ev(`[StudioHost.appInfo(),document.querySelector('.now').innerText.replace(/\\s+/g,' '),document.querySelectorAll('.rel').length].join(' | ')`); sh('adb shell input keyevent 4'); await sleep(3000); return { ok, r }; });
await step('full screen', async () => { await click('ملء الشاشة'); await sleep(8000); shot('6c-full'); const r = await ev(`(()=>{const v=document.querySelector('.view').getBoundingClientRect();return [Math.round(v.width),innerWidth,Math.round(v.height),innerHeight].join(' ')})()`); sh('adb shell input keyevent 4'); await sleep(4000); const [w, W, h, H] = r.split(' ').map(Number); if (w !== W || h !== H || (await ev(`studio.wide`))) throw new Error('not the whole screen, or no way out: ' + r); return r; });
await step('film from code', async () => {
  await click('تشغيل وتصدير الكود'); await sleep(3000); await click('مثال'); await sleep(1000); shot('6d-code'); await click('تشغيل وبناء');
  if (!(await until(() => ev(`studio.movie.scenes.length===2&&!studio.loading&&studio.playing`), 180000))) throw new Error('the film was not built: ' + (await ev(`document.querySelector('.rep')?.innerText||''`)));
  await ev(`studio.pause();studio.scene(1).then(()=>{studio.setThrough(true);studio.seek(4.4)})`); await sleep(20000); shot('6e-film'); await click('تشغيل وتصدير الكود'); await sleep(2000); await click('تنزيل دليل المخرج'); await click('حفظ الفيلم كله'); await sleep(4000); sh('adb shell input keyevent 4');
  return `${await ev(`studio.movie.name+' '+studio.total.toFixed(1)+'s'`)} ${sh('adb shell ls -l /sdcard/Download/ScenarioStudio').replace(/\n/g, ' ')}`;
});
await step('film sent from another app', async () => { sh(`adb shell am start -a android.intent.action.SEND -t text/plain -n ${pkg}/com.example.StudioActivity --es android.intent.extra.TEXT hello_code`); await sleep(5000); const r = await ev(`document.querySelector('.code textarea')?.value`); sh('adb shell input keyevent 4'); await sleep(3000); if (r !== 'hello_code') throw new Error('got ' + r); return r; });
let classic = true;
await step('export', async () => {
  await ev(`new MutationObserver(()=>{const m=/(حُفظ الفيلم|توقف التصدير)[^\\n]{0,80}/.exec(document.body.textContent);if(m)window.__said??=m[0]}).observe(document.body,{childList:true,subtree:true,characterData:true})`);
  await ev(`studio.edit(()=>{for(const p of studio.movie.scenes){p.duration=0.5;delete p.speed}},{level:'act'})`); await sleep(5000); await click('تصدير'); await sleep(2000);
  await ev(`(()=>{const s=document.querySelector('.sheet select');s.value=720;s.dispatchEvent(new Event('change'))})()`); await click('24 سينمائي'); await click('تصدير الفيديو');
  const done = await until(async () => { return ev(`window.__said`, 120000); }, 600000, 4000); shot('7-export');
  return `${done} ${sh('adb shell ls -l /sdcard/Movies/ScenarioStudio').replace(/\n/g, ' ')}`;
});
sh('adb shell "cp /sdcard/Movies/ScenarioStudio/*.mp4 /data/local/tmp/film.mp4"'); sh('adb pull /data/local/tmp/film.mp4 shots/film.mp4');
await step('earlier 2D simulator', async () => { await ev(`StudioHost.openClassic()`); await sleep(9000); shot('8-classic'); const top = /MainActivity/.test(sh('adb shell dumpsys activity activities | grep -m1 topResumedActivity')); sh('adb shell input keyevent 4'); await sleep(3000); if (!top) { classic = false; throw new Error('it closed'); } return top; });
const alive = classic && !!sh(`adb shell pidof ${pkg}`), page = await ev(`!!window.studio`, 60000).catch(() => false); say('alive', alive, page); process.exit(alive && page ? 0 : 1);
