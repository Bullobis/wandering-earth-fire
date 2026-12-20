import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
await page.waitForTimeout(1500);
await page.evaluate(() => __app.app.chapters[1]._debug.toggleCam());
const combos = process.argv.slice(2).map(s => s.split(',').map(Number));
for (const [x, y, z] of combos) {
  await page.evaluate(([x, y, z]) => { const g = __app.app.chapters[1]._debug; g.worldState.truckDims = { len: z / 0.398, wid: -x / 0.165, hgt: y / 0.70 }; g.updateTruckTransform(); g.updateCamera(0.016, true); }, [x, y, z]);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: resolve('./shots/v4/p_' + combos.indexOf(combos.find(c => c[0] === x && c[1] === y && c[2] === z)) + '.png'), timeout: 120000 });
}
await browser.close();
