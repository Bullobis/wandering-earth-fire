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
console.log('enter', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { phase: d.S.phase, stage: d.P.stage, fp: d.fp.S.enabled, pos: [+d.fp.S.x.toFixed(2), +d.fp.S.z.toFixed(2)], gate: d.gateFar.position.x, act: document.getElementById('s4act').textContent, actHidden: document.getElementById('s4act').classList.contains('hidden') }; })));

// 走廊：行走 + 拿柜顶酒瓶 + 闸门初始不可通过（z 上限 42.64）
const cor = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  const z0 = fp.S.z; fp.setKey('f', true); for (let i = 0; i < 60; i++) fp.update(1 / 60); fp.setKey('f', false);
  const z1 = fp.S.z;
  // 试图穿过未解锁的远端闸门：向后（+z）走 3 秒
  fp.setPose(0, 42.0, Math.PI, 0); fp.setKey('f', true); for (let i = 0; i < 180; i++) fp.update(1 / 60); fp.setKey('f', false);
  const gateStopZ = +fp.S.z.toFixed(2);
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
  return { walked: +(z0 - z1).toFixed(2), gateStopZ, wallX: +wallX.toFixed(2), face, actShown, held: d.P.held, itemShown: !document.getElementById('s4item').classList.contains('hidden') };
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
  return { act, actHidden, phase: d.S.phase, pos: [+fp.S.x.toFixed(1), +fp.S.z.toFixed(1)], evaVisible: d.evaGrp.visible, bones: d.tmBones ? Object.keys(d.tmBones) : null };
});
console.log('eva0', JSON.stringify(eva0));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-03-eva.png'), timeout: 120000 });

// 出舱：A 拉杆 -> 队友步行走向 B（中途抓拍步态）-> 自动步骤完成 -> 确认读数 -> 回 A 合旁路 -> 提示返回气闸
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
  for (let i = 0; i < 12; i++) ch.update(0.1);       // 1.2s，走到半路
  const tm = d.teammate.position, b = d.tmBones;
  const mid = { tm: [+tm.x.toFixed(2), +tm.z.toFixed(2)], yaw: +d.teammate.rotation.y.toFixed(2), legL: +(b ? b.legL.userData.ang : 0).toFixed(2), legR: +(b ? b.legR.userData.ang : 0).toFixed(2) };
  fp.setPose(196.6, 3.2, 0.60, -0.02);
  return { afterA, mid };
});
console.log('evaRun', JSON.stringify(evaRun));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-04b-walk.png'), timeout: 120000 });
const evaRun2 = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  for (let i = 0; i < 55; i++) ch.update(0.1);       // 共 6.7s > 6.4s 自动步骤
  const tm = d.teammate.position;
  const afterAuto = { step: d.P.evaStep, tm: [+tm.x.toFixed(2), +tm.z.toFixed(2)] };
  // B 确认读数
  fp.setPose(186.6, -6.0, 0, 0); ch.update(0.016);
  const actB = document.getElementById('s4act').textContent, actBHidden = document.getElementById('s4act').classList.contains('hidden');
  fp.setPose(187.0, -5.3, -0.9, 0.0); ch.update(0.016);
  return { afterAuto, actB, actBHidden };
});
console.log('evaRun2', JSON.stringify(evaRun2));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-05-panelB.png'), timeout: 120000 });
const evaFin = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setPose(186.6, -6.0, 0, 0); ch.update(0.016); d.onInteract(); const s2 = { step: d.P.evaStep };
  fp.setPose(213, -3.3, 0, 0); ch.update(0.016); d.onInteract(); const s3 = { step: d.P.evaStep, phase: d.S.phase, obj: document.getElementById('s4objTitle').textContent + ' / ' + document.getElementById('s4objSub').textContent };
  for (let i = 0; i < 4; i++) ch.update(0.2);
  // 走回气闸舱门
  fp.setPose(200, 12.0, 0, 0); ch.update(0.016);
  const actRet = document.getElementById('s4act').textContent, actRetHidden = document.getElementById('s4act').classList.contains('hidden');
  return { s2, s3, actRet, actRetHidden, phase: d.S.phase };
});
console.log('evaFin', JSON.stringify(evaFin));
await page.waitForTimeout(1300);
await page.screenshot({ path: resolve(shots, 'c4-06-eva-return.png'), timeout: 120000 });

