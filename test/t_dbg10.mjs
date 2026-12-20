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
const st = await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const r = __app.renderer; r.info.autoReset = false; r.info.reset(); r.render(d.scene, d.camera); const o = { tris: r.info.render.triangles, calls: r.info.render.calls }; r.info.autoReset = true;
  const e = d.scene.children[5]; o.earth = { fr: e.frustumCulled, ro: e.renderOrder, layers: e.layers.mask, drawRange: e.geometry.drawRange, idx: e.geometry.index ? e.geometry.index.count : null, pos: e.geometry.attributes.position.count, bs: e.geometry.boundingSphere ? e.geometry.boundingSphere.radius : null };
  o.cam = { layers: d.camera.layers.mask, fov: d.camera.fov, aspect: d.camera.aspect, proj: Array.from(d.camera.projectionMatrix.elements).map(v => +v.toFixed(3)) };
  // isolate test: only earth + lights
  const T = r.constructor; const S3 = d.scene.constructor; 
  return o; });
console.log(JSON.stringify(st));
// now isolate: hide everything except earth, dome, stars
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; d.scene.children.forEach((c, i) => { if (![3, 4, 5].includes(i)) c.visible = false; }); });
await page.waitForTimeout(400);
await page.screenshot({ path: resolve('./shots/v2/dbg-E-iso.png'), timeout: 120000 });
await browser.close();
