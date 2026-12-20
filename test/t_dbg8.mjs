import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('pageerror', e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text().slice(0, 300)); });
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 120000 });
await page.evaluate(() => { __app.playNow(2); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[2], null, { timeout: 180000 });
await page.evaluate(() => { const ch = __app.app.chapters[2], d = ch._debug; d.S.p = 0.62; d.S.v = 0.6; d.S.throttle = false; d.S.phase = 'climb'; ch.update(0.016); d.updateCamera(0, true); ch.update(0.016); });
await page.waitForTimeout(500);
console.log(JSON.stringify(await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const e = d.scene.children[5]; const cam = d.camera; return { pos: e.position.toArray(), mw: e.matrixWorld.elements.slice(12, 15), camPos: cam.position.toArray(), near: cam.near, far: cam.far, mat: { type: e.material.type, map: !!e.material.map, img: e.material.map && e.material.map.image ? [e.material.map.image.width, e.material.map.image.height] : null, color: e.material.color.getHexString(), fog: e.material.fog, emissive: e.material.emissive.getHexString(), roughness: e.material.roughness, metalness: e.material.metalness, transparent: e.material.transparent, depthWrite: e.material.depthWrite }, renderList: 0 }; })));
// override material test
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const cam = d.camera; });
await page.evaluate(() => { const d = __app.app.chapters[2]._debug; const e = d.scene.children[5]; e.material = new e.material.constructor && e.material; });
await browser.close();
