import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
const out = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug; const res = [];
  const w = g.truckWrap; const bogies = []; w.traverse(o => { if (/^Bogie_/.test(o.name)) bogies.push(o); });
  for (const b of bogies) {
    const ls = []; b.traverse(o => { if (/^Link_/.test(o.name)) ls.push(o); });
    // sort by angle around centroid, print consecutive gaps
    let cz = 0, cy = 0; for (const l of ls) { cz += l.position.z; cy += l.position.y; } cz /= ls.length; cy /= ls.length;
    const arr = ls.map(l => ({ z: l.position.z, y: l.position.y, a: Math.atan2(l.position.z - cz, l.position.y - cy) })).sort((p, q) => p.a - q.a);
    let maxGap = 0, gaps = []; for (let i = 0; i < arr.length; i++) { const A = arr[i], B = arr[(i + 1) % arr.length]; const dz = B.z - A.z, dy = B.y - A.y; const d = Math.hypot(dz, dy); gaps.push(+d.toFixed(3)); maxGap = Math.max(maxGap, d); }
    arr.sort((p, q) => p.z - q.z);
    res.push({ name: b.name, n: ls.length, rot: [b.rotation.x.toFixed(3), b.rotation.y.toFixed(3), b.rotation.z.toFixed(3)], cz: +cz.toFixed(3), cy: +cy.toFixed(3), zmin: arr[0].z.toFixed(3), zmax: arr[arr.length - 1].z.toFixed(3), ymin: Math.min(...ls.map(l => l.position.y)).toFixed(3), ymax: Math.max(...ls.map(l => l.position.y)).toFixed(3), maxGap: +maxGap.toFixed(3), gaps: gaps.sort((a, c) => c - a).slice(0, 6) });
  }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
