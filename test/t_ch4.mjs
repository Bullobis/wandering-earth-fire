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
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 180000 });
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(shots, 'c4-01-corridor.png'), timeout: 120000 });
console.log('enter', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { phase: d.S.phase, fp: d.fp.S.enabled, pos: [+d.fp.S.x.toFixed(2), +d.fp.S.z.toFixed(2)], act: document.getElementById('s4act').textContent, actHidden: document.getElementById('s4act').classList.contains('hidden') }; })));

// 走廊：行走 + 拿柜顶酒瓶
const cor = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  const z0 = fp.S.z; fp.setKey('f', true); for (let i = 0; i < 60; i++) fp.update(1 / 60); fp.setKey('f', false);
  const z1 = fp.S.z;
  // 撞右侧墙
  fp.setPose(2.0, 20, 0, 0); fp.setKey('r', true); for (let i = 0; i < 90; i++) fp.update(1 / 60); fp.setKey('r', false);
  const wallX = fp.S.x;
  // 走到柜顶酒瓶旁（面向 +x）
  fp.setPose(1.2, 26.9, -2.28, 0.04);
  const face = fp.facing(2.5, 1.8, 28, 3.2, 0.25);
  ch.update(0.016);
  const actShown = !document.getElementById('s4act').classList.contains('hidden');
  d.onInteract();
  ch.update(0.016);
  return { walked: +(z0 - z1).toFixed(2), wallX: +wallX.toFixed(2), face, actShown, held: d.P.held, itemShown: !document.getElementById('s4item').classList.contains('hidden') };
});
console.log('corridor', JSON.stringify(cor));
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-02-bottle.png'), timeout: 120000 });

// 舱门 -> 出舱
const eva0 = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setPose(0, 10.2, 0, 0); ch.update(0.016);
  const act = document.getElementById('s4act').textContent, actHidden = document.getElementById('s4act').classList.contains('hidden');
  d.onInteract(); ch.update(0.05); ch.update(0.05);
  return { act, actHidden, phase: d.S.phase, pos: [+fp.S.x.toFixed(1), +fp.S.z.toFixed(1)], evaVisible: d.evaGrp.visible };
});
console.log('eva0', JSON.stringify(eva0));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-03-eva.png'), timeout: 120000 });

// 出舱：A 拉杆 -> 队友自动走向 B -> 确认读数 -> 回 A 合旁路 -> 对话
const evaA = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setPose(213, -3.3, 0, -0.04); ch.update(0.016);
  const actA = document.getElementById('s4act').textContent, actHidden = document.getElementById('s4act').classList.contains('hidden');
  return { actA, actHidden, step: d.P.evaStep };
});
console.log('evaA', JSON.stringify(evaA));
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-04-panelA.png'), timeout: 120000 });
const evaRun = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  d.onInteract(); const afterA = { step: d.P.evaStep, autoT: +d.P.autoT.toFixed(2) };
  for (let i = 0; i < 7; i++) ch.update(0.5);
  const tm = d.teammate.position;
  const afterAuto = { step: d.P.evaStep, tm: [+tm.x.toFixed(1), +tm.z.toFixed(1)] };
  // B 确认读数
  fp.setPose(186.6, -6.0, 0, 0); ch.update(0.016);
  const actB = document.getElementById('s4act').textContent, actBHidden = document.getElementById('s4act').classList.contains('hidden');
  return { afterA, afterAuto, actB, actBHidden };
});
console.log('evaRun', JSON.stringify(evaRun));
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-05-panelB.png'), timeout: 120000 });
const evaFin = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  d.onInteract(); const s2 = { step: d.P.evaStep };
  fp.setPose(213, -3.3, 0, 0); ch.update(0.016); d.onInteract(); const s3 = { step: d.P.evaStep, phase: d.S.phase };
  for (let i = 0; i < 4; i++) ch.update(0.2);
  return { s2, s3, dlgShown: !document.getElementById('s4dlg').classList.contains('hidden'), who: document.getElementById('s4dlgWho').textContent, txt: document.getElementById('s4dlgTxt').textContent };
});
console.log('evaFin', JSON.stringify(evaFin));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-06-talk.png'), timeout: 120000 });

