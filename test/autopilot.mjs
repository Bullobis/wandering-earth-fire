import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-冰原运载.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs=[]; page.on('pageerror', e => errs.push(e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
await page.waitForTimeout(800);
const res = await page.evaluate(() => {
  const g = __iceDrive; g.startGame();
  const S = g.S, keys = g.keys; const curve = g.routeCurve;
  let log = [], maxV = 0, hitCount = 0, lastHull = 100;
  const N = 60 * 110;
  for (let i = 0; i < N && S.mode === 'playing'; i++) {
    // 自动驾驶：沿路线切线方向做纯追踪
    const nr = g.nearestRoute(S.x, S.z);
    const tAhead = Math.min(0.999, nr.t + 0.03);
    const p = curve.getPointAt(tAhead);
    const ang = Math.atan2(p.x - S.x, p.z - S.z);
    let diff = ang - S.yaw; while (diff > Math.PI) diff -= 2*Math.PI; while (diff < -Math.PI) diff += 2*Math.PI;
    keys.left = diff < -0.015; keys.right = diff > 0.015; keys.up = true; keys.down = false; keys.boost = S.timeLeft < 60; keys.brake = Math.abs(diff) > 0.25;
    g.physics(1/60);
    if (S.v > maxV) maxV = S.v;
    if (S.hull < lastHull) { hitCount++; lastHull = S.hull; }
    if (i % 300 === 0) log.push({ t: +(i/60).toFixed(1), km: +(nr.t*3.877).toFixed(2), v: +S.v.toFixed(1), cp: S.cp, left: +S.timeLeft.toFixed(1), hull: S.hull, off: S.offRoute, d: +nr.d.toFixed(0) });
  }
  return { mode: S.mode, elapsed: +S.elapsed.toFixed(1), left: +S.timeLeft.toFixed(1), cp: S.cp, hull: S.hull, topSpeed: +(S.topSpeed*3.6).toFixed(0), hits: hitCount, log, offFinal: S.offRoute };
});
console.log(JSON.stringify(res, null, 1));
console.log('errs', errs);
await browser.close();
