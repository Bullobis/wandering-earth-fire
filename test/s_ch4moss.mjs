// 视觉校准：MOSS 550W 模型接入后的第四幕截图（只截图，不做断言）
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const file = resolve('../流浪地球-火种.html');
const shots = resolve('./shots/v3m'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--window-size=960,600'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const snap = async (n) => { await page.waitForTimeout(900); await page.screenshot({ path: resolve(shots, n), timeout: 180000 }); console.log('shot', n); };
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 240000 });
await page.waitForTimeout(2500);
// 1 走廊起点
console.log(JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { hasMoss: !!d.moss, hall: !!d.mossHall, eyeW: d.mossEyeWorld.toArray().map(v => +v.toFixed(2)) }; })));
await snap('a1-corridor-start.png');
// 2 走廊中段：看吊装的白色 MOSS（从 z=24 向 -z 看，镜头略抬）
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.fp.setPose(1.1, 24.5, 0.18, 0.16); d.camera; });
for (let i = 0; i < 2; i++) await page.evaluate(() => __app.app.chapters[3].update(0.016));
await snap('a2-corridor-moss.png');
// 3 主控站对话视角
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.goTalk(); for (let i = 0; i < 12; i++) __app.app.chapters[3].update(0.3); });
console.log('talk?', JSON.stringify(await page.evaluate(() => __app.app.chapters[3]._debug.S.phase)));
await snap('a3-talk.png');
// 4 对话结束 → 主控站自由视角
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; for (let i = 0; i < 8; i++) d.advanceDialogue(); for (let i = 0; i < 4; i++) __app.app.chapters[3].update(0.05); d.fp.setPose(0, -12.2, 0.015, 0.2); d.P.held = true; __app.app.chapters[3].update(0.016); });
console.log('ctrl?', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { ph: d.S.phase, act: document.getElementById('s4act').textContent }; })));
await snap('a4-control.png');
// 5 近距离看 MOSS 机身
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.fp.setPose(-1.6, -15.0, -0.42, 0.42); __app.app.chapters[3].update(0.016); });
await snap('a5-moss-close.png');
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.fp.setPose(1.7, -9.6, 0.35, 0.12); __app.app.chapters[3].update(0.016); });
await snap('a6-moss-side.png');
// 6 砸瓶 → 命中火焰
await page.evaluate(() => { const d = __app.app.chapters[3]._debug; d.fp.setPose(0, -9.2, 0.0, 0.05); __app.app.chapters[3].update(0.016); d.startSmash(); for (let i = 0; i < 30; i++) __app.app.chapters[3].update(0.05); });
console.log('smash?', JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[3]._debug; return { ph: d.S.phase, hit: d.P.smashHit, dead: d.P.mossDead }; })));
await snap('a7-smash-fire.png');
await page.evaluate(() => { for (let i = 0; i < 12; i++) __app.app.chapters[3].update(0.05); });
await snap('a8-fire-later.png');
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();