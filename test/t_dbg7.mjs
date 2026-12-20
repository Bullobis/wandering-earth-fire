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
await page.waitForTimeout(500);
// A: force look far down
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const cam = d.camera; cam.lookAt(cam.position.x, cam.position.y - 4000, cam.position.z - 1000); __app.renderer.render(d.scene, cam); });
await page.screenshot({ path: resolve('./shots/v2/dbg-A.png'), timeout: 120000 });
// B: restore, hide sky dome & atmo
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const cam = d.camera; cam.lookAt(0, d.camera.position.y - 6, 0); __app.renderer.render(d.scene, cam); });
await page.screenshot({ path: resolve('./shots/v2/dbg-B.png'), timeout: 120000 });
const list = await page.evaluate(() => { const d = __app.app.chapters[2]._debug; return d.scene.children.map((c,i) => i + ':' + (c.type) + ':' + (c.material?.type||'') + ':' + (c.geometry?.parameters?.radius||'') + ':' + (c.visible ? 'v' : 'h') + ':' + (c.material?.side)); });
console.log(list.join('\n'));
await browser.close();
