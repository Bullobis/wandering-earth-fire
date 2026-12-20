import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
await page.waitForTimeout(1000);
// 把卡车直接放到 crawler 前方 40m 的路上（t≈0.398），面朝它
const info = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug, S = g.S, rc = g.routeCurve();
  const t = 0.418; const p = rc.getPointAt(t), tan = rc.getTangentAt(t);
  S.x = p.x; S.z = p.z; S.yaw = Math.atan2(-tan.z, tan.x) - 0.5; S.v = 0; g.updateTruckTransform(true); g.snapCamera();
  return { pos: [p.x.toFixed(0), p.z.toFixed(0)] };
});
console.log(JSON.stringify(info), 'errors', errors.join('|') || 'none');
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve('./shots/v4/v6-crawler-road.png'), timeout: 120000 });
await browser.close();
