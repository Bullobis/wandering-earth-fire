import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 480 } });
page.on('console', m => console.log('[console]', m.type(), m.text().slice(0, 300)));
page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 500)));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
for (let i = 0; i < 10; i++) {
  await page.waitForTimeout(6000);
  const st = await page.evaluate(() => ({ app: !!window.__app, screen: window.__app && window.__app.app && window.__app.app.screen, load: (document.getElementById('loadTxt') || {}).textContent, loadScreen: !!window.__app }));
  console.log(i, JSON.stringify(st));
  if (st.screen === 'title') break;
}
await browser.close();
