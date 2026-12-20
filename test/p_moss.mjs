import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const file = resolve('../流浪地球-火种.html');
const browser = await chromium.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__app && window.__app.app.screen === 'title', null, { timeout: 180000 });
await page.evaluate(() => { __app.gainUnlock(4); __app.playNow(3); });
await page.waitForFunction(() => window.__app.app.screen === 'play' && window.__app.app.chapters[3], null, { timeout: 240000 });
console.log(JSON.stringify(await page.evaluate(() => {
  const ch = __app.app.chapters[3], d = ch._debug; const out = {};
  const m = d.moss; let meshes = 0, vis = 0; const names = [];
  m.traverse(o => { if (o.isMesh) { meshes++; if (o.visible) vis++; if (names.length < 6) names.push((o.name||'?').slice(0, 24)); } });
  out.meshes = meshes; out.vis = vis; out.names = names; out.mpos = m.position.toArray(); out.mchildren = m.children.length;
  out.parent = m.parent && m.parent.type; out.parentVis = m.parent && m.parent.visible;
  // world bbox
  const THREEB = m.children[0]; out.scale = THREEB.scale.x; out.pos = THREEB.position.toArray();
  let mat0 = null; m.traverse(o => { if (!mat0 && o.isMesh) mat0 = o.material; });
  out.mat = mat0 ? { type: mat0.type, col: mat0.color && mat0.color.getHexString(), op: mat0.opacity, tr: mat0.transparent, vis: mat0.visible, map: !!mat0.map, side: mat0.side, metal: mat0.metalness, rough: mat0.roughness } : null;
  // check geometry attributes
  let g0 = null; m.traverse(o => { if (!g0 && o.isMesh) g0 = o.geometry; });
  out.geo = g0 ? { attrs: Object.keys(g0.attributes), count: g0.attributes.position && g0.attributes.position.count, bs: g0.boundingSphere && g0.boundingSphere.radius, drawRange: g0.drawRange } : null;
  // original asset
  let am = 0; out.orig = 0; (function(){ let a = __app.app.assets; })();
  return out;
})));
await browser.close();