// 返回气闸 -> 回到 A 区走廊（第一人称自己走；不瞬移到主控站）
const back = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  d.onInteract(); ch.update(0.05); ch.update(0.05);
  const r = { phase: d.S.phase, stage: d.P.stage, gateOpen: d.P.gateOpen, pos: [+fp.S.x.toFixed(2), +fp.S.z.toFixed(2)], yaw: +fp.S.yaw.toFixed(2), obj: document.getElementById('s4objTitle').textContent };
  for (let i = 0; i < 8; i++) ch.update(0.1);     // 闸门滑开动画
  return { ...r, gateX: +d.gateFar.position.x.toFixed(2), gateVisible: d.gateFar.visible };
});
console.log('back', JSON.stringify(back));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-07-corridor-return.png'), timeout: 120000 });

// 用 fp 实际行走（不渲染）验证 rooms 连通性：走廊 → 门洞 → leg1 → leg2 → leg3 → 主控站后门 → 主控站
const walkRooms = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  const walk = (yaw, secs) => { fp.S.yaw = yaw; fp.S.pitch = 0; fp.setKey('f', true); for (let i = 0; i < Math.round(secs * 60); i++) fp.update(1 / 60); fp.setKey('f', false); };
  const P = () => [+fp.S.x.toFixed(2), +fp.S.z.toFixed(2)];
  fp.setPose(0, 10.4, Math.PI, 0);
  walk(Math.PI, 9);            // 沿走廊向 +z 走到头
  const a = P();
  ch.update(0.02);            // 进入连接通道（stage → passage）
  const stage1 = d.P.stage;
  walk(-Math.PI / 2, 5);      // +x 走到 leg2
  const b = P();
  fp.setPose(13.62, 45.0, 0, 0); walk(0, 13);   // 沿 leg2 向 -z
  const c = P();
  fp.setPose(13.62, -1.0, Math.PI / 2, 0); walk(Math.PI / 2, 5);  // 沿 leg3 向 -x
  const dd = P();
  fp.setPose(0, -1.0, 0, 0); walk(0, 1.2);      // 穿过主控站后门向 -z
  const e = P();
  ch.update(0.02);
  const stage2 = d.P.stage, obj2 = document.getElementById('s4objTitle').textContent;
  return { a, b, c, d: dd, e, stage1, stage2, obj2 };
});
console.log('walkRooms', JSON.stringify(walkRooms));
// 走进主控站视角检查（门口 / 主控室内）
await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.fp.setPose(0, -2.6, 0, 0.02); ch.update(0.02); });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-08-door.png'), timeout: 120000 });
await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.fp.setPose(6.2, 45.5, -Math.PI / 2, 0); ch.update(0.02); });
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-09-passage1.png'), timeout: 120000 });
await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.fp.setPose(13.62, 30, 0, 0); ch.update(0.02); });
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-10-passage2.png'), timeout: 120000 });
await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; d.fp.setPose(6, -0.5, Math.PI / 2, 0); ch.update(0.02); });
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-11-passage3.png'), timeout: 120000 });

// 走到 MOSS 面前触发对话（第一人称原位，机位不跳切）
const talk = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setPose(0, -5.0, 0, 0.02); ch.update(0.02);
  const before = { phase: d.S.phase, stage: d.P.stage };
  fp.setPose(0, -5.6, 0, 0.02); ch.update(0.02);
  const cam = d.camera.position.toArray().map(v => +v.toFixed(2));
  return { before, phase: d.S.phase, talkFix: [+d.P.talkX.toFixed(2), +d.P.talkZ.toFixed(2)], cam, dlgShown: !document.getElementById('s4dlg').classList.contains('hidden'), who: document.getElementById('s4dlgWho').textContent, txt: document.getElementById('s4dlgTxt').textContent };
});
console.log('talk', JSON.stringify(talk));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-12-talk.png'), timeout: 120000 });

