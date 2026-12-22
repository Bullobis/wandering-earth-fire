/* =========================================================================
   流浪地球：火种 —— 四幕同人小游戏 总控
   第一幕 行星发动机  → 复用 planet-engine（MIT）
   第二幕 冰原运载    → 复用 earth-longtake 的点火长镜头 / 雪粒子 / 程序化发动机 + wandering-earth-3 的 transporter.glb
   第三幕 太空电梯    → 复用 SpaceElevator 的 car.glb / collar.glb / station.glb / earth.jpg / clouds.jpg
   第四幕 空间站      → 复用 SpaceElevator 的 station.glb + earth.jpg
   ========================================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createChapter1 } from './ch1_engine.js';
import { createChapter2 } from './ch2_drive.js';
import { createChapter3 } from './ch3_elevator.js';
import { createChapter4 } from './ch4_station.js';
import { Sound } from './audio.js';
import { decodeB64, enhanceModel } from './glb.js';
import { makeStars, makeEnvMap, glowTexture, makeJupiterTexture } from './util.js';
import { ASSETS } from './gen_assets.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const ui = {
  loading: $('loading'), ldFill: $('ldFill'), ldTxt: $('ldTxt'),
  title: $('title'), startStoryBtn: $('startStoryBtn'), chapterList: $('chapterList'),
  story: $('story'), storyAct: $('storyAct'), storyTitle: $('storyTitle'), storyBody: $('storyBody'), storyTip: $('storyTip'), storyBtn: $('storyBtn'),
  modal: $('modal'), mTitle: $('mTitle'), mSub: $('mSub'), mBtn: $('mBtn'), mBack: $('mBack'),
  ending: $('ending'), endingBody: $('endingBody'), endingStats: $('endingStats'), endingCredits: $('endingCredits'), againBtn: $('againBtn'), toTitleBtn: $('toTitleBtn'),
  fade: $('fade'), muteBtn: $('muteBtn'),
};

/* ============================== 剧情数据 ============================== */
const CHAPTERS = [
  {
    act: '第一幕', title: '行星发动机', short: '行星发动机', sub: '检修 · 拆解 · 点火',
    body: [
      '2075 年，地球停转已经二十多年。地表零下八十度，人类躲进地下城，靠一万座行星发动机推着这颗星球离开太阳系。',
      '017 号机组在例行巡检中突发三处故障：<b>点火核心</b>、<b>磁约束线圈</b>、<b>燃料喷注环</b>。重聚变点火的窗口只剩最后几个小时。',
      '你是驻站检修工程师。绕这台一万一千米高的机器走一圈——必要时把它整台拆开——把三处故障找出来。',
    ],
    tip: '拖动旋转视角，滚轮或双指缩放。点击部件查看资料（拆解后更容易点到内部）。顶部「拆解整机」按钮或 E 键切换拆解视图。找齐 3 处故障后点击「执行重聚变点火」。',
  },
  {
    act: '第二幕', title: '冰原运载', short: '冰原运载', sub: '驾驶履带运输车送达火石',
    body: [
      '点火时序已经就绪，但点火用的火石还压在三百公里外的补给站。没有车队，只有你和一台履带运输车。',
      '冰原上的旧公路被积雪和冰岩埋了一半。沿途三座检查点可以校准导航、争取时间；发光的蓝色晶体是液氮补给；撞上冰岩，车体会受损，火石也危险。',
      '在倒计时结束前通过 3 个检查点，抵达发动机脚下。',
      '这台北极型运载车是四履带吊舱结构：转向时前后履带吊舱反向偏摆，履带板随着行驶里程沿闭环滚动。点击右上角「第一人称」（或按 V）可切换驾驶舱视角，在驾驶位上看方向盘随转向转动、仪表屏实时显示车速与车况。',
    ],
    tip: '手机：左下 ◀ ▶ 转向，右下 油门 / 刹车 / 加力，点右上角「第一人称」切换驾驶舱视角。电脑：WASD 或方向键驾驶，Shift 加力，空格刹车，V 切换驾驶舱/追尾视角，P 暂停。',
  },
  {
    act: '第三幕', title: '太空电梯', short: '太空电梯', sub: '第一人称入舱 · 自动 / 手动 / 第一人称手动',
    body: [
      '火石点燃了 017 号机组，但地球要真正离开，还差一座能把人与物资送上同步轨道的天梯——赤道海上基地的太空电梯。',
      '你走进 <b>SEV-02</b> 轿厢。三万六千公里之上，<b>领航员国际空间站</b> 正等着这次对接，同步窗口只有几十秒。',
      '先找一张座位坐下，再决定怎么上去：<b>自动上升</b>、<b>手动（外景）</b>，或者就坐在座位上用<b>第一人称手动</b>亲手把它开上去。',
    ],
    tip: '第一人称：WASD / 左半屏摇杆行走，拖动画面（电脑可点击画面锁定鼠标）转视角，靠近座位按 E / 点「坐下」。坐下后选择上升方式：手动时按住「加力」/ W / 空格 上升，让速度保持在绿色区间穿过 3 道导向环；超速擦碰累积过载，满 100 失败。',
  },
  {
    act: '第四幕', title: '空间站', short: '空间站 · 第一人称', sub: '探索 · 出舱合作 · MOSS · 撞木星',
    body: [
      '登上领航员空间站，主控站已被 <b>MOSS</b> 封锁——它切断了与地面的通讯，打算让空间站独自撤离，放弃地球。',
      '舱外配电箱的读数不对，得和队友一起出舱把泄压、配电、点火旁路一道道走完。设备恢复后闸门解锁：自己走回气闸、穿过 A 区走廊和 <b>B 区连接通道</b>，一步一步走进主控站，再面对那只红色的摄像头。',
      '地球只剩最后一次机会：点燃木星。把酒瓶砸向 MOSS，再手动把空间站导向木星，用站上的三十万吨燃料做引信。留给你的时间，四十五秒。',
    ],
    tip: '第一人称探索：WASD / 左半屏摇杆行走（Shift 快走），拖动画面转视角，靠近目标按 E / 右下角交互按钮。出舱完成后不会有镜头跳切：走回气闸舱门、沿走廊到远端闸门、穿过 B 区连接通道（三段 L 形：向东 → 向南 → 向西左转进主控站）走到 MOSS 面前才会触发对话。拿到酒瓶后抬头对准 MOSS 的红色摄像头再砸。最后拖动屏幕 / WASD 移动准星，把准星压在木星上并按住 空格 / 「锁定」。',
  },
];

