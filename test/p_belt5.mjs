import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && __app.app.chapters[1], null, { timeout: 240000 });
const out = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug, S = g.S; const w = g.truckWrap;
  const bogies = []; w.traverse(o => { if (/^Bogie_/.test(o.name)) bogies.push(o); });
  const snap = () => { const m = {}; for (const b of bogies) b.traverse(o => { if (/^Link_/.test(o.name) && o.userData.belt) m[o.name] = [o.position.z, o.position.y, o.rotation.x]; }); return m; };
  const a = snap();
  const n = Object.keys(a).length;
  S.travel = 2.3; g.updateTruckTransform(); g.S.mode = 'paused';
  const b = snap();
  let moved = 0, maxRot = 0, maxD = 0; const rots = [];
  for (const k in a) { const d = Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1]); if (d > 1e-4) moved++; maxD = Math.max(maxD, d); maxRot = Math.max(maxRot, Math.abs(b[k][2])); rots.push(+b[k][2].toFixed(2)); }
  rots.sort((p, q) => p - q);
  return { beltLinks: n, moved, maxD: +maxD.toFixed(3), maxRot: +maxRot.toFixed(2), rotRange: [rots[0], rots[rots.length - 1]], sample: rots.filter((_, i) => i % 8 === 0) };
});
console.log(JSON.stringify(out));
await browser.close();
