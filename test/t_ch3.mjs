import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v3'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=1280,760'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.gainUnlock(3); __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
await page.waitForTimeout(2200);
await page.screenshot({ path: resolve(shots, 'c3-01-board.png'), timeout: 120000 });
console.log('enter', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[2]._debug; return { phase: d.S.phase, fpEnabled: d.fp.S.enabled, pos: [+d.fp.S.x.toFixed(2), +d.fp.S.z.toFixed(2)], cam: d.camera.position.toArray().map(v => +v.toFixed(2)) }; })));

// 第一人称：行走、碰撞、找座位
const walk = await page.evaluate(() => {
  const ch = __app.app.chapters[2], d = ch._debug, fp = d.fp;
  const z0 = fp.S.z; fp.setKey('f', true); for (let i = 0; i < 60; i++) fp.update(1 / 60); fp.setKey('f', false);
  const z1 = fp.S.z;
  // 左移撞侧墙
  fp.setPose(-11.5, 0, 0, 0); fp.setKey('l', true); for (let i = 0; i < 90; i++) fp.update(1 / 60); fp.setKey('l', false);
  const wallX = fp.S.x;
  // 左移撞左排座椅（座椅在 x=-11.2, z=6）
  fp.setPose(-9.6, 6.0, 0, 0); fp.setKey('l', true); for (let i = 0; i < 90; i++) fp.update(1 / 60); fp.setKey('l', false);
  const seatBlockX = fp.S.x;
  // 走到座位旁坐下
  fp.setPose(-10.6, 6.0, -Math.PI / 2, 0);
  const sat = d.trySit();
  return { walked: +(z0 - z1).toFixed(2), wallX: +wallX.toFixed(2), seatBlockX: +seatBlockX.toFixed(2), sat, phase: d.S.phase, seat: d.S.seat };
});
console.log('walk', JSON.stringify(walk));
await page.waitForTimeout(1600);
await page.screenshot({ path: resolve(shots, 'c3-02-choose.png'), timeout: 120000 });

// 模式选择面板 -> 第一人称手动 通关
const fpClimb = await page.evaluate(() => {
  const ch = __app.app.chapters[2], d = ch._debug;
  const modePanelShown = !document.getElementById('e3mode').classList.contains('hidden');
  document.querySelector('#e3mode button[data-mode="fp"]').click();
  const after = { phase: d.S.phase, mode: d.S.mode, fp: d.fp.S.enabled, accelShown: !document.getElementById('t3accel').classList.contains('hidden') };
  let n = 0, heatMax = 0;
  while (d.S.phase === 'climb' && n < 60 * 70) { d.setThrottle(d.S.v < 0.62); d.step(1 / 60); n++; heatMax = Math.max(heatMax, d.S.heat); }
  return { modePanelShown, after, n, t: +(n / 60).toFixed(1), phase: d.S.phase, p: +d.S.p.toFixed(3), rings: d.S.ringHit, heatMax: +heatMax.toFixed(1), timeLeft: +d.S.timeLeft.toFixed(1) };
});
console.log('fpClimb', JSON.stringify(fpClimb));
await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, 'c3-03-top.png'), timeout: 120000 });
// 快进对接过场 -> 第三幕完成
const fin = await page.evaluate(() => { const ch = __app.app.chapters[2]; for (let i = 0; i < 16; i++) ch.update(0.2); return { phase: ch._debug.S.phase }; });
console.log('dock', JSON.stringify(fin));
await page.waitForTimeout(1500);
console.log('afterComplete', JSON.stringify(await page.evaluate(() => ({ screen: __app.app.screen, story: document.getElementById('storyTitle').textContent, stats: __app.app.stats.ch3, unlocked: __app.app.unlocked }))));

// 再来一次：自动上升
await page.evaluate(() => __app.playNow(2));
await page.waitForTimeout(900);
const auto = await page.evaluate(() => {
  const ch = __app.app.chapters[2], d = ch._debug;
  d.fp.setPose(-10.6, 6.0, -Math.PI / 2, 0); const sat = d.trySit();
  document.querySelector('#e3mode button[data-mode="auto"]').click();
  const mode = d.S.mode, accelHidden = document.getElementById('t3accel').classList.contains('hidden');
  let n = 0; while (d.S.phase === 'climb' && n < 60 * 90) { d.step(1 / 60); n++; }
  return { sat, mode, accelHidden, n, t: +(n / 60).toFixed(1), phase: d.S.phase, rings: d.S.ringHit, heat: +d.S.heat.toFixed(1), timeLeft: +d.S.timeLeft.toFixed(1) };
});
console.log('auto', JSON.stringify(auto));
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();