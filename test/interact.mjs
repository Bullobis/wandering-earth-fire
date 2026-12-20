import { chromium, devices } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-冰原运载.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
// 触屏
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const mp = await ctx.newPage(); const merr=[]; mp.on('pageerror', e => merr.push(e.message));
await mp.goto(pathToFileURL(file).href, { waitUntil: 'load' }); await mp.waitForTimeout(900);
await mp.tap('#startBtn'); await mp.waitForTimeout(500);
const t1 = await mp.evaluate(() => {
  const g = __iceDrive; const btn = document.querySelector('.tbtn[data-act="accel"]');
  btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 11 }));
  const down = g.touch.up; const v0 = g.S.v;
  for (let i=0;i<120;i++) g.physics(1/60);
  const v1 = g.S.v;
  btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11 }));
  return { down, v0, v1: +v1.toFixed(1), upAfter: g.touch.up };
});
console.log('touch accel', t1);
const t2 = await mp.evaluate(() => {
  const g = __iceDrive, S = g.S; const rock = g.worldState.rocks[0];
  S.mode = 'playing'; S.v = 40; S.hull = 100; S.hitCd = 0; S.boost = 50;
  // 把车放到冰岩前并沿朝向撞上去
  S.x = rock.x; S.z = rock.z - (rock.r + 20); S.yaw = 0; // 朝 +Z
  g.keys.up = true;
  for (let i=0;i<90 && S.hull===100;i++) g.physics(1/60);
  g.keys.up = false;
  const hullAfterRock = S.hull; const vAfterRock = +S.v.toFixed(1);
  // 拾取补给
  const pk = g.worldState.pickups.find(p => p.active); S.x = pk.x; S.z = pk.z; S.hull = 60; S.boost = 10; S.hitCd = 5; S.timeLeft = 40;
  g.physics(1/60);
  const pick = { active: pk.active, hull: S.hull, boost: S.boost, vis: pk.grp.visible };
  // 偏离航道
  S.x = 1200; S.z = -1200; S.v = 20; S.timeLeft = 40; g.keys.up = true;
  for (let i=0;i<30;i++) g.physics(1/60); g.keys.up=false;
  const off = { offRoute: S.offRoute, warnHidden: document.getElementById('warn').classList.contains('hidden'), v: +S.v.toFixed(1) };
  // 检查点 & 抵达
  S.x = g.worldState.gates[0].p.x; S.z = g.worldState.gates[0].p.z; S.cp = 0; S.timeLeft = 30; g.physics(1/60);
  const cp1 = { cp: S.cp, left: +S.timeLeft.toFixed(1) };
  return { hullAfterRock, vAfterRock, pick, off, cp1 };
});
console.log('logic', JSON.stringify(t2));
// 刷新回菜单再验证静态判定
await mp.screenshot({ path: 'shots/35-mobile.png' });
console.log('merr', merr);
await browser.close();