// 对话 -> 主控站 -> 拿台面酒瓶 -> 对准 MOSS
const ctrl = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  let n = 0; while (d.S.phase === 'talk' && n < 12) { d.advanceDialogue(); n++; }
  const afterDlg = { phase: d.S.phase, n, fp: fp.S.enabled };
  fp.setPose(0, -9.2, 0, 0.16); ch.update(0.016);
  const act = document.getElementById('s4act').textContent;
  return { afterDlg, act, held: d.P.held, phase: d.S.phase, cam: d.camera.position.toArray().map(v => +v.toFixed(2)) };
});
console.log('ctrl', JSON.stringify(ctrl));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-07-control.png'), timeout: 120000 });

// 砸 MOSS
const smashMid = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  d.onInteract(); const ph = d.S.phase;
  ch.update(0.11); ch.update(0.11); ch.update(0.11);
  return { ph, phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), hit: d.P.smashHit };
});
console.log('smashMid', JSON.stringify(smashMid));
await page.screenshot({ path: resolve(shots, 'c4-08-throw.png'), timeout: 120000 });
const smashEnd = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  ch.update(0.11); ch.update(0.11);
  const hit = { phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), hit: d.P.smashHit, dead: d.P.mossDead, toast: document.getElementById('s4toast').textContent };
  ch.update(0.3); ch.update(0.3); ch.update(0.3);
  return { hit, phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), flash: document.getElementById('s4flash').style.opacity };
});
console.log('smashEnd', JSON.stringify(smashEnd));
await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, 'c4-09-moss-dead.png'), timeout: 120000 });
const toAim = await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; ch.update(0.5); ch.update(0.5); return { phase: d.S.phase, left: +d.S.timeLeft.toFixed(1), interior: d.interior.visible, station: d.station.visible }; });
console.log('toAim', JSON.stringify(toAim));
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-10-aim.png'), timeout: 120000 });

// 瞄准锁定
const lock = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug; const W = innerWidth, H = innerHeight;
  if (!d.S.targetPx) d.aimStep(0.02);
  const aim = () => d.setPointer((d.S.targetPx.x / W) * 2 - 1, -((d.S.targetPx.y / H) * 2 - 1));
  for (let i = 0; i < 60; i++) { aim(); d.aimStep(0.02); }
  const tp = d.S.targetPx; const rxPx = (d.S.rx * 0.5 + 0.5) * W, ryPx = (-d.S.ry * 0.5 + 0.5) * H;
  const before = { dist: +Math.hypot(rxPx - tp.x, ryPx - tp.y).toFixed(1), r: +tp.r.toFixed(1), lock: +d.S.lock.toFixed(1), lockTxt: document.getElementById('s4lockTxt').textContent };
  d.keys.lockKey = true; let steps = 0;
  while (d.S.phase === 'aim' && steps < 500) { aim(); d.aimStep(0.025); steps++; }
  return { before, steps, phase: d.S.phase, lock: +d.S.lock.toFixed(1), timeLeft: +d.S.timeLeft.toFixed(1) };
});
console.log('lock', JSON.stringify(lock));
await page.waitForTimeout(800);
await page.screenshot({ path: resolve(shots, 'c4-11-ignite.png'), timeout: 120000 });
const fin = await page.evaluate(() => { const d = __app.app.chapters[3]._debug; let n = 0; while (d.S.phase === 'ignite' && n < 300) { d.aimStep(0.05); n++; } return { phase: d.S.phase, n }; });
console.log('fin', JSON.stringify(fin));
await page.waitForTimeout(2000);
console.log('ending', JSON.stringify(await page.evaluate(() => ({ screen: __app.app.screen, endingShown: !document.getElementById('ending').classList.contains('hidden'), stats: document.getElementById('endingStats').innerText.replace(/\s+/g, ' ') }))));
await page.screenshot({ path: resolve(shots, 'c4-12-ending.png'), timeout: 120000 });
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();