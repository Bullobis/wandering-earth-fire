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
const setP = (p, v) => page.evaluate(([p, v]) => { const ch = __app.app.chapters[2], d = ch._debug; d.S.p = p; d.S.v = v; d.S.throttle = false; d.S.phase = 'climb'; ch.update(0.016); d.updateCamera(0, true); ch.update(0.016); }, [p, v]);
await setP(0.62, 0.6); await page.waitForTimeout(700);
console.log(JSON.stringify(await page.evaluate(() => {
  const d = __app.app.chapters[2]._debug; const cam = d.camera; const V = cam.position.constructor;
  const fwd = new V(); cam.getWorldDirection(fwd);
  const pts = []; let maxY = -9, best = null;
  // sample Earth surface points around
  const R = 52000;
  for (let lat = -80; lat <= 80; lat += 4) for (let lon = 0; lon < 360; lon += 10) {
    const a = lat * Math.PI / 180, b = lon * Math.PI / 180;
    const p = new V(R * Math.cos(a) * Math.cos(b), -R + R * Math.sin(a), R * Math.cos(a) * Math.sin(b));
    const ndc = p.clone().project(cam);
    if (ndc.z < 1 && ndc.z > -1 && ndc.y > maxY) { maxY = ndc.y; best = [Math.round(p.x), Math.round(p.y), Math.round(p.z)]; }
  }
  return { cam: cam.position.toArray().map(Math.round), dir: fwd.toArray().map(v => +v.toFixed(2)), ele: +(Math.asin(fwd.y) * 180 / Math.PI).toFixed(1), maxNdcY: +maxY.toFixed(3), best, p: d.S.p };
})));
await browser.close();
