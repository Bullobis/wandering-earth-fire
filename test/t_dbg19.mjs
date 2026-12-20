import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
const shot = async (p, name) => { await page.evaluate((p) => { const ch = __app.app.chapters[2], d = ch._debug; d.S.p = p; d.S.v = 0.6; d.S.throttle = false; d.S.phase = 'climb'; d.S.timeLeft = 40; d.S.ringNext = 3; ch.update(0.016); d.updateCamera(0, true); ch.update(0.016); __app.renderer.render(d.scene, d.camera); }, p); await page.waitForTimeout(250); await page.evaluate(() => { const d = __app.app.chapters[2]._debug; __app.renderer.render(d.scene, d.camera); }); await page.screenshot({ path: resolve('./shots/v2/' + name), timeout: 120000 }); };
await shot(0.90, 'v21-ch3-p90.png');


await browser.close();