/* ============================== 存档 ============================== */
const SAVE_KEY = 'wandering-earth-fire-save-v2';
const app = {
  screen: 'loading',          // loading | title | story | play | ending
  unlocked: 1,                // 已解锁到第几幕（1..4）
  currentIdx: 0,
  current: null,
  stats: {},
  assets: null,
  chapters: {},
};

function loadSave() { try { const v = parseInt(localStorage.getItem(SAVE_KEY) || '1', 10); app.unlocked = Math.min(4, Math.max(1, isFinite(v) ? v : 1)); } catch (e) { app.unlocked = 1; } }
function saveProgress() { try { localStorage.setItem(SAVE_KEY, String(app.unlocked)); } catch (e) {} }
loadSave();

/* ============================== 资产装载 ============================== */
function setLoad(pct, text) { if (ui.ldFill) ui.ldFill.style.width = pct + '%'; if (text && ui.ldTxt) ui.ldTxt.textContent = text; }

async function loadAll() {
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();
  const parseGLB = (b64) => new Promise((res, rej) => {
    try { gltfLoader.parse(decodeB64(b64).buffer, '', (g) => res(enhanceModel(g.scene)), rej); } catch (e) { rej(e); }
  });
  const out = {};
  setLoad(6, '解码 transporter.glb（履带运输车）…'); out.transporter = await parseGLB(ASSETS.transporter); await tick();
  setLoad(30, '解码 car.glb（太空电梯轿厢 SEV-02）…'); out.car = await parseGLB(ASSETS.car); await tick();
  setLoad(48, '解码 collar.glb（导向环）…'); out.collar = await parseGLB(ASSETS.collar); await tick();
  setLoad(55, '解码 station.glb（领航员国际空间站）…'); out.station = await parseGLB(ASSETS.station); await tick();
  setLoad(58, '解码 moss.glb（550W / MOSS 机身）…'); out.moss = await parseGLB(ASSETS.moss); await tick();
  setLoad(61, '解码 crawler.glb（NASA 履带运输平台）、z2_astronaut.glb（舱外航天服）…'); out.crawler = await parseGLB(ASSETS.crawler); out.astronaut = await parseGLB(ASSETS.astronaut); await tick();
  setLoad(68, '解码地球贴图…');
  out.earthTex = await texLoader.loadAsync('data:image/jpeg;base64,' + ASSETS.earth); out.earthTex.colorSpace = THREE.SRGBColorSpace; out.earthTex.wrapS = THREE.RepeatWrapping; await tick();
  setLoad(78, '解码云层贴图…');
  out.cloudTex = await texLoader.loadAsync('data:image/jpeg;base64,' + ASSETS.clouds); out.cloudTex.colorSpace = THREE.SRGBColorSpace; out.cloudTex.wrapS = out.cloudTex.wrapT = THREE.RepeatWrapping; await tick();
  setLoad(86, '生成行星发动机模型…');
  return out;
}
function tick() { return new Promise((r) => setTimeout(r, 0)); }