// 对话（对话中尝试向前走：应被锁在原地）-> 主控站 -> 拿台面酒瓶 -> 对准 MOSS
const ctrl = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setKey('f', true); for (let i = 0; i < 3; i++) ch.update(0.1); fp.setKey('f', false);
  const lockedAt = [+fp.S.x.toFixed(2), +fp.S.z.toFixed(2)];
  let n = 0; while (d.S.phase === 'talk' && n < 12) { d.advanceDialogue(); n++; }
  const afterDlg = { phase: d.S.phase, n, fp: fp.S.enabled, pos: [+fp.S.x.toFixed(2), +fp.S.z.toFixed(2)] };
  fp.setPose(0, -9.2, 0, 0.16); ch.update(0.016);
  const act = document.getElementById('s4act').textContent;
  return { lockedAt, afterDlg, act, held: d.P.held, phase: d.S.phase, cam: d.camera.position.toArray().map(v => +v.toFixed(2)) };
});
console.log('ctrl', JSON.stringify(ctrl));
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'c4-13-control.png'), timeout: 120000 });

// 拿台面酒瓶
const pick = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug, fp = d.fp;
  fp.setPose(1.45, -13.6, 0, 0.25); ch.update(0.016);
  const act = document.getElementById('s4act').textContent;
  d.onInteract(); ch.update(0.016);
  fp.setPose(0, -9.2, 0, 0.16); ch.update(0.016);
  return { act, held: d.P.held, act2: document.getElementById('s4act').textContent };
});
console.log('pick', JSON.stringify(pick));

// 砸 MOSS
const smashMid = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  d.onInteract(); const ph = d.S.phase;
  ch.update(0.11); ch.update(0.11); ch.update(0.11);
  return { ph, phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), hit: d.P.smashHit };
});
console.log('smashMid', JSON.stringify(smashMid));
await page.screenshot({ path: resolve(shots, 'c4-14-throw.png'), timeout: 120000 });
const smashEnd = await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug;
  ch.update(0.11); ch.update(0.11);
  const hit = { phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), hit: d.P.smashHit, dead: d.P.mossDead, toast: document.getElementById('s4toast').textContent };
  ch.update(0.3); ch.update(0.3); ch.update(0.3);
  return { hit, phase: d.S.phase, smashT: +d.P.smashT.toFixed(2), flash: document.getElementById('s4flash').style.opacity };
});
console.log('smashEnd', JSON.stringify(smashEnd));
await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, 'c4-15-moss-dead.png'), timeout: 120000 });
const toAim = await page.evaluate(() => { const ch = __app.app.chapters[3], d = ch._debug; ch.update(0.5); ch.update(0.5); return { phase: d.S.phase, left: +d.S.timeLeft.toFixed(1), interior: d.interior.visible, station: d.station.visible }; });
console.log('toAim', JSON.stringify(toAim));
await page.waitForTimeout(1400);
await page.screenshot({ path: resolve(shots, 'c4-16-aim.png'), timeout: 120000 });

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
await page.screenshot({ path: resolve(shots, 'c4-17-ignite.png'), timeout: 120000 });
const fin = await page.evaluate(() => { const d = __app.app.chapters[3]._debug; let n = 0; while (d.S.phase === 'ignite' && n < 300) { d.aimStep(0.05); n++; } return { phase: d.S.phase, n }; });
console.log('fin', JSON.stringify(fin));
await page.waitForTimeout(2000);
console.log('ending', JSON.stringify(await page.evaluate(() => ({ screen: __app.app.screen, endingShown: !document.getElementById('ending').classList.contains('hidden'), stats: document.getElementById('endingStats').innerText.replace(/\s+/g, ' ') }))));
await page.screenshot({ path: resolve(shots, 'c4-18-ending.png'), timeout: 120000 });
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();