import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-冰原运载.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const m = await page.evaluate(() => {
  const g = window.__iceDrive; const info = g.renderer.info;
  return { topY: g.worldState.topY, engineRadius: g.worldState.engineRadius, calls: info.render.calls, tris: info.render.triangles, routeLen: g.routeCurve.getLength(), rocks: g.worldState.rocks.length, gl: (()=>{try{const c=g.renderer.getContext(); const e=c.getExtension('WEBGL_debug_renderer_info'); return e?c.getParameter(e.UNMASKED_RENDERER_WEBGL):'n/a';}catch(e){return ''+e}})() };
});
console.log(m);
await browser.close();
