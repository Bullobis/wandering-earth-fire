import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html'); const shots = resolve('./shots/mobile');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const W = parseInt(process.argv[2] || '800', 10), H = parseInt(process.argv[3] || '360', 10), tag = process.argv[4] || 'L';
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => { errs.push(e.message); console.log('pageerror: ' + e.message); });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.waitForTimeout(600);
console.log('classes', await page.evaluate(() => document.body.className));
await page.screenshot({ path: resolve(shots, tag + '1-title.png'), timeout: 120000 });
await page.locator('#startStoryBtn').tap(); await page.waitForTimeout(1200);
await page.screenshot({ path: resolve(shots, tag + '2-story.png'), timeout: 120000 });
await page.locator('#storyBtn').tap();
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[0], null, { timeout: 180000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, tag + '3-hud1-collapsed.png'), timeout: 120000 });
await page.locator('#h1toggle').tap(); await page.waitForTimeout(400);
await page.screenshot({ path: resolve(shots, tag + '4-hud1-expanded.png'), timeout: 120000 });
console.log('h1 state', JSON.stringify(await page.evaluate(() => ({ open: document.querySelector('.h1-obj').classList.contains('open'), toggle: document.getElementById('h1toggle').textContent, listVisible: getComputedStyle(document.getElementById('h1list')).display }))));
// tap a part on the canvas center to verify picking by touch
const box = await page.locator('#c').boundingBox();
await page.touchscreen.tap(Math.round(W * 0.5), Math.round(H * 0.55));
await page.waitForTimeout(500);
console.log('after tap', JSON.stringify(await page.evaluate(() => ({ infoHidden: document.getElementById('h1info').classList.contains('hidden'), label: document.getElementById('h1label').textContent }))));
await page.screenshot({ path: resolve(shots, tag + '5-hud1-picked.png'), timeout: 120000 });
await page.locator('#h1toggle').tap(); await page.waitForTimeout(200);
console.log('collapsed again', await page.evaluate(() => getComputedStyle(document.getElementById('h1list')).display));
// ch2 .. ch4
for (const [i, name, wait] of [[1, '6-hud2', 2500], [2, '7-hud3', 2000], [3, '8-hud4', 2500]]) {
  await page.evaluate((i) => { __app.gainUnlock(4); __app.playNow(i); }, i);
  await page.waitForFunction((i) => window.__app.app.screen === 'play' && window.__app.app.chapters[i], i, { timeout: 180000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: resolve(shots, tag + name + '.png'), timeout: 120000 });
}
// tap the lock button in ch4 for 1s to ensure pointer events work through touch
console.log('ERR', errs.length ? errs.join(' | ') : 'none');
await browser.close();
