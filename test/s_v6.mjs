import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v4'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
// ch4: EVA 近景看队友
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 240000 });
await page.waitForTimeout(800);
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.goEVA(); d.fp.setPose(194.3, 2.6, -1.107, -0.02); });
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(shots, 'v6-astro-close.png'), timeout: 120000 });
// 走到配电箱旁（队友在那里工作）
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.evaAdvance(); d.P.autoT = 0.01; });
await page.waitForTimeout(300);
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.evaAdvance(); d.P.autoT = 0.01; d.fp.setPose(186.8, -5.9, -0.79, -0.03); });
await page.waitForTimeout(3000);
await page.screenshot({ path: resolve(shots, 'v6-astro-work.png'), timeout: 120000 });
console.log('ch4 errors so far', errors.length ? errors : 'none');
// ch2: 看 NASA crawler 道具
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug, S = g.S;
  // 传送到 crawler 旁（t=0.415 处的路左侧）
  const rc = g.routeCurve(); const p = rc.getPointAt(0.385), tan = rc.getTangentAt(0.385);
  S.x = p.x; S.z = p.z; S.yaw = Math.atan2(tan.x, tan.z); S.v = 0; g.updateTruckTransform(true); g.snapCamera();
  return { pos: [p.x.toFixed(0), p.z.toFixed(0)], rocks: g.worldState.rocks.length };
});
console.log('ch2', JSON.stringify(info));
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(shots, 'v6-crawler-road.png'), timeout: 120000 });
console.log('errors', errors.length ? errors : 'none');
await browser.close();
