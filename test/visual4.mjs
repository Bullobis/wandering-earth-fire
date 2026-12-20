import { chromium, devices } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-冰原运载.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
// 桌面端：检查路灯修复 + 失败结算 + 暂停
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs=[]; page.on('pageerror', e => errs.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load' }); await page.waitForTimeout(1000);
await page.click('#startBtn'); await page.waitForTimeout(700);
await page.evaluate(() => { const g = __iceDrive; const p = g.routeCurve.getPointAt(0.5), tan = g.routeCurve.getTangentAt(0.5); g.S.x=p.x; g.S.z=p.z; g.S.yaw=Math.atan2(tan.x,tan.z); g.S.v=30; g.snapCamera(); });
await page.waitForTimeout(1100); await page.screenshot({ path: 'shots/30-mid.png' });
await page.keyboard.press('KeyP'); await page.waitForTimeout(500); await page.screenshot({ path: 'shots/31-pause.png' });
await page.keyboard.press('KeyP'); await page.waitForTimeout(300);
await page.evaluate(() => { __iceDrive.S.timeLeft = 0.01; }); await page.waitForTimeout(1600); await page.screenshot({ path: 'shots/32-fail.png' });
console.log('fail result:', await page.evaluate(() => ({mode: __iceDrive.S.mode, title: document.getElementById('resTitle').textContent, sub: document.getElementById('resSub').textContent})));
await page.close();
// 手机端
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const mp = await ctx.newPage();
const merr=[]; mp.on('pageerror', e => merr.push(e.message));
await mp.goto(pathToFileURL(file).href, { waitUntil: 'load' }); await mp.waitForTimeout(1200);
await mp.screenshot({ path: 'shots/33-mobile-menu.png' });
await mp.tap('#startBtn'); await mp.waitForTimeout(900);
await mp.evaluate(() => { const g = __iceDrive; const p = g.routeCurve.getPointAt(0.05), tan = g.routeCurve.getTangentAt(0.05); g.S.x=p.x; g.S.z=p.z; g.S.yaw=Math.atan2(tan.x,tan.z); g.S.v=40; g.snapCamera(); });
await mp.waitForTimeout(1000); await mp.screenshot({ path: 'shots/34-mobile-play.png' });
console.log('mobile', await mp.evaluate(() => ({cls: document.body.className, touchDisplay: getComputedStyle(document.getElementById('touch')).display, mode: __iceDrive.S.mode, w: innerWidth, h: innerHeight})));
console.log('errs', errs, merr);
await browser.close();
