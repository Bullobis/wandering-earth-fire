import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v7');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=1280,760'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { const t = m.text(); if (t.includes('[astronaut]')) console.log('LOG', t); if (m.type() === 'error') errors.push('console: ' + t); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 180000 });
await page.waitForTimeout(1500);
console.log('BONES', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { bones: d.tmBones ? Object.keys(d.tmBones) : null, stage: d.P.stage, gateOpen: d.P.gateOpen }; })));
// 1) EVA 站姿近景（正面）
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.goEVA(); d.fp.setPose(197.5, 4.9, 0.32, -0.02); });
await page.waitForTimeout(1800);
await page.screenshot({ path: resolve(shots, 'z2-front.png'), timeout: 120000 });
// 2) 侧面站立
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.fp.setPose(199.3, 1.6, Math.PI / 2, -0.02); });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'z2-side.png'), timeout: 120000 });
// 3) 触发 A 拉杆 → 队友走向配电箱，中途抓拍步态（循环 12 次 update(0.1)=1.2s，约走 2.5m）
const mid = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  d.fp.setPose(213, -3.3, 0, -0.04); ch.update(0.016); d.onInteract();
  for (let i = 0; i < 14; i++) ch.update(0.1);
  const tm = d.teammate.position, b = d.tmBones;
  d.fp.setPose(197.0, 3.0, 0.60, -0.02);
  return { step: d.P.evaStep, tm: [+tm.x.toFixed(2), +tm.z.toFixed(2)], yaw: +d.teammate.rotation.y.toFixed(2), legL: +b.legL.rotation.x.toFixed(2), legR: +b.legR.rotation.x.toFixed(2) };
});
console.log('MID', JSON.stringify(mid));
await page.waitForTimeout(1600);
await page.screenshot({ path: resolve(shots, 'z2-walk.png'), timeout: 120000 });
// 4) 再走一点抓第二个步态相位
const mid2 = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  for (let i = 0; i < 5; i++) ch.update(0.1);
  const tm = d.teammate.position, b = d.tmBones;
  d.fp.setPose(tm.x + 2.0, tm.z + 2.4, 0.69, -0.02);
  return { tm: [+tm.x.toFixed(2), +tm.z.toFixed(2)], legL: +b.legL.rotation.x.toFixed(2), legR: +b.legR.rotation.x.toFixed(2), armL: +b.armL.rotation.x.toFixed(2), armR: +b.armR.rotation.x.toFixed(2) };
});
console.log('MID2', JSON.stringify(mid2));
await page.waitForTimeout(1600);
await page.screenshot({ path: resolve(shots, 'z2-walk2.png'), timeout: 120000 });
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();