/* ============================== 标题背景 ============================== */
let titleScene = null, titleCam = null, titleObjs = null;
function buildTitle() {
  titleScene = new THREE.Scene();
  titleScene.background = new THREE.Color(0x02040a);
  titleScene.environment = makeEnvMap(renderer, { top: '#03060f', horizon: '#3b6ea6', bottom: '#0a111c', sun: [0.76, 0.42] });
  titleCam = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 2, 80000);
  titleCam.position.set(0, 150, 760); titleCam.lookAt(0, 60, -800);
  titleScene.add(new THREE.HemisphereLight(0x9fc0ee, 0x1a2638, 0.8));
  const sun = new THREE.DirectionalLight(0xfff0da, 3.0); sun.position.set(2200, 1300, 1500); titleScene.add(sun);
  const rim = new THREE.DirectionalLight(0x4f8fe0, 1.2); rim.position.set(-1800, 300, -1200); titleScene.add(rim);
  const stars = makeStars(2200, 42000, 555); titleScene.add(stars);
  const a = app.assets;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(4200, 72, 48), new THREE.MeshStandardMaterial({ map: a.earthTex, roughness: 0.86, metalness: 0, emissive: 0x1a3550, emissiveIntensity: 0.26, emissiveMap: a.earthTex }));
  earth.position.set(-200, -4500, -3400); earth.rotation.y = 1.2; titleScene.add(earth);
  const jup = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ map: makeJupiterTexture(), fog: false }));
  jup.position.set(560, 330, -2400); jup.scale.setScalar(150); jup.rotation.z = 0.25; titleScene.add(jup);
  const st = a.station.clone(true); st.position.set(90, 30, -520); st.scale.setScalar(0.62); st.rotation.set(0.18, 0.6, -0.12); titleScene.add(st);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,236,200,.7)', 'rgba(255,190,120,0)', ), color: 0xfff0d8, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.position.set(4200, 2400, 3000); glow.scale.set(3200, 3200, 1); titleScene.add(glow);
  titleObjs = { st, earth, jup, stars };
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMappingExposure = 1.0;
}
function updateTitle(dt, t) {
  if (!titleScene) return;
  titleObjs.st.rotation.y += dt * 0.045; titleObjs.earth.rotation.y += dt * 0.003; titleObjs.jup.rotation.y += dt * 0.01;
  titleCam.position.x = Math.sin(t * 0.05) * 90; titleCam.lookAt(0, 70, -800);
  titleObjs.stars.position.copy(titleCam.position);
  renderer.render(titleScene, titleCam);
}

