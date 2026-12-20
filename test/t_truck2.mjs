import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v4'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=1280,760'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(1); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[1], null, { timeout: 240000 });
await page.waitForTimeout(2500);
console.log('rig', JSON.stringify(await page.evaluate(() => { const g = __app.app.chapters[1]._debug; return { bogies: g.bogies, belt: g.beltLinks, camBtn: document.getElementById('camBtn') && document.getElementById('camBtn').textContent }; })));
await page.screenshot({ path: resolve(shots, 'b1-start.png'), timeout: 180000 });

const r1 = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug, S = g.S, keys = g.keys;
  const before = g.beltLinks.map(b => b.first && { z: +b.first.z.toFixed(3), y: +b.first.y.toFixed(3) });
  keys.up = true; keys.right = true;
  for (let i = 0; i < 55; i++) { g.physics(1 / 60); }
  g.updateTruckTransform(); g.updateCamera(0.016, true);
  const mid = { steer: +S.steer.toFixed(2), v: +S.v.toFixed(1), travel: +S.travel.toFixed(2), bogies: g.bogies.map(b => +b.y.toFixed(3)), belt: g.beltLinks.map(b => b.first && { z: +b.first.z.toFixed(3), y: +b.first.y.toFixed(3) }) };
  return { before, mid };
});
console.log('drive+steer', JSON.stringify(r1));
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(shots, 'b2-steer-right.png'), timeout: 180000 });

// 第一人称驾驶舱
await page.evaluate(() => { __app.app.chapters[1]._debug.toggleCam(); });
await page.waitForTimeout(400);
await page.evaluate(() => { const g = __app.app.chapters[1]._debug; g.updateTruckTransform(); g.updateCamera(0.016, true); });
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(shots, 'b3-cockpit-straight.png'), timeout: 180000 });
// 直行时再把方向回正，看第一人称 + 左转方向盘
const r2 = await page.evaluate(() => {
  const g = __app.app.chapters[1]._debug, S = g.S, keys = g.keys;
  keys.right = false; keys.left = true; keys.up = true;
  for (let i = 0; i < 60; i++) { g.physics(1 / 60); }
  g.updateTruckTransform(); g.updateCamera(0.016, true);
  return { camMode: S.camMode, steer: +S.steer.toFixed(2), cockpitVisible: !!g.cockpit.visible, bogies: g.bogies.map(b => +b.y.toFixed(3)) };
});
console.log('cockpit', JSON.stringify(r2));
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(shots, 'b4-cockpit-left.png'), timeout: 180000 });
// 切换回追尾
await page.evaluate(() => { const g = __app.app.chapters[1]._debug, keys = g.keys; keys.left = false; keys.up = false; g.toggleCam(); g.snapCamera(); });
console.log('after toggle back', JSON.stringify(await page.evaluate(() => { const g = __app.app.chapters[1]._debug; return { camMode: g.S.camMode, btn: document.getElementById('camBtn').textContent, cockpit: g.cockpit.visible }; })));
console.log('errors', errors.length ? errors.join('\n') : 'none');
await browser.close();