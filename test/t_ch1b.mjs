import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.log('pageerror: ' + e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.gotoStory(0); });
await page.waitForTimeout(200);
await page.evaluate(() => document.getElementById('storyBtn').click());
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[0], null, { timeout: 180000 });
await page.waitForTimeout(500);
console.log('A', await page.evaluate(() => { const d = __app.app.chapters[0]._debug; return { phase: d.phase, found: d.found.size }; }));
await page.evaluate(() => { __app.app.chapters[0]._debug.debugLocateAll(); });
console.log('B', await page.evaluate(() => ({ disabled: document.getElementById('h1ignite').disabled, phase: __app.app.chapters[0]._debug.phase })));
await page.evaluate(() => document.getElementById('h1ignite').click());
console.log('C', await page.evaluate(() => { const d = __app.app.chapters[0]._debug; return { phase: d.phase, running: d.effects.running, el: d.effects.elapsedMs }; }));
for (let k = 0; k < 8; k++) {
  const r = await page.evaluate(() => { const ch = __app.app.chapters[0]; const d = ch._debug; for (let i = 0; i < 25; i++) ch.update(0.05, true); return { phase: d.phase, running: d.effects.running, el: Math.round(d.effects.elapsedMs), screen: __app.app.screen }; });
  console.log('loop', k, r);
}
await page.waitForTimeout(1200);
console.log('final', await page.evaluate(() => ({ screen: __app.app.screen, title: document.getElementById('storyTitle').textContent, unlocked: __app.app.unlocked })));
await browser.close();
