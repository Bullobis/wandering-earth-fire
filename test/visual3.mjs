import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-冰原运载.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=1280,760'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs=[]; page.on('pageerror', e => errs.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
await page.waitForTimeout(1200);
await page.click('#startBtn');
await page.waitForTimeout(900);
const tp = async (t, name, v=32) => {
  await page.evaluate(([t,v]) => { const g = __iceDrive; const p = g.routeCurve.getPointAt(t), tan = g.routeCurve.getTangentAt(t); g.S.x=p.x; g.S.z=p.z; g.S.yaw=Math.atan2(tan.x,tan.z); g.S.v=v; g.snapCamera(); }, [t,v]);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `shots/${name}.png` });
};
await tp(0.02, '20-start');
await tp(0.16, '21-light');
await tp(0.5, '22-mid');
await tp(0.78, '23-gate3');
await tp(0.94, '24-finish');
// 正常流程进入过场
await page.evaluate(() => { const g = __iceDrive; g.S.cp = 3; g.S.x = g.worldState.finishPos.x; g.S.z = g.worldState.finishPos.z; g.S.v = 20; });
await page.waitForTimeout(700);
console.log('mode', await page.evaluate(() => __iceDrive.S.mode));
await page.waitForTimeout(2500);
console.log('cineT', await page.evaluate(() => __iceDrive.S.cineT));
for (const [ct,name] of [[1.5,'25-cine-a'],[3.8,'26-cine-b'],[5.2,'27-cine-c'],[6.2,'28-cine-d']]) {
  await page.evaluate((v) => { __iceDrive.S.cineT = v; }, ct);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `shots/${name}.png` });
}
await page.waitForTimeout(4000);
console.log(await page.evaluate(() => ({mode: __iceDrive.S.mode, title: document.getElementById('resTitle').textContent, stats: document.getElementById('resStats').innerText.replace(/\n/g,' ')})));
await page.screenshot({ path: 'shots/29-result.png' });
console.log('errs', errs);
await browser.close();
