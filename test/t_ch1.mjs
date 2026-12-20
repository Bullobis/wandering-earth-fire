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
await page.evaluate(() => { __app.gotoStory(0); });
await page.waitForTimeout(200);
const t0 = Date.now();
await page.click('#storyBtn');
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[0], null, { timeout: 180000 });
console.log('ch1 built in', Date.now() - t0, 'ms');
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(shots, 'v03-ch1-start.png'), timeout: 180000 });
console.log('ch1 info', await page.evaluate(() => { const c = __app.app.chapters[0]._debug; return { phase: c.effects.running, cam: c.camera.position.toArray().map(v => Math.round(v)), calls: __app.renderer.info.render.calls, tris: __app.renderer.info.render.triangles }; }));
// 拆解
await page.evaluate(() => document.getElementById('h1explode').click());
await page.waitForTimeout(400);
await page.evaluate(() => { const c = __app.app.chapters[0]._debug; c.explode.setExploded(true, { immediate: true }); });
await page.waitForTimeout(1500);
await page.screenshot({ path: resolve(shots, 'v04-ch1-exploded.png'), timeout: 180000 });
// 点击一个真实部件：把屏幕坐标投到某个部件上？先直接测试 pickPartId 显示
await page.evaluate(() => { __app.app.chapters[0]._debug.pickPartId('base-buttress'); });
await page.waitForTimeout(600);
await page.screenshot({ path: resolve(shots, 'v05-ch1-info.png'), timeout: 180000 });
// 模拟点击拾取：找到 shell-mid 的屏幕位置
const hit = await page.evaluate(() => {
  const d = __app.app.chapters[0]._debug; const rec = d.scene && null; return null;
});
// 真实鼠标点击：点击画面中心
await page.mouse.click(640, 380);
await page.waitForTimeout(1200);
console.log('after center click info:', await page.evaluate(() => ({ label: document.getElementById('h1label').textContent, found: [...__app.app.chapters[0]._debug.found] })));
// 定位全部并点火
await page.evaluate(() => { __app.app.chapters[0]._debug.debugLocateAll(); });
await page.waitForTimeout(500);
await page.screenshot({ path: resolve(shots, 'v06-ch1-located.png'), timeout: 180000 });
await page.evaluate(() => document.getElementById('h1ignite').click());
await page.waitForTimeout(500);
// 快进点火序列
for (let k = 0; k < 6; k++) {
  await page.evaluate(() => { const ch = __app.app.chapters[0]; const d = ch._debug; for (let i = 0; i < 30; i++) ch.update(0.05, true); });
  await page.waitForTimeout(120);
  if (k === 1) await page.screenshot({ path: resolve(shots, 'v07-ch1-ignite.png'), timeout: 180000 });
  if (k === 3) await page.screenshot({ path: resolve(shots, 'v08-ch1-plume.png'), timeout: 180000 });
}
await page.waitForTimeout(1500);
console.log('screen after ignite', await page.evaluate(() => ({ screen: __app.app.screen, storyTitle: document.getElementById('storyTitle').textContent, unlocked: __app.app.unlocked })));
await page.screenshot({ path: resolve(shots, 'v09-story2.png') });
console.log('ERRORS', errors.length ? errors : 'none');
await browser.close();
