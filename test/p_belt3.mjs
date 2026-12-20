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
  const g = __app.app.chapters[1]._debug; const res = [];
  const w = g.truckWrap; const bogies = []; w.traverse(o => { if (/^Bogie_/.test(o.name)) bogies.push(o); });
  for (const b of bogies) {
    const ls = []; b.traverse(o => { if (/^Link_/.test(o.name) && o.userData.belt) ls.push(o); });
    let cz = 0, cy = 0; for (const l of ls) { cz += l.position.z; cy += l.position.y; } cz /= ls.length; cy /= ls.length;
    const arr = ls.map(l => ({ z: l.position.z, y: l.position.y, a: Math.atan2(l.position.z - cz, l.position.y - cy) })).sort((p, q) => p.a - q.a);
    const gaps = []; for (let i = 0; i < arr.length; i++) { const A = arr[i], B = arr[(i + 1) % arr.length]; gaps.push(Math.hypot(B.z - A.z, B.y - A.y)); }
    const mean = gaps.reduce((a, c) => a + c, 0) / gaps.length; const sd = Math.sqrt(gaps.reduce((a, c) => a + (c - mean) ** 2, 0) / gaps.length);
    const zs = arr.map(p => p.z), ys = arr.map(p => p.y);
    res.push({ name: b.name, n: ls.length, gapMean: +mean.toFixed(4), gapSd: +sd.toFixed(4), gapMax: +Math.max(...gaps).toFixed(3), gapMin: +Math.min(...gaps).toFixed(3), z: [Math.min(...zs).toFixed(3), Math.max(...zs).toFixed(3)], y: [Math.min(...ys).toFixed(3), Math.max(...ys).toFixed(3)] });
  }
  return res;
});
console.log(JSON.stringify(out));
await browser.close();