/* ============================== UI 流程 ============================== */
function setScreen(s) { app.screen = s; }

function renderChapterList() {
  ui.chapterList.innerHTML = CHAPTERS.map((c, i) => {
    const n = i + 1, locked = n > app.unlocked;
    return `<button data-i="${i}" ${locked ? 'disabled' : ''}><i>第 ${n} 幕</i><b>${c.short}</b><em>${locked ? '未解锁' : c.sub}</em></button>`;
  }).join('');
  ui.chapterList.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; Sound.init(); Sound.resume(); const i = +b.dataset.i; withFade(() => showStory(i)); }));
}

function showTitle() {
  if (app.current) { try { app.current.exit(); } catch (e) {} app.current = null; }
  hideAllHuds();
  ui.ending.classList.add('hidden'); ui.modal.classList.add('hidden'); ui.story.classList.add('hidden'); $('pause').classList.add('hidden');
  ui.title.classList.remove('hidden'); ui.fade.classList.remove('on');
  renderChapterList();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMappingExposure = 1.0;
  setScreen('title');
}
function hideAllHuds() { ['hud1', 'hud2', 'hud3', 'hud4'].forEach((id) => $(id)?.classList.add('hidden')); }

function showStory(i) {
  app.currentIdx = i;
  const c = CHAPTERS[i];
  ui.storyAct.textContent = `${c.act} · 第 ${i + 1} / 4 幕`;
  ui.storyTitle.textContent = c.title;
  ui.storyBody.innerHTML = c.body.map((p) => `<p>${p}</p>`).join('');
  ui.storyTip.innerHTML = `<b>玩法</b>　${c.tip}`;
  ui.storyBtn.textContent = i === 0 && !app.stats.ch2 ? '出发' : '进入这一幕';
  ui.title.classList.add('hidden'); ui.ending.classList.add('hidden'); ui.story.classList.remove('hidden');
  ui.fade.classList.remove('on');
  setScreen('story');
}

function makeApi() {
  return {
    renderer, sound: Sound,
    onComplete: (stats) => onChapterComplete(stats),
    showModal: (title, sub, btnLabel, cb) => {
      ui.mTitle.textContent = title; ui.mSub.textContent = sub; ui.mBtn.textContent = btnLabel || '重试';
      ui.mBtn.onclick = () => { ui.modal.classList.add('hidden'); cb && cb(); };
      ui.modal.classList.remove('hidden');
    },
    hideModal: () => ui.modal.classList.add('hidden'),
  };
}

function playChapterNow(i) {
  app.currentIdx = i;
  ui.story.classList.add('hidden'); ui.title.classList.add('hidden'); ui.ending.classList.add('hidden'); ui.modal.classList.add('hidden');
  hideAllHuds();
  const api = makeApi();
  // 像素比：第一幕模型网格多，降一点保帧率
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, i === 0 ? 1.0 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMappingExposure = i === 0 ? 1.05 : 1.0;
  let ch = app.chapters[i];
  if (!ch) {
    if (i === 0) ch = createChapter1(api);
    else if (i === 1) ch = createChapter2(api, app.assets.transporter, app.assets.crawler);
    else if (i === 2) ch = createChapter3(api, { car: app.assets.car, collar: app.assets.collar, station: app.assets.station.clone(true), earthTex: app.assets.earthTex, cloudTex: app.assets.cloudTex });
    else ch = createChapter4(api, { station: app.assets.station.clone(true), moss: app.assets.moss, earthTex: app.assets.earthTex, astronaut: app.assets.astronaut });
    app.chapters[i] = ch;
  }
  app.current = ch;
  setScreen('play');
  ch.enter();
  ui.fade.classList.remove('on');
}

