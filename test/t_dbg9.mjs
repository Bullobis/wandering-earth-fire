import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
await page.evaluate(() => { const ch = __app.app.chapters[2], d = ch._debug; d.S.p = 0.62; d.S.v = 0.6; d.S.throttle = false; d.S.phase = 'climb'; ch.update(0.016); d.updateCamera(0, true); ch.update(0.016); });
await page.waitForTimeout(300);
// hide atmo
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; d.scene.children[6].visible = false; });
await page.waitForTimeout(400);
await page.screenshot({ path: resolve('./shots/v2/dbg-C-noatmo.png'), timeout: 120000 });
// swap earth to basic material
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const e = d.scene.children[5]; const M = e.material.constructor; const m = new M({ map: e.material.map, emissive: 0x16324e }); m.fog = false; e.material = m; });
await page.waitForTimeout(400);
await page.screenshot({ path: resolve('./shots/v2/dbg-D-basic.png'), timeout: 120000 });
await browser.close();
