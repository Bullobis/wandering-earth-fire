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
await page.waitForTimeout(800);
// 直接把车放到路线上不同位置，检查远景与检查点
await page.evaluate(() => { const g = __iceDrive; const p = g.routeCurve.getPointAt(0.5), t = g.routeCurve.getTangentAt(0.5); g.S.x=p.x; g.S.z=p.z; g.S.yaw=Math.atan2(t.x,t.z); g.S.v=30; });
await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/10-midroute.png' });
await page.evaluate(() => { const g = __iceDrive; const p = g.routeCurve.getPointAt(0.94), t = g.routeCurve.getTangentAt(0.94); g.S.x=p.x; g.S.z=p.z; g.S.yaw=Math.atan2(t.x,t.z); g.S.v=20; g.S.timeLeft=55; });
await page.waitForTimeout(1800);
await page.screenshot({ path: 'shots/11-near-finish.png' });
// 过场逐帧检查
await page.evaluate(() => { __iceDrive.win(); });
await page.waitForTimeout(900);
for (const [ct,name] of [[1.2,'12-cine-a'],[3.6,'13-cine-b'],[6.4,'14-cine-c'],[7.6,'15-cine-d']]) {
  await page.evaluate((v) => { __iceDrive.S.cineT = v; }, ct);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `shots/${name}.png` });
}
await page.waitForTimeout(2500);
console.log(await page.evaluate(() => ({mode: __iceDrive.S.mode, title: document.getElementById('resTitle').textContent, sub: document.getElementById('resSub').textContent, stats: document.getElementById('resStats').innerText.replace(/\n/g,' ')})));
await page.screenshot({ path: 'shots/16-result.png' });
console.log('errs', errs);
await browser.close();