function withFade(fn) {
  ui.fade.classList.add('on');
  setTimeout(() => { try { fn(); } catch (e) { console.error(e); } requestAnimationFrame(() => requestAnimationFrame(() => ui.fade.classList.remove('on'))); }, 460);
}

function onChapterComplete(stats) {
  const i = app.currentIdx;
  if (i === 1) app.stats.ch2 = stats; else if (i === 2) app.stats.ch3 = stats; else if (i === 3) app.stats.ch4 = stats;
  if (app.unlocked < i + 2) { app.unlocked = Math.min(4, i + 2); saveProgress(); }
  if (i < 3) { withFade(() => { try { app.current.exit(); } catch (e) {} app.current = null; showStory(i + 1); }); }
  else withFade(() => { try { app.current.exit(); } catch (e) {} app.current = null; showEnding(); });
}

function showEnding() {
  hideAllHuds();
  const s2 = app.stats.ch2 || {}, s3 = app.stats.ch3 || {}, s4 = app.stats.ch4 || {};
  ui.endingBody.innerHTML = [
    '<p>「让人类永远保持理智，确实是一种奢求。」——MOSS 的红眼熄灭了。空间站分离休眠舱，调转航向，三十万吨燃料被注入木星大气。木星被点燃了——它的氢被推入聚变，成了一颗短暂的恒星，光芒越过五亿公里，照在被推离轨道的蓝色星球上。</p>',
    '<p>发动机仍在轰鸣，人类的流浪，还要继续两千五百年。但今天，地球活下来了。</p>',
  ].join('');
  ui.endingStats.innerHTML = `
    <div><b>${s2.elapsed != null ? s2.elapsed.toFixed(1) + 's' : '—'}</b><span>冰原运载用时</span></div>
    <div><b>${s3.rings != null ? s3.rings + ' / 3' : '—'}</b><span>太空电梯同步校准</span></div>
    <div><b>${s3.mode ? ({ auto: '自动', ext: '手动 · 外景', fp: '手动 · 第一人称' }[s3.mode] || '—') : '—'}</b><span>太空电梯上升方式</span></div>
    <div><b>${s4.time != null ? s4.time.toFixed(1) + 's' : '—'}</b><span>空间站锁定用时</span></div>
    <div><b>4 / 4</b><span>完成幕数</span></div>`;
  ui.endingCredits.innerHTML = `
    <b>现成代码与资产来源（非官方，个人学习娱乐）</b><br>
    · 行星发动机建模 / 33 个部件 / 拆解动画 / 点火特效：<b>planet-engine</b>（MIT，github.com/nova-fable/planet-engine）<br>
    · 运载车车体：<b>wandering-earth-3-blender-assets</b> 的 transporter.glb（github.com/MiRaToo/wandering-earth-3-blender-assets，仓库声明未授予开源/商用许可，仅个人学习谨慎使用）；四条履带吊舱的拆分绑定、履带板沿闭环滚动、转向偏摆与驾驶舱视角为本作基于该模型在 Blender 中重新绑定并实现的<br>
    · 太空电梯轿厢 SEV-02 / 导向环 / 领航员国际空间站 / 地球与云层贴图：<b>SpaceElevator</b>（github.com/Wexexortexort/SpaceElevator）<br>
    · 点火长镜头 engineScene / 飘雪粒子 / 程序化发动机远景 / 运载车回退模型：<b>earth-longtake</b>（github.com/Zbyy0311/earth-longtake）<br>
    · 第一人称控制器参考：three.js 官方 PointerLockControls（three/addons/controls/PointerLockControls.js）与开源宇航员月面行走项目 lunar-walk（MIT，github.com/hh-hang/lunar-walk）的第一人称 + 移动端摇杆做法，本作重新实现于 src/fp.js（Pointer Lock 鼠标 / 拖拽兜底 / 触屏左摇杆右视角 / AABB 碰撞）<br>
    · MOSS / 550W 机身 3D 模型：<b>RDK550P-MOSS</b> 550W 原始 CAD（MIT，github.com/RDK550W/RDK550P-MOSS，Copyright (c) 2026 张晓烨 Leaf）→ 由 <b>langyan1022/moss-550w</b>（github.com/langyan1022/moss-550w）转为 GLB 并减面压缩后内嵌<br>
    · 舱外航天服（队友张鹏）：NASA 3D Resources 的 <b>Z2 Spacesuit</b>（github.com/nasa/NASA-3D-Resources，NASA 媒体使用指南，免费可下载使用、不主张版权；经 gltf-transform 贴图降为 1K WebP 并以 Meshopt 压缩）<br>
    · 冰原废弃履带运输平台：NASA 3D Resources 的 <b>Crawler</b>（阿波罗/航天飞机履带运输车，github.com/nasa/NASA-3D-Resources，NASA 媒体使用指南）<br>
    · 轿厢内景、空间站走廊、出舱平台、主控站内景、队友、酒瓶、对话与交互、HUD、音效为本作原创；MOSS 对话与结局台词取自非官方整理的《流浪地球》《流浪地球2》台词。`;
  ui.ending.classList.remove('hidden'); ui.fade.classList.remove('on');
  setScreen('ending');
}

