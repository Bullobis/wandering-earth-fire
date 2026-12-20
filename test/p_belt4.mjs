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
  const g = __app.app.chapters[1]._debug; const w = g.truckWrap; let b = null; w.traverse(o => { if (o.name === 'Bogie_NL') b = o; });
  const ls = []; b.traverse(o => { if (/^Link_/.test(o.name)) ls.push(o); });
  let cz = 0, cy = 0; for (const l of ls) { cz += l.position.z; cy += l.position.y; } cz /= ls.length; cy /= ls.length;
  return ls.map(l => ({ n: l.name.replace('Link_NL_', ''), z: +l.position.z.toFixed(3), y: +l.position.y.toFixed(3), a: Math.round(Math.atan2(l.position.z - cz, l.position.y - cy) * 57.3), belt: !!l.userData.belt, par: l.parent.name })).sort((p, q) => +p.n - +q.n);
});
for (const p of out) console.log(p.n, p.z, p.y, p.a, p.belt ? 'B' : '-', p.par);
await browser.close();
