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
const res = await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const e = d.scene.children[5]; const cam = d.camera; const r = __app.renderer;
  const G = e.geometry.constructor, MM = e.constructor, MB = d.scene.children[7].material.constructor;
  const m = new MM(new G(1000, 48, 24), new MB({ color: 0xff3300 })); m.frustumCulled = false; m.position.set(cam.position.x, cam.position.y - 3000, cam.position.z - 800); d.scene.add(m);
  r.render(d.scene, cam);
  const gl = r.getContext(); const buf = new Uint8Array(4 * 5); const out = [];
  for (const [x, y] of [[640, 80], [640, 200], [640, 360], [200, 600], [640, 690]]) { const b = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); out.push([x, y, ...b]); }
  // what's on top at center of viewport?
  const top = document.elementFromPoint(640, 360); const top2 = document.elementFromPoint(640, 680);
  return { out, top: top && (top.id || top.className || top.tagName), top2: top2 && (top2.id || top2.className || top2.tagName),
    canvasCss: getComputedStyle(r.domElement).cssText.slice(0, 0) + JSON.stringify({ op: getComputedStyle(r.domElement).opacity, vis: getComputedStyle(r.domElement).visibility, z: getComputedStyle(r.domElement).zIndex, bg: getComputedStyle(r.domElement).backgroundColor }) };
});
console.log(JSON.stringify(res));
await browser.close();
