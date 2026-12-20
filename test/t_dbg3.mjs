import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('console', m => console.log('[c]', m.text().slice(0, 200)));
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
await page.evaluate(() => { const ch = __app.app.chapters[2], d = ch._debug; d.S.p = 0.63; d.S.v = 0; ch.update(0.016); d.updateCamera(0, true); ch.update(0.016); });
await page.waitForTimeout(1200);
console.log(JSON.stringify(await page.evaluate(() => {
  const d = __app.app.chapters[2]._debug; const sc = d.scene, cam = d.camera;
  const e = sc.children.find(c => c.isMesh && c.geometry.type === 'SphereGeometry' && c.geometry.parameters.radius === 5200);
  const V = cam.position.constructor;
  const ray = new (Object.getPrototypeOf(d).constructor === Object ? Object : Object)();
  // project earth center and a point straight below camera
  const p1 = e.position.clone().project(cam);
  const p2 = new V(0, 0, 0).project(cam);
  // simple ray-sphere test straight down from camera
  const cy = cam.position.y, dist = cy + 5200; const hit = dist < 5200 ? 'inside' : 'outside';
  return { cam: cam.position.toArray().map(Math.round), earthPos: e.position.toArray(), earthVis: e.visible, parent: !!e.parent, projCenter: p1.toArray().map(v => +v.toFixed(2)), projOrigin: p2.toArray().map(v => +v.toFixed(2)), cy, hit, onBefore: sc.onBeforeRender === undefined, layers: e.layers.mask, camLayers: cam.layers.mask, renderOrder: e.renderOrder, frustumCulled: e.frustumCulled, drawRange: e.geometry.drawRange };
})));
await page.screenshot({ path: resolve('./shots/v2/dbg-earth.png'), timeout: 120000 });
await browser.close();
