import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const out = resolve(root, process.argv[2] || '../流浪地球-火种.html');

// 1) 生成内嵌资产模块（GLB / JPG -> base64 字符串）
const assetMap = {
  transporter: 'assets_src/transporter.glb',
  car: 'assets_src/car.glb',
  station: 'assets_src/station.glb',
  moss: 'assets_src/moss.glb',
  crawler: 'assets_src/crawler.glb',
  astronaut: 'assets_src/z2_astronaut.glb',
  collar: 'assets_src/collar.glb',
  earth: 'assets_src/min_earth.jpg',
  clouds: 'assets_src/min_clouds.jpg',
};
let gen = '/* 自动生成：build.mjs 把 assets_src 中的 GLB/JPG 编成 base64 内嵌（单文件 HTML 需要） */\nexport const ASSETS = {\n';
for (const [k, rel] of Object.entries(assetMap)) {
  const p = resolve(root, rel);
  if (!existsSync(p)) { console.error('缺少资产文件', p); process.exit(1); }
  const b64 = (await readFile(p)).toString('base64');
  gen += `  ${k}: "${b64}",\n`;
  console.log('  embed', k, (b64.length / 1048576).toFixed(2) + ' MB(b64)');
}
gen += '};\n';
await writeFile(resolve(root, 'src/gen_assets.js'), gen);

// 2) 打包
const [html, css, result] = await Promise.all([
  readFile(resolve(root, 'src/index.html'), 'utf8'),
  readFile(resolve(root, 'src/style.css'), 'utf8'),
  build({
    entryPoints: [resolve(root, 'src/main.js')], absWorkingDir: root, bundle: true, write: false,
    format: 'iife', minify: true, legalComments: 'inline', target: ['es2020', 'chrome100', 'safari15'],
  }),
]);
const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const finalHtml = html.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, finalHtml);
console.log('built', out, (finalHtml.length / 1024 / 1024).toFixed(2) + ' MB', 'js', (js.length / 1048576).toFixed(2) + ' MB');
