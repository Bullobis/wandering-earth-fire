// 移动端触屏回归：第一人称虚拟摇杆 / 拖动看四周 / 交互按钮 / 模式面板 / 对话按钮
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v3'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => { errs.push(e.message); console.log('pageerror: ' + e.message); });
page.on('console', m => { if (m.type() === 'error') { errs.push('console: ' + m.text()); console.log('console: ' + m.text()); } });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
console.log('env', JSON.stringify(await page.evaluate(() => ({ touch: document.body.classList.contains('touch-device'), compact: document.body.classList.contains('compact'), W: innerWidth, H: innerHeight }))));

// ---------- 第三幕（移动端）
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'm-01-ch3-board.png'), timeout: 120000 });
const joy = await page.evaluate(() => {
  const ch = __app.app.chapters[2], d = ch._debug, fp = d.fp, c = __app.renderer.domElement;
  const ev = (t, x, y, id) => new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true });
  const z0 = fp.S.z;
  c.dispatchEvent(ev('pointerdown', 90, 210, 31));
  window.dispatchEvent(ev('pointermove', 90, 130, 31));
  const jy = { id: fp.S.joy.id, y: +fp.S.joy.y.toFixed(2) };
  for (let i = 0; i < 60; i++) fp.update(1 / 60);
  window.dispatchEvent(ev('pointerup', 90, 130, 31));
  const z1 = fp.S.z, joyAfter = fp.S.joy.id;
  // 右半屏拖动转视角
  const yaw0 = fp.S.yaw;
  c.dispatchEvent(ev('pointerdown', 640, 180, 32));
  window.dispatchEvent(ev('pointermove', 700, 180, 32));
  window.dispatchEvent(ev('pointerup', 700, 180, 32));
  return { jy, moved: +(z0 - z1).toFixed(2), joyAfter, dyaw: +(fp.S.yaw - yaw0).toFixed(3) };
});
console.log('ch3 touch', JSON.stringify(joy));
// 走到座位旁 -> 点「坐下」-> 选模式
const sit = await page.evaluate(() => { const ch = __app.app.chapters[2], d = ch._debug; d.fp.setPose(-10.6, 6.0, -Math.PI / 2, 0); ch.update(0.05); const b = document.getElementById('e3act'); return { shown: !b.classList.contains('hidden'), text: b.textContent, rect: b.getBoundingClientRect().toJSON() }; });
console.log('act btn', JSON.stringify(sit));
await page.locator('#e3act').tap();
await page.waitForTimeout(400);
console.log('after tap sit', JSON.stringify(await page.evaluate(() => ({ phase: __app.app.chapters[2]._debug.S.phase, modeShown: !document.getElementById('e3mode').classList.contains('hidden') }))));
await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, 'm-02-ch3-mode.png'), timeout: 120000 });
await page.locator('#e3mode button[data-mode="fp"]').tap();
await page.waitForTimeout(300);
await page.locator('#t3accel').dispatchEvent('pointerdown', { pointerId: 41, isPrimary: true });
await page.waitForTimeout(120);
const thr = await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const on = d.S.throttle; for (let i = 0; i < 60; i++) d.step(1 / 60); return { mode: d.S.mode, throttle: on, v: +d.S.v.toFixed(2), p: +d.S.p.toFixed(3) }; });
await page.locator('#t3accel').dispatchEvent('pointerup', { pointerId: 41, isPrimary: true });
console.log('ch3 fp throttle', JSON.stringify(thr));

// ---------- 第四幕（移动端）
await page.evaluate(() => { __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 180000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'm-03-ch4-corridor.png'), timeout: 120000 });
const c4joy = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp, c = __app.renderer.domElement;
  const ev = (t, x, y, id) => new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true });
  const z0 = fp.S.z; c.dispatchEvent(ev('pointerdown', 90, 210, 51)); window.dispatchEvent(ev('pointermove', 90, 140, 51));
  for (let i = 0; i < 60; i++) fp.update(1 / 60);
  window.dispatchEvent(ev('pointerup', 90, 140, 51));
  // 跑一段到柜顶酒瓶附近（真实触控摇杆 + 转向）
  fp.setPose(1.2, 26.9, -2.28, 0.04); ch.update(0.05);
  return { moved: +(z0 - fp.S.z).toFixed(2), act: document.getElementById('s4act').textContent, actShown: !document.getElementById('s4act').classList.contains('hidden') };
});
console.log('ch4 touch', JSON.stringify(c4joy));
await page.waitForTimeout(1000);
await page.screenshot({ path: resolve(shots, 'm-04-ch4-bottle.png'), timeout: 120000 });
await page.locator('#s4act').tap();
await page.waitForTimeout(300);
console.log('ch4 bottle tapped', JSON.stringify(await page.evaluate(() => ({ held: __app.app.chapters[3]._debug.P.held, itemShown: !document.getElementById('s4item').classList.contains('hidden') }))));
// 对话（点“继续”）
await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.goTalk(); for (let i = 0; i < 3; i++) ch.update(0.1); });
await page.waitForTimeout(800);
await page.screenshot({ path: resolve(shots, 'm-05-ch4-talk.png'), timeout: 120000 });
for (let i = 0; i < 8; i++) { if (!(await page.locator('#s4dlgNext').isVisible().catch(() => false))) break; await page.locator('#s4dlgNext').tap(); await page.waitForTimeout(150); }
console.log('after dlg taps', JSON.stringify(await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.fp.setPose(0, -9.2, 0, 0.16); ch.update(0.05); return { phase: d.S.phase, act: document.getElementById('s4act').textContent, actShown: !document.getElementById('s4act').classList.contains('hidden'), dlgHidden: document.getElementById('s4dlg').classList.contains('hidden') }; })));
await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, 'm-06-ch4-control.png'), timeout: 120000 });
await page.locator('#s4act').tap();
await page.waitForTimeout(300);
console.log('after tap smash', JSON.stringify(await page.evaluate(() => ({ phase: __app.app.chapters[3]._debug.S.phase }))));
console.log('ERR', errs.length ? errs.join(' | ') : 'none');
await browser.close();