/* 按钮事件 */
ui.startStoryBtn.addEventListener('click', () => { Sound.init(); Sound.resume(); withFade(() => showStory(0)); });
ui.storyBtn.addEventListener('click', () => { Sound.init(); Sound.resume(); const i = app.currentIdx; withFade(() => playChapterNow(i)); });
ui.mBack.addEventListener('click', () => { ui.modal.classList.add('hidden'); withFade(() => showTitle()); });
ui.againBtn.addEventListener('click', () => { withFade(() => { app.stats = {}; showStory(0); }); });
ui.toTitleBtn.addEventListener('click', () => { withFade(() => showTitle()); });
ui.muteBtn.addEventListener('click', () => { Sound.setMuted(!Sound.muted); ui.muteBtn.textContent = Sound.muted ? '声音 关' : '声音 开'; });

function detectDevice() {
  const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
  const W = window.innerWidth, H = window.innerHeight;
  document.body.classList.toggle('touch-device', touch);
  document.body.classList.toggle('compact', Math.min(W, H) < 520 || H < 480);
  document.body.classList.toggle('portrait', H > W);
}
detectDevice();

window.addEventListener('resize', () => {
  detectDevice();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, app.screen === 'play' && app.currentIdx === 0 ? 1.0 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (titleCam) { titleCam.aspect = window.innerWidth / window.innerHeight; titleCam.updateProjectionMatrix(); }
  app.current?.resize?.();
});

/* ============================== 主循环 ============================== */
let last = performance.now(), t0 = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
  const t = (now - t0) / 1000;
  if (app.screen === 'play' && app.current) app.current.update(dt);
  else if (titleScene) updateTitle(dt, t);
}
requestAnimationFrame(frame);

/* ============================== 启动 ============================== */
(async function boot() {
  try {
    setLoad(2, '正在装载 3D 资产…');
    app.assets = await loadAll();
    setLoad(92, '装配场景…'); await tick();
    buildTitle();
    setLoad(100, '就绪'); await tick();
    ui.loading.classList.add('hidden');
    showTitle();
  } catch (e) {
    console.error(e);
    ui.ldTxt.textContent = '资产装载失败：' + (e && e.message ? e.message : e);
  }
})();

/* 调试 / 冒烟测试钩子 */
window.__app = {
  app, CHAPTERS, Sound, renderer,
  gotoStory: (i) => showStory(i),
  play: (i) => withFade(() => playChapterNow(i)),
  playNow: (i) => playChapterNow(i),
  title: () => withFade(() => showTitle()),
  ending: () => showEnding(),
  complete: (stats) => onChapterComplete(stats || {}),
  gainUnlock: (n) => { app.unlocked = Math.max(app.unlocked, n); saveProgress(); renderChapterList(); },
};