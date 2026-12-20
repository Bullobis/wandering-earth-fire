import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v2'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=1280,760'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.gotoStory(1); });
await page.waitForTimeout(200);
const t0 = Date.now();
await page.evaluate(() => document.getElementById('storyBtn').click());
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 180000 });
console.log('ch2 built in', Date.now() - t0, 'ms');
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(shots, 'v10-ch2-start.png'), timeout: 120000 });
console.log('dims', await page.evaluate(() => ({ dims: __app.app.chapters[1]._debug.worldState.truckDims, calls: __app.renderer.info.render.calls, tris: __app.renderer.info.render.triangles, S: { x: __app.app.chapters[1]._debug.S.x, z: __app.app.chapters[1]._debug.S.z }})));
// 自动驾驶模拟跑全程（不渲染）
const res = await page.evaluate(() => {
  const ch = __app.app.chapters[1], g = ch._debug; const S = g.S, keys = g.keys; const curve = g.routeCurve();
  let maxV = 0, hitCount = 0, lastHull = 100, log = [];
  for (let i = 0; i < 60 * 110 && S.mode === 'playing'; i++) {
    const nr = g.nearestRoute(S.x, S.z);
    const p = curve.getPointAt(Math.min(0.999, nr.t + 0.03));
    const ang = Math.atan2(p.x - S.x, p.z - S.z);
    let diff = ang - S.yaw; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
    keys.left = diff > 0.015; keys.right = diff < -0.015; keys.up = true; keys.down = false; keys.boost = S.timeLeft < 60; keys.brake = Math.abs(diff) > 0.25;
    g.physics(1 / 60);
    if (S.v > maxV) maxV = S.v; if (S.hull < lastHull) { hitCount++; lastHull = S.hull; }
    if (i % 400 === 0) log.push({ t: +(i / 60).toFixed(1), km: +(nr.t * 3.877).toFixed(2), v: +S.v.toFixed(1), cp: S.cp, left: +S.timeLeft.toFixed(1), hull: S.hull });
  }
  g.snapCamera && g.snapCamera();
  return { mode: S.mode, elapsed: +S.elapsed.toFixed(1), left: +S.timeLeft.toFixed(1), cp: S.cp, hull: S.hull, topSpeed: +(S.topSpeed * 3.6).toFixed(0), hits: hitCount, log };
});
console.log(JSON.stringify(res));
await page.waitForTimeout(3000);
await page.screenshot({ path: resolve(shots, 'v11-ch2-cinema.png'), timeout: 180000 });
console.log('mode now', await page.evaluate(() => ({ mode: __app.app.chapters[1]._debug.S.mode, screen: __app.app.screen, cine: !document.getElementById('cine').classList.contains('hidden') })));
// 快进过场
for (let k = 0; k < 4; k++) await page.evaluate(() => { const ch = __app.app.chapters[1]; for (let i = 0; i < 40; i++) ch.update(0.05); });
await page.waitForTimeout(1500);
console.log('after cinema', await page.evaluate(() => ({ screen: __app.app.screen, title: document.getElementById('storyTitle').textContent, unlocked: __app.app.unlocked, stats: __app.app.stats.ch2 })));
await page.screenshot({ path: resolve(shots, 'v12-story3.png'), timeout: 120000 });
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();
