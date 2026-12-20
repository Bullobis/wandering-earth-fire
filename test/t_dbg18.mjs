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
await page.waitForTimeout(400);
const res = await page.evaluate(() => new Promise(res => requestAnimationFrame(() => { const d = __app.app.chapters[2]._debug; const r = __app.renderer, gl = r.getContext(); const out = [];
  for (const [x, y] of [[640, 80], [640, 200], [640, 360], [640, 500], [640, 620]]) { const b = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); out.push([y, ...b]); }
  res({ out, camY: d.camera.position.y, camZ: d.camera.position.z, phase: d.S.phase, active: true, domChildren: d.scene.children.length }); })));
console.log(JSON.stringify(res));
await page.screenshot({ path: resolve('./shots/v2/dbg-N-raf.png'), timeout: 120000 });
await browser.close();
