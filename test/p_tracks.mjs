import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
await page.waitForTimeout(1000);
async function shot(name, local, look, fov, keys, frames) {
  const info = await page.evaluate(([local, look, fov, keys, frames]) => {
    const g = __app.app.chapters[1]._debug, S = g.S;
    S.mode = 'playing'; g.keys.up = keys.up; g.keys.right = keys.right; g.keys.left = keys.left;
    for (let i = 0; i < frames; i++) g.physics(1 / 60);
    g.keys.up = false; g.keys.right = false; g.keys.left = false;
    g.updateTruckTransform();
    S.mode = 'paused';
    const cam = g.cockpit.parent; const p = g.truckWrap.position.clone().set(...local), l = g.truckWrap.position.clone().set(...look);
    g.truckWrap.localToWorld(p); g.truckWrap.localToWorld(l);
    cam.position.copy(p); cam.lookAt(l); cam.fov = fov; cam.updateProjectionMatrix();
    return { steer: +S.steer.toFixed(2), v: +S.v.toFixed(1), bogies: g.bogies.map(b => +b.y.toFixed(3)), travel: +S.travel.toFixed(2) };
  }, [local, look, fov, keys, frames]);
  console.log(name, JSON.stringify(info));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: resolve('./shots/v4/' + name), timeout: 120000 });
}
await shot('t1-side-straight.png', [-13, 2.5, 1], [0, 2, 0], 46, {}, 0);
await shot('t2-side-right.png', [-13, 2.5, 1], [0, 2, 0], 46, { up: true, right: true }, 70);
await shot('t3-rear-left.png', [11, 4, -11], [0, 2, 0], 46, { up: true, left: true }, 40);
await browser.close();
