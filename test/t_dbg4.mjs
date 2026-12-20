import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
const info = await page.evaluate(() => {
  const ch = __app.app.chapters[2], d = ch._debug; const sc = d.scene, cam = d.camera;
  d.S.p = 0.5; d.S.v = 0; ch.update(0.016);
  // hide clouds & sky & stars
  const hid = [];
  sc.children.forEach(c => { if (c.isMesh && (c.geometry.type === 'PlaneGeometry' || (c.geometry.type === 'SphereGeometry' && c.geometry.parameters.radius === 60000))) { c.visible = false; hid.push(c.geometry.type); } });
  const e = sc.children.find(c => c.isMesh && c.geometry.type === 'SphereGeometry' && c.geometry.parameters.radius === 52000);
  const info = { hid, earth: e ? { pos: e.position.toArray(), radius: e.geometry.parameters.radius, mat: e.material.type, map: e.material.map && e.material.map.image && e.material.map.image.width, color: e.material.color.getHexString(), emissive: e.material.emissive.getHexString(), metal: e.material.metalness, rough: e.material.roughness } : null };
  // kill the auto loop by moving camera down after? Just directly render here:
  cam.position.set(0, 15000, 140); cam.lookAt(0, 14000, 0);
  __app.renderer.render(sc, cam);
  return info;
});
console.log(JSON.stringify(info));
await page.screenshot({ path: resolve('./shots/v2/dbg-earth.png'), timeout: 120000 });
await browser.close();
