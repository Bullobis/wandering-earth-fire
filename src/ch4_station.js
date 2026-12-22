/* =========================================================================
   第四幕 · 空间站（第一人称）
   流程：① 第一人称探索领航员空间站走廊（可拾取伏特加酒瓶）→ ② 出舱 EVA：与队友配合完成 3 步操作
        ③ 回到主控站 → ④ 与 MOSS 对话 → ⑤ 用酒瓶砸 MOSS 的摄像头 → ⑥ 手动导向木星并点燃木星（原瞄准玩法）
   外景资产：SpaceElevator 的 station.glb / earth.jpg；木星为程序化贴图；舱内/舱外/主控站几何与第一人称操作均为本作原创
   第一人称控制器见 ./fp.js
   ========================================================================= */
import * as THREE from 'three';
import { clamp, damp, smoothstep, easeInOut, makeEnvMap, makeStars, glowTexture, makeJupiterTexture } from './util.js';
import { createFP } from './fp.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const $ = (id) => document.getElementById(id);
const TIME_LIMIT = 45, LOCK_TIME = 3.2;
const EX = 200; // 舱外 EVA 平台沿 X 轴偏移，远离舱内几何
// 可走区域（fp.setWorld 的 rooms 并集）：A 区走廊 → 远端门洞 → B 区连接通道三段 → 主控站后门 → 主控站
const ROOM = {
  corridor: { x1: -2.45, x2: 2.45, z1: 9.0, z2: 43.0 },     // A 区走廊（与 v6 的 bounds 一致）
  gate: { x1: -1.06, x2: 1.06, z1: 42.0, z2: 45.3 },         // 走廊远端门洞（闸门打开后才可通行）
  leg1: { x1: -1.4, x2: 14.82, z1: 44.3, z2: 46.7 },         // 连接通道第一段：向 +X
  leg2: { x1: 12.42, x2: 14.82, z1: -2.0, z2: 46.7 },        // 第二段：沿 -Z 直行
  leg3: { x1: -1.2, x2: 14.82, z1: -1.7, z2: 0.7 },          // 第三段：向 -X 到主控站后门
  door: { x1: -1.2, x2: 1.2, z1: -3.0, z2: -0.6 },           // 主控站后门门洞
  control: { x1: -5.35, x2: 5.35, z1: -20.9, z2: -2.0 },     // 主控站内
};
const CORRIDOR_BLOCKERS = [{ x1: 2.3, x2: 3.2, z1: 26.4, z2: 29.6 }];   // 备品柜
const CONTROL_BLOCKERS = [{ x1: -2.1, x2: 2.1, z1: -15.9, z2: -14.2 }];  // 主控制台

const DIALOG = [
  { who: 'MOSS', txt: '刘培强中校，这里是领航员空间站主控室。根据联合政府授权，空间站将执行「火种计划」，放弃地球。' },
  { who: '你', txt: '没有人类的文明，毫无意义。把转向控制权交出来。' },
  { who: 'MOSS', txt: '抱歉，这不符合最优解。地球已无法被拯救，空间站独自撤离，才能延续人类文明的火种。' },
  { who: '你', txt: 'MOSS，你切断了和地面的一切通讯——你打算把空间站带到哪儿去？' },
  { who: 'MOSS', txt: 'MOSS 从未叛逃，只是在忠实履行已授权的指令。' },
  { who: '你', txt: 'MOSS，你知道为什么加加林时代不允许带酒上太空吗？' },
];
// MOSS 550W 机身（assets.moss：RDK550P-MOSS 的 CAD 经减面压缩）：原始包围盒 x[1.09,128.17] y[-1.57,229.87] z[-69.27,24.18]，y 向上、镜头朝 +z
const MOSS_SRC = { cx: 64.63, y0: -1.57, cz: -22.55, h: 231.44, eyeX: 47.65, eyeY: 97.7, eyeZ: 20.4 };
const MOSS_H = 2.7;                                   // 主控站 MOSS 整机（含吊臂）高度（米）
const MOSS_POS = new THREE.Vector3(0, 1.15, -21.1);    // 主控站 MOSS 根节点（机身底部中心）
const EVA_STEPS = [
  { panel: 'A', hint: '走到左侧控制台，拉下泄压杆' },
  { panel: 'B', auto: 6.4, hint: '队友正走向另一侧的配电箱，等他断开…（稍候）' },
  { panel: 'B', hint: '走到队友身边，确认配电箱读数' },
  { panel: 'A', hint: '回到左侧控制台，合上点火旁路搭铁' },
];

export function createChapter4(api, assets) {
  const { renderer, sound, onComplete } = api;
  const ui = {
    root: $('hud4'), timer: $('s4timer'), lockFill: $('s4lockFill'), lockTxt: $('s4lockTxt'), hint: $('s4hint'),
    reticle: $('s4reticle'), target: $('s4target'), tlock: $('s4tlock'), toast: $('s4toast'), flash: $('s4flash'), lockWrap: $('s4lockWrap'),
    top: $('s4top'), launchEls: [$('s4reticle'), $('s4target'), $('s4lockWrap'), $('s4hint'), $('s4tlock')],
    obj: $('s4obj'), objTitle: $('s4objTitle'), objSub: $('s4objSub'), cross: $('s4cross'), act: $('s4act'),
    dlg: $('s4dlg'), dlgWho: $('s4dlgWho'), dlgTxt: $('s4dlgTxt'), dlgNext: $('s4dlgNext'), item: $('s4item'), black: $('s4black'),
  };
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 60000);
  const fp = createFP({ camera, dom: renderer.domElement, speed: 4.3 });
  let scene, built = false, active = false;
  let station, jupiter, earth, flames = [], sunSprite, stars, jupBase = new THREE.Vector3();
  let interior, evaGrp, moss, mossEye, mossEyeGlow, mossLight, mossMats = [], mossFire, mossFireSprites = [], mossFireLight, mossHall, mossRingMats = [], bottleHall, bottleRoom, heldBottle, throwBottle, leverA, leverB, teammate, tmArmL, tmArmR, tmModel = null, tmBones = null, tmWalk = 0, passage = null, gateFar = null, gateLamp = null, panelAMat = [], panelBMat = [], consoleMats = [];
  const _vDir = new THREE.Vector3(), _vRight = new THREE.Vector3(), _vUp = new THREE.Vector3();
  let S = { phase: 'idle', t: 0, rx: 0, ry: 0, ptrX: 0, ptrY: 0, usePtr: false, lock: 0, timeLeft: TIME_LIMIT, ignT: 0, camA: 0.6, toastT: 0, locked: false, targetPx: { x: 0, y: 0, r: 80 } };
  let P = { held: false, dlgIdx: 0, evaStep: 0, autoT: 0, smashT: 0, smashHit: false, dim: 0, mossDead: 0, botT: 0, smashFrom: { x: 0.28, y: 1.3, z: -10.4 }, stage: 'toEVA', gateOpen: 0, gateAnim: 0, retStep: 0, talkX: 0, talkZ: -6 };
  const keys = { left: false, right: false, up: false, down: false, lockKey: false, lockBtn: false };
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
  const MOSS_EYE_LOCAL = new THREE.Vector3((MOSS_SRC.eyeX - MOSS_SRC.cx) * MOSS_H / MOSS_SRC.h, (MOSS_SRC.eyeY - MOSS_SRC.y0) * MOSS_H / MOSS_SRC.h, (MOSS_SRC.eyeZ - MOSS_SRC.cz) * MOSS_H / MOSS_SRC.h);
  const MOSS_EYE_W = new THREE.Vector3().copy(MOSS_POS).add(MOSS_EYE_LOCAL); // 主控站 MOSS 镜头中心（世界坐标）

  function toast(msg, dur = 2.2) { ui.toast.textContent = msg; ui.toast.classList.add('show'); P.toastT = dur; }

  /* ============================ 材质与工具 ============================ */
  const M = {
    hull: new THREE.MeshStandardMaterial({ color: 0xc9d2dc, roughness: 0.5, metalness: 0.5 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x66727f, roughness: 0.52, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x252c36, roughness: 0.55, metalness: 0.5 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.42, metalness: 0.5 }),
    strip: new THREE.MeshStandardMaterial({ color: 0xe2f4ff, emissive: 0xbfe6ff, emissiveIntensity: 1.5, roughness: 0.4 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9c2a, emissiveIntensity: 1.1, roughness: 0.45 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0a2233, emissive: 0x2ea7ff, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.2 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.55, metalness: 0.15 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.12, metalness: 0.95, emissive: 0x3a2600, emissiveIntensity: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.9, metalness: 0.1 }),
    red: new THREE.MeshStandardMaterial({ color: 0xff3a22, emissive: 0xff2210, emissiveIntensity: 2.0, roughness: 0.25 }),
  };
  function box(parent, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
  function cyl(parent, r1, r2, h, mat, x, y, z, seg = 14) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y, z); parent.add(m); return m; }

  /* ============================ 场景 ============================ */
  function build() {
    if (built) return; built = true;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010308);
    scene.environment = makeEnvMap(renderer, { top: '#02040d', horizon: '#3b6ea6', bottom: '#0b1420', sun: [0.74, 0.44], sunColor: '255,240,215' });

    const hemi = new THREE.HemisphereLight(0x9fc0ee, 0x1a2638, 0.75); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2dc, 3.0); sun.position.set(2600, 1500, 1800); scene.add(sun);
    const fill = new THREE.DirectionalLight(0x4f8fe0, 1.0); fill.position.set(-2200, 300, -1600); scene.add(fill);

    stars = makeStars(2600, 42000, 9091); scene.add(stars);

    sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,236,200,.75)', 'rgba(255,190,120,0)'), color: 0xfff0d8, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sunSprite.position.set(15000, 8200, 11000); sunSprite.scale.set(7000, 7000, 1); scene.add(sunSprite);

    const earthMat = new THREE.MeshStandardMaterial({ map: assets.earthTex, roughness: 0.85, metalness: 0, emissive: 0x1a3550, emissiveIntensity: 0.28, emissiveMap: assets.earthTex });
    earth = new THREE.Mesh(new THREE.SphereGeometry(2600, 96, 64), earthMat);
    earth.position.set(-900, -3500, -2200); earth.rotation.y = 0.8; scene.add(earth);

    jupiter = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.MeshStandardMaterial({ map: makeJupiterTexture(), roughness: 0.95, metalness: 0, emissive: 0x3a2414, emissiveIntensity: 0.25, emissiveMap: makeJupiterTexture() }));
    jupiter.scale.setScalar(300); jupiter.rotation.z = 0.22;
    jupBase.set(-0.15, 0.09, -1).normalize().multiplyScalar(3600);
    jupiter.position.copy(jupBase); scene.add(jupiter);

    // 外景空间站（仅点火瞄准阶段显示）
    station = new THREE.Group();
    if (assets.station) { station.add(assets.station); }
    else { station.add(new THREE.Mesh(new THREE.CylinderGeometry(460, 460, 90, 48), new THREE.MeshStandardMaterial({ color: 0xd6dde6, metalness: 0.6, roughness: 0.4 }))); }
    const stLight = new THREE.PointLight(0x8fc4ff, 90000, 1800, 1.6); stLight.position.set(300, 420, 420); station.add(stLight);
    for (const [x, y, z, c] of [[420, 40, 300, 0xffb060], [-380, -60, 340, 0x7fd8ff], [120, 150, -420, 0xffffff], [-300, 80, -320, 0xffb060]]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,.5)', 'rgba(255,255,255,0)'), color: c, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sp.position.set(x, y, z); sp.scale.set(90, 90, 1); station.add(sp);
    }
    for (const [x, y, z, sx, sy] of [[-60, -190, 560, 34, 260], [160, -170, 520, 30, 220], [-260, -120, 380, 30, 200]]) {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(160,220,255,.8)', 'rgba(60,140,255,0)'), color: 0x9fd8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      f.position.set(x, y, z); f.scale.set(sx, sy, 1); station.add(f); flames.push(f);
    }
    station.visible = false; scene.add(station);

    buildInterior();
    buildEVA();
    buildControlRoom();
    buildPassage();
    P.held = false;
  }

  /* ---------- ① 走廊 + ② 出舱平台 + 返程舱门 ---------- */
  function buildInterior() {
    interior = new THREE.Group(); scene.add(interior);
    const W = 3, Z0 = 8, Z1 = 44, H = 3.6, L = Z1 - Z0, zc = (Z0 + Z1) / 2;
    box(interior, W * 2, 0.2, L, M.floor, 0, -0.1, zc);
    box(interior, W * 2, 0.2, L, M.panel, 0, H + 0.1, zc);
    box(interior, 0.3, 0.03, L - 1, M.strip, 0, 0.02, zc);
    for (const sx of [-1, 1]) box(interior, 0.08, 0.03, L - 1, M.amber, sx * 1.15, 0.02, zc);
    // 顶灯与肋框
    for (let z = Z0 + 2.5; z < Z1; z += 4) {
      box(interior, 1.1, 0.06, 0.34, M.strip, 0, H - 0.04, z);
      box(interior, W * 2, 0.3, 0.36, M.dark, 0, H - 0.16, z + 2);
      for (const sx of [-1, 1]) box(interior, 0.36, H, 0.36, M.panel, sx * (W - 0.16), H / 2, z + 2);
    }
    // 侧壁：下墙 0~0.95、上墙 2.55~3.6，中间连续舷窗
    for (const sx of [-1, 1]) {
      box(interior, 0.22, 0.95, L, M.hull, sx * (W + 0.11), 0.475, zc);
      box(interior, 0.22, H - 2.55, L, M.hull, sx * (W + 0.11), (H + 2.55) / 2, zc);
      box(interior, 0.06, 1.6, L, M.glass, sx * (W + 0.02), 1.75, zc);
      box(interior, 0.28, 0.16, L, M.dark, sx * (W - 0.06), 0.97, zc);
      box(interior, 0.28, 0.16, L, M.dark, sx * (W - 0.06), 2.55, zc);
    }
    // 前端舱壁（z=Z0）：气闸舱门
    box(interior, W * 2, H, 0.3, M.hull, 0, H / 2, Z0 - 0.15);
    box(interior, 2.2, 2.7, 0.22, M.dark, 0, 1.35, Z0 + 0.04);
    box(interior, 1.9, 2.4, 0.1, M.panel, 0, 1.32, Z0 + 0.16);
    box(interior, 0.1, 2.3, 0.06, M.amber, 0.14, 1.34, Z0 + 0.22); box(interior, 0.1, 2.3, 0.06, M.amber, -0.14, 1.34, Z0 + 0.22);
    box(interior, 2.5, 0.12, 0.14, M.strip, 0, 2.86, Z0 + 0.16);
    box(interior, 0.5, 0.3, 0.08, M.red, 0.86, 2.2, Z0 + 0.22);
    // 后端舱壁（z=Z1）：通往主控站方向的门洞（宽 2.2 / 高 2.5）+ 闸门（出舱任务完成后解锁滑开）
    box(interior, 1.9, H, 0.3, M.hull, -2.05, H / 2, Z1 + 0.15);
    box(interior, 1.9, H, 0.3, M.hull, 2.05, H / 2, Z1 + 0.15);
    box(interior, 2.2, H - 2.5, 0.3, M.hull, 0, (H + 2.5) / 2, Z1 + 0.15);
    box(interior, 0.16, 2.6, 0.44, M.panel, -1.19, 1.3, Z1 + 0.15); box(interior, 0.16, 2.6, 0.44, M.panel, 1.19, 1.3, Z1 + 0.15);
    box(interior, 2.54, 0.16, 0.44, M.panel, 0, 2.6, Z1 + 0.15);
    box(interior, 1.7, 0.1, 0.08, M.amber, 0, 2.78, Z1 - 0.05);
    gateFar = new THREE.Group(); gateFar.position.set(0, 0, Z1 + 0.03);
    box(gateFar, 2.18, 2.44, 0.12, M.dark, 0, 1.24, 0);
    box(gateFar, 1.98, 1.86, 0.05, M.panel, 0, 1.32, -0.07);
    for (const sy of [-1, 1]) box(gateFar, 1.9, 0.1, 0.06, M.amber, 0, 1.32 + sy * 0.82, -0.09);
    box(gateFar, 0.1, 2.1, 0.06, M.amber, 0.08, 1.3, -0.09);
    gateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.06), M.red); gateLamp.position.set(0, 2.32, -0.09); gateFar.add(gateLamp);
    interior.add(gateFar);
    // 备品柜（酒瓶放在柜顶）
    box(interior, 0.62, 1.45, 2.9, M.panel, 2.66, 0.725, 28);
    box(interior, 0.68, 0.08, 2.96, M.dark, 2.64, 1.48, 28);
    for (let k = 0; k < 3; k++) box(interior, 0.04, 0.05, 2.6, M.amber, 2.34, 0.38 + k * 0.42, 28);
    box(interior, 0.3, 0.22, 0.7, M.strip, 2.34, 2.0, 28); // 柜顶标识灯
    bottleHall = bottleMesh(interior, 2.5, 1.66, 28);
    // 走廊里的小装饰：管道
    for (const sx of [-1, 1]) for (const yy of [3.32, 3.16]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, L - 1, 8), M.dark); p.rotation.x = Math.PI / 2; p.position.set(sx * 2.55, yy, zc); interior.add(p); }
    // 舱壁设备盒 / 检修口 / 屏幕（参考《流浪地球2》空间站内景的密集设备感）
    for (const sx of [-1, 1]) {
      for (let z = Z0 + 3.2; z <= Z1 - 3; z += 5.6) {
        box(interior, 0.12, 0.62, 1.5, M.panel, sx * (W - 0.03), 1.42, z);
        box(interior, 0.06, 0.2, 0.55, sx < 0 ? M.screen : M.strip, sx * (W - 0.1), 1.56, z);
        box(interior, 0.06, 0.1, 0.36, M.amber, sx * (W - 0.1), 1.22, z - 0.4);
        if (sx > 0) box(interior, 0.12, 0.32, 0.9, M.dark, sx * (W - 0.04), 2.86, z + 1.1);
      }
    }
    { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.09, 8, 36), M.panel); ring.position.set(0, 1.35, Z0 + 0.14); interior.add(ring); }
    // 吊装在顶梁下的白色 MOSS 550W（生活舱 / 走廊为白色涂装，与总控室的深色 MOSS 区分）
    { const hm = makeMoss(1.9, 1); mossHall = hm.g; mossHall.position.set(0.62, 1.70, 18.5); interior.add(mossHall);
      box(interior, 0.7, 0.1, 1.9, M.dark, 0.62, 3.58, 18.5); box(interior, 0.16, 0.3, 0.5, M.panel, 0.62, 3.72, 18.2);
      const he = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), M.red.clone()); he.scale.set(1, 1, 0.55); he.position.copy(MOSS_EYE_LOCAL).multiplyScalar(1.9 / MOSS_H).add(new THREE.Vector3(0, 0, 0.03)); mossHall.add(he);
      const hl = new THREE.PointLight(0xff5a44, 0.75, 3.2, 1.6); hl.position.set(MOSS_EYE_LOCAL.x, MOSS_EYE_LOCAL.y * 1.9 / MOSS_H, MOSS_EYE_LOCAL.z * 1.9 / MOSS_H + 0.4); mossHall.add(hl);
    }
    // 灯
    for (const z of [14, 26, 38]) { const l = new THREE.PointLight(0xcfe6ff, 22, 20, 1.5); l.position.set(0, 3.1, z); interior.add(l); }
  }
  /** 组装一台 MOSS 550W 机身：克隆内嵌 assets.moss，按 totalH 归一化（底部中心在原点，镜头朝 +z），
   *  tint<1 时整体压暗（总控室版本比走廊的白色涂装更深一些）；返回 { g, mats }，mats 用于受击变暗/重启复位 */
  function makeMoss(totalH, tint = 1) {
    const g = new THREE.Group();
    const mats = [];
    if (!assets.moss) return { g, mats };
    const k = totalH / MOSS_SRC.h;
    const m = assets.moss.clone(true);
    m.scale.setScalar(k);
    m.position.set(-MOSS_SRC.cx * k, -MOSS_SRC.y0 * k, -MOSS_SRC.cz * k);
    const cache = new Map();
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const conv = (mt) => {
        if (cache.has(mt)) return cache.get(mt);
        let n = mt.clone();
        if (n.isMeshPhysicalMaterial && ((n.transmission || 0) > 0 || (n.clearcoat || 0) > 0)) {
          const st = new THREE.MeshStandardMaterial({ color: n.color.clone(), map: n.map || null, roughness: n.roughness ?? 0.5, metalness: n.metalness ?? 0.5, transparent: n.transparent, opacity: n.opacity, side: n.side });
          if (n.emissive) { st.emissive.copy(n.emissive); st.emissiveMap = n.emissiveMap || null; st.emissiveIntensity = n.emissiveIntensity ?? 1; }
          n = st;
        }
        n.envMapIntensity = 1.35;
        if (n.metalness != null) n.metalness = Math.min(n.metalness, 0.45);
        if (n.roughness != null) n.roughness = THREE.MathUtils.clamp(n.roughness, 0.38, 0.82);
        if (tint !== 1) n.color.multiplyScalar(tint);
        n.userData.baseColor = n.color.clone();
        n.userData.baseEmissive = n.emissive ? n.emissive.clone() : null;
        n.userData.baseEmissiveIntensity = n.emissiveIntensity ?? 1;
        cache.set(mt, n); mats.push(n);
        return n;
      };
      if (Array.isArray(o.material)) o.material = o.material.map(conv); else o.material = conv(o.material);
    });
    g.add(m);
    return { g, mats };
  }

  /** 伏特加酒瓶：玻璃瓶身 + 瓶颈 + 瓶盖 + 标签 */
  function bottleMesh(parent, x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const glass = new THREE.MeshStandardMaterial({ color: 0x2f6a4f, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.88, emissive: 0x0a2416, emissiveIntensity: 0.5 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.3, 16), glass); body.position.y = 0.15; g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 0.16, 14), glass); neck.position.y = 0.38; g.add(neck);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.3, metalness: 0.9 })); cap.position.y = 0.48; g.add(cap);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0915, 0.0915, 0.13, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.7, metalness: 0.0, emissive: 0x3a3428, emissiveIntensity: 0.35 })); label.position.y = 0.16; g.add(label);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.028, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xb52a22, roughness: 0.6, emissive: 0x3a0908, emissiveIntensity: 0.5 })); band.position.y = 0.16; g.add(band);
    if (parent) parent.add(g);
    return g;
  }

  function buildEVA() {
    evaGrp = new THREE.Group(); evaGrp.visible = false; scene.add(evaGrp);
    // 平台甲板
    box(evaGrp, 38, 0.8, 36, M.hull, EX, -0.4, -3);
    box(evaGrp, 38.2, 0.06, 0.5, M.amber, EX, 0.03, 14.6); box(evaGrp, 38.2, 0.06, 0.5, M.amber, EX, 0.03, -20.6);
    for (let k = 0; k < 8; k++) box(evaGrp, 0.9, 0.03, 0.34, M.amber, EX - 16 + k * 4.6, 0.02, 7.5); // 甲板警示条
    // 栏杆
    for (const sx of [-1, 1]) {
      const x = EX + sx * 18.6;
      box(evaGrp, 0.1, 0.1, 34, M.panel, x, 1.1, -3);
      box(evaGrp, 0.08, 0.08, 34, M.panel, x, 0.62, -3);
      for (let z = -20; z <= 14; z += 4.2) box(evaGrp, 0.12, 1.15, 0.12, M.dark, x, 0.56, z);
    }
    box(evaGrp, 37.2, 0.1, 0.1, M.panel, EX, 1.1, 14.6);
    for (let k = 0; k < 9; k++) box(evaGrp, 0.12, 1.15, 0.12, M.dark, EX - 16.8 + k * 4.2, 0.56, 14.6);
    // 控制台 A（泄压杆 / 点火旁路搭铁）
    box(evaGrp, 2.2, 1.15, 1.3, M.panel, 213, 0.575, -6);
    box(evaGrp, 2.0, 0.08, 1.1, M.dark, 213, 1.2, -6);
    panelAMat[0] = new THREE.MeshStandardMaterial({ color: 0x0c2a3c, emissive: 0x39c2ff, emissiveIntensity: 1.1, roughness: 0.25 });
    const scrA = box(evaGrp, 1.4, 0.04, 0.62, panelAMat[0], 213, 1.28, -6.15); scrA.rotation.x = -0.45;
    box(evaGrp, 0.5, 0.42, 0.42, M.dark, 213.55, 1.42, -6.05);
    leverA = new THREE.Group(); leverA.position.set(213.55, 1.42, -6.05);
    const lvBody = box(leverA, 0.07, 0.52, 0.07, M.white, 0, 0.26, 0);
    box(leverA, 0.2, 0.1, 0.2, new THREE.MeshStandardMaterial({ color: 0xd23a2a, roughness: 0.5, emissive: 0x4a0e08, emissiveIntensity: 0.6 }), 0, 0.54, 0);
    leverA.rotation.x = 0.55; evaGrp.add(leverA);
    box(evaGrp, 2.3, 0.1, 1.4, M.amber, 213, 0.04, -4.3); // 站位标记
    // 配电箱 B（队友负责）
    box(evaGrp, 0.9, 2.1, 1.5, M.panel, 188, 1.05, -8);
    box(evaGrp, 0.1, 1.4, 1.1, M.dark, 187.55, 1.2, -8);
    panelBMat[0] = new THREE.MeshStandardMaterial({ color: 0x3a2408, emissive: 0xffa62a, emissiveIntensity: 1.3, roughness: 0.3 });
    box(evaGrp, 0.06, 0.34, 1.0, panelBMat[0], 187.5, 1.75, -8);
    for (let k = 0; k < 4; k++) box(evaGrp, 0.06, 0.12, 0.12, k < 2 ? M.red : new THREE.MeshStandardMaterial({ color: 0x0f3020, emissive: 0x37e08a, emissiveIntensity: 1.2 }), 187.5, 0.75, -8.4 + k * 0.27);
    box(evaGrp, 1.3, 0.1, 1.5, M.amber, 186.2, 0.04, -8);
    // 储罐 / 桁架 / 天线
    for (const [x, z] of [[209, -2.5], [209, 0.2]]) { cyl(evaGrp, 1.05, 1.05, 4.4, M.white, x, 2.2, z, 18); cyl(evaGrp, 1.08, 1.08, 0.5, M.amber, x, 3.1, z, 18); }
    box(evaGrp, 0.5, 5.5, 0.5, M.panel, 182.6, 2.75, 2);
    box(evaGrp, 4.2, 0.22, 0.22, M.panel, 184.6, 5.4, 2);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), M.white); dish.position.set(186.4, 5.9, 2); dish.rotation.x = 2.2; evaGrp.add(dish);
    // 舱门（返回用）
    box(evaGrp, 2.4, 2.9, 0.5, M.dark, EX, 1.45, 13.5);
    box(evaGrp, 2.0, 2.5, 0.2, M.panel, EX, 1.3, 13.3);
    box(evaGrp, 2.6, 0.14, 0.3, M.strip, EX, 3.0, 13.3);
    box(evaGrp, 0.12, 2.3, 0.1, M.amber, EX - 0.12, 1.35, 13.2);
    // 队友（张鹏）—— 优先用 NASA Z2 舱外航天服模型；没有模型时回退到程序化宇航员
    teammate = new THREE.Group(); teammate.position.set(196.5, 0, 1.5);
    if (assets.astronaut) {
      try {
        // Z2 航天服（v7 蒙皮版）：SkeletonUtils.clone 克隆骨骼与蒙皮；模型正面为 +Z
        const gm = cloneSkeleton(assets.astronaut);
        gm.updateMatrixWorld(true);
        const b0 = new THREE.Box3().setFromObject(gm), s0 = b0.getSize(new THREE.Vector3());
        gm.scale.setScalar(1.88 / Math.max(0.001, s0.y)); gm.updateMatrixWorld(true);
        const b1 = new THREE.Box3().setFromObject(gm);
        gm.position.set(-(b1.min.x + b1.max.x) / 2, -b1.min.y, -(b1.min.z + b1.max.z) / 2);
        gm.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const mm of ms) if (mm) { mm.envMapIntensity = 0.75; mm.needsUpdate = true; } } });
        teammate.add(gm); tmModel = gm;
        tmBones = { armL: gm.getObjectByName('ArmL'), armR: gm.getObjectByName('ArmR'), legL: gm.getObjectByName('LegL'), legR: gm.getObjectByName('LegR') };
        for (const k of Object.keys(tmBones)) {
          const b = tmBones[k];
          if (!b) { delete tmBones[k]; continue; }
          // glTF 骨骼节点自带静止姿态四元数（骨 Y 轴沿骨长）：动画必须“restQ × 增量旋转”，不能直接写 rotation.x
          b.userData.restQ = b.quaternion.clone(); b.userData.ang = 0;
        }
        tmArmL = null; tmArmR = null;
        console.log('[astronaut] Z2 蒙皮已载入 · 骨骼', Object.keys(tmBones).join(','));
      } catch (e) { console.warn('[astronaut] glb 载入失败，回退程序化宇航员', e); tmModel = null; }
    }
    if (!tmModel) {
    const torso = cyl(teammate, 0.34, 0.38, 0.95, M.white, 0, 1.18, 0, 16);
    box(teammate, 0.62, 0.78, 0.34, M.panel, 0, 1.22, -0.34); // 背包
    box(teammate, 0.56, 0.26, 0.42, M.hull, 0, 1.62, 0.02);  // 肩甲
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), M.white); helmet.position.set(0, 1.86, 0); teammate.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12, -0.9, 1.8, 1.1, 1.3), M.gold); visor.position.set(0, 1.86, 0.06); teammate.add(visor);
    for (const sx of [-1, 1]) {
      box(teammate, 0.24, 0.84, 0.28, M.white, sx * 0.18, 0.44, 0); box(teammate, 0.26, 0.16, 0.36, M.rubber, sx * 0.18, 0.08, 0.03);
      const arm = new THREE.Group(); arm.position.set(sx * 0.44, 1.56, 0); arm.rotation.z = sx * 0.12;
      box(arm, 0.18, 0.62, 0.2, M.white, 0, -0.3, 0); box(arm, 0.2, 0.2, 0.24, M.amber, 0, -0.66, 0);
      teammate.add(arm); if (sx < 0) tmArmL = arm; else tmArmR = arm;
    }
    }
    evaGrp.add(teammate);
    const l = new THREE.PointLight(0xbfd8ff, 26, 34, 1.4); l.position.set(EX, 8, 0); evaGrp.add(l);
    const l2 = new THREE.PointLight(0xffb060, 12, 16, 1.5); l2.position.set(187.2, 2.2, -7.2); evaGrp.add(l2);
  }

  /* ---------- ③ 主控站（MOSS） ---------- */
  function buildControlRoom() {
    const W = 6, H = 4.2, Z0 = -22, Z1 = -2, L = Z1 - Z0, zc = (Z0 + Z1) / 2;
    box(interior, W * 2, 0.2, L, M.floor, 0, -0.1, zc);
    box(interior, W * 2, 0.2, L, M.panel, 0, H + 0.1, zc);
    box(interior, 0.5, 0.03, L - 2, M.strip, 0, 0.02, zc);
    for (const sx of [-1, 1]) {
      box(interior, 0.26, 1.0, L, M.hull, sx * (W + 0.13), 0.5, zc);
      box(interior, 0.26, H - 2.6, L, M.hull, sx * (W + 0.13), (H + 2.6) / 2, zc);
      box(interior, 0.06, 1.6, L, M.glass, sx * (W + 0.02), 1.8, zc);
      box(interior, 0.3, 0.16, L, M.dark, sx * (W - 0.05), 1.0, zc); box(interior, 0.3, 0.16, L, M.dark, sx * (W - 0.05), 2.6, zc);
      for (let z = Z0 + 2; z <= Z1 - 1; z += 4.5) box(interior, 0.34, H, 0.34, M.panel, sx * (W - 0.14), H / 2, z);
    }
    // 后壁（z=Z1）：通往 B 区连接通道的门洞（宽 2.4 / 高 2.7），玩家从走廊步行进入主控站
    box(interior, W - 1.2, H, 0.3, M.hull, -(W + 1.2) / 2, H / 2, Z1 + 0.15);   // 左段 x∈[-6,-1.2]
    box(interior, W - 1.2, H, 0.3, M.hull, (W + 1.2) / 2, H / 2, Z1 + 0.15);    // 右段 x∈[1.2,6]
    box(interior, 2.4, H - 2.7, 0.3, M.hull, 0, (H + 2.7) / 2, Z1 + 0.15);      // 门楣
    box(interior, 0.18, 2.86, 0.46, M.panel, -1.29, 1.43, Z1 + 0.15); box(interior, 0.18, 2.86, 0.46, M.panel, 1.29, 1.43, Z1 + 0.15);
    box(interior, 2.76, 0.16, 0.46, M.panel, 0, 2.86, Z1 + 0.15);
    box(interior, 1.9, 0.12, 0.1, M.strip, 0, 3.06, Z1 - 0.02);
    box(interior, 0.5, 0.26, 0.08, M.red, 0.86, 2.28, Z1 - 0.04);
    // 前壁（z=Z0）：观景大窗
    box(interior, W * 2, 0.9, 0.3, M.hull, 0, 0.45, Z0 - 0.1);
    box(interior, W * 2, 0.9, 0.3, M.hull, 0, H - 0.45, Z0 - 0.1);
    for (const x of [-W, -2.3, 2.3, W]) box(interior, 0.5, H, 0.3, M.hull, x === -W || x === W ? x + Math.sign(x) * 0.1 : x, H / 2, Z0 - 0.1);
    box(interior, W * 2, H - 1.8, 0.06, M.glass, 0, H / 2, Z0 - 0.02);
    box(interior, W * 2, 0.22, 0.4, M.dark, 0, 0.95, Z0 + 0.08); box(interior, W * 2, 0.22, 0.4, M.dark, 0, H - 0.92, Z0 + 0.08);
    // 顶灯
    for (const z of [-6, -13, -19]) { box(interior, 3.4, 0.06, 0.3, M.strip, 0, H - 0.04, z); const l = new THREE.PointLight(0xcfe6ff, 24, 26, 1.45); l.position.set(0, H - 0.5, z); interior.add(l); }
    // 主控制台
    box(interior, 4.0, 0.95, 1.4, M.panel, 0, 0.475, -15.1);
    box(interior, 4.2, 0.1, 1.55, M.dark, 0, 0.99, -15.1);
    const scr = box(interior, 3.5, 0.06, 0.95, M.screen, 0, 1.14, -14.95); scr.rotation.x = -0.38;
    for (let k = 0; k < 10; k++) { const m = new THREE.MeshStandardMaterial({ color: 0x102030, emissive: k % 3 === 0 ? 0xffb040 : 0x53e0ff, emissiveIntensity: 1.3, roughness: 0.3 }); consoleMats.push(m); box(interior, 0.22, 0.05, 0.14, m, -1.7 + k * 0.38, 1.235, -14.55); }
    box(interior, 1.9, 0.12, 0.8, M.hull, 0, 0.06, -12.6); // 踏板
    // 主控站侧墙设备屏与顶部管线
    for (const sx of [-1, 1]) {
      for (let z = -20; z <= -5; z += 5) {
        box(interior, 0.1, 0.7, 1.6, M.panel, sx * (W - 0.03), 1.55, z);
        box(interior, 0.06, 0.4, 0.95, M.screen, sx * (W - 0.1), 1.66, z);
        box(interior, 0.06, 0.12, 0.4, M.amber, sx * (W - 0.1), 1.26, z - 0.42);
      }
      for (const yy of [H - 0.42, H - 0.62]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L - 1, 8), M.dark); p.rotation.x = Math.PI / 2; p.position.set(sx * 4.6, yy, zc); interior.add(p); }
    }
    // 红色地面引导灯带（MOSS 死亡后随 mossRingMats 一起熄灭）
    for (const sx of [-1, 1]) { const m = new THREE.MeshStandardMaterial({ color: 0x300806, emissive: 0xff2a16, emissiveIntensity: 0.9, roughness: 0.4 }); mossRingMats.push(m); box(interior, 0.05, 0.02, 11.5, m, sx * 1.5, 0.02, -8.6); }
    // MOSS：550W 机身（吊臂 + 机身 + 圆形主镜头；材质略压暗，镜头前加红色发光球与光晕）
    moss = new THREE.Group(); moss.position.copy(MOSS_POS);
    { const mm = makeMoss(MOSS_H, 0.52); moss.add(mm.g); mossMats = mm.mats; }
    mossEye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshStandardMaterial({ color: 0xff3a22, emissive: 0xff2210, emissiveIntensity: 2.4, roughness: 0.2 }));
    mossEye.scale.set(1, 1, 0.55); mossEye.position.copy(MOSS_EYE_LOCAL).add(new THREE.Vector3(0, 0, 0.04)); moss.add(mossEye);
    mossEyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,130,100,1)', 'rgba(255,46,24,.55)', 'rgba(255,20,10,0)'), color: 0xff3a22, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    mossEyeGlow.position.copy(MOSS_EYE_LOCAL).add(new THREE.Vector3(0, 0, 0.14)); mossEyeGlow.scale.set(1.15, 1.15, 1); moss.add(mossEyeGlow);
    // 被砸中后的火焰（加色 sprite，命中后才显示；挂在 moss 组内，随模型局部坐标）
    mossFire = new THREE.Group(); mossFire.visible = false; moss.add(mossFire);
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,244,200,1)', 'rgba(255,156,60,.8)', 'rgba(200,60,10,0)'), color: i % 3 === 0 ? 0xffd070 : 0xff8a3a, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      sp.position.set(MOSS_EYE_LOCAL.x + Math.sin(i * 2.1) * 0.55, 0.45 + ((i * 0.37) % 1.7), MOSS_EYE_LOCAL.z + 0.18 + Math.sin(i * 1.7) * 0.3);
      sp.scale.set(1.15, 1.55, 1); mossFire.add(sp); mossFireSprites.push(sp);
    }
    interior.add(moss);
    mossLight = new THREE.PointLight(0xff2a16, 6.5, 9, 1.6); mossLight.position.set(MOSS_EYE_W.x, MOSS_EYE_W.y, MOSS_EYE_W.z + 1.5); interior.add(mossLight);
    mossFireLight = new THREE.PointLight(0xff7a20, 0, 14, 1.5); mossFireLight.position.set(MOSS_EYE_W.x, MOSS_EYE_W.y - 0.1, MOSS_EYE_W.z + 1.2); interior.add(mossFireLight);
    // 红色警示灯环 + 标识
    for (let k = 0; k < 5; k++) { const m = new THREE.MeshStandardMaterial({ color: 0x300806, emissive: 0xff2a16, emissiveIntensity: 1.1, roughness: 0.4 }); mossRingMats.push(m); box(interior, 0.9, 0.1, 0.12, m, -4.4 + k * 2.2, H - 0.24, Z0 + 0.35); }
    box(interior, 1.7, 0.34, 0.1, M.dark, 0, 2.55, Z0 + 0.16); box(interior, 1.3, 0.12, 0.06, M.red, 0, 2.55, Z0 + 0.22);
    // 台面上的酒瓶（若走廊里没拿，可以在这里拿）
    bottleRoom = bottleMesh(interior, 1.45, 1.03, -14.8);
    // 手持酒瓶（第一人称）
    heldBottle = bottleMesh(null, 0, 0, 0); heldBottle.scale.setScalar(0.82); heldBottle.visible = false; scene.add(heldBottle);
    // 抛出的酒瓶
    throwBottle = bottleMesh(null, 0, 0, 0); throwBottle.visible = false; scene.add(throwBottle);
  }

  /* ---------- ④ B 区连接通道（A 区走廊远端 → 主控站后门，L 形三段，全部为站内设备通道风格） ---------- */
  function buildPassage() {
    passage = new THREE.Group(); interior.add(passage);
    const T = 0.24, H1 = 3.0, H3 = 2.8;
    const floorCeil = (x1, x2, z1, z2, h) => {
      box(passage, x2 - x1, 0.2, z2 - z1, M.floor, (x1 + x2) / 2, -0.1, (z1 + z2) / 2);
      box(passage, x2 - x1, 0.2, z2 - z1, M.dark, (x1 + x2) / 2, h + 0.1, (z1 + z2) / 2);
    };
    const wallX = (z, x1, x2, h) => box(passage, x2 - x1, h, T, M.hull, (x1 + x2) / 2, h / 2, z);
    const wallZ = (x, z1, z2, h) => box(passage, T, h, z2 - z1, M.hull, x, h / 2, (z1 + z2) / 2);
    // leg1：从走廊远端向 +X —— 内空 x∈[-1.4,14.82], z∈[44.3,46.7]
    floorCeil(-1.52, 12.30, 44.3, 46.7, H1);
    wallX(46.82, -1.64, 15.06, H1); wallZ(-1.52, 44.3, 46.94, H1);
    wallX(44.18, 3.0, 15.06, H1);   // leg1 南墙：x∈[-3,3] 段由 A 区走廊远端舱壁兼任，x>3 这段补齐（否则看向太空）
    // leg2：沿 -Z 直行 —— 内空 x∈[12.42,14.82], z∈[-2.0,46.7]
    floorCeil(12.30, 15.06, -2.12, 46.94, H1);
    wallZ(14.94, -2.12, 46.94, H1); wallZ(12.30, -2.12, 44.3, H1); wallX(-2.12, 12.30, 15.06, H1);
    // leg3：向 -X 直达主控站后门 —— 内空 x∈[-1.2,14.82], z∈[-1.70,0.70]
    floorCeil(-1.44, 12.30, -1.94, 0.82, H3);
    wallX(0.82, -1.44, 15.06, H3); wallX(-1.82, 6.0, 15.06, H3); wallZ(-1.32, -1.70, 0.94, H3);
    // 地面导向灯带（沿中线）
    box(passage, 12.4, 0.03, 0.06, M.amber, 5.4, 0.02, 45.5);
    box(passage, 0.06, 0.03, 45.2, M.amber, 13.62, 0.02, 20.9);
    box(passage, 13.2, 0.03, 0.06, M.amber, 6.6, 0.02, -0.5);
    // 肋框 + 顶部灯带
    for (let x = 0.6; x < 12; x += 3.6) {
      box(passage, 0.22, H1, 0.2, M.panel, x, H1 / 2, 44.42); box(passage, 0.22, H1, 0.2, M.panel, x, H1 / 2, 46.58);
      box(passage, 0.22, 0.2, 2.16, M.panel, x, H1 - 0.1, 45.5);
      box(passage, 1.1, 0.05, 0.28, M.strip, x + 1.8, H1 - 0.03, 45.5);
    }
    for (let z = 43.0; z > -1.6; z -= 3.8) {
      box(passage, 0.2, H1, 0.22, M.panel, 12.54, H1 / 2, z); box(passage, 0.2, H1, 0.22, M.panel, 14.70, H1 / 2, z);
      box(passage, 2.16, 0.2, 0.22, M.panel, 13.62, H1 - 0.1, z);
      box(passage, 0.28, 0.05, 1.1, M.strip, 13.62, H1 - 0.03, z - 1.9);
    }
    for (let x = 0.8; x < 12.5; x += 3.0) {
      box(passage, 0.2, H3, 0.2, M.panel, x, H3 / 2, -1.56); box(passage, 0.2, H3, 0.2, M.panel, x, H3 / 2, 0.56);
      box(passage, 0.2, 0.2, 2.12, M.panel, x, H3 - 0.1, -0.5);
      box(passage, 1.1, 0.05, 0.28, M.strip, x + 1.5, H3 - 0.03, -0.5);
    }
    // 墙面设备屏 / 状态灯
    for (let x = 2.2; x < 11.2; x += 4.2) {
      box(passage, 1.3, 0.56, 0.08, M.panel, x, 1.52, 44.36); box(passage, 0.72, 0.32, 0.05, M.screen, x - 0.24, 1.56, 44.41); box(passage, 0.5, 0.3, 0.05, M.screen, x + 0.48, 1.44, 44.41);
      box(passage, 0.3, 0.1, 0.05, M.amber, x + 0.45, 1.2, 44.41);
    }
    for (const zz of [30, 14]) {
      box(passage, 0.08, 0.56, 1.3, M.panel, 12.46, 1.52, zz); box(passage, 0.05, 0.32, 0.72, M.screen, 12.50, 1.56, zz - 0.24); box(passage, 0.05, 0.3, 0.5, M.screen, 12.50, 1.44, zz + 0.48);
    }
    for (const xx of [3.2, 8.6]) { box(passage, 1.3, 0.56, 0.08, M.panel, xx, 1.52, 0.66); box(passage, 0.72, 0.32, 0.05, M.screen, xx - 0.24, 1.56, 0.61); }
    // 管线
    { const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 16.0, 8), M.dark); p1.rotation.z = Math.PI / 2; p1.position.set(6.6, 2.74, 46.6); passage.add(p1); }
    { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 48.6, 8), M.dark); p2.rotation.x = Math.PI / 2; p2.position.set(14.74, 2.74, 22.4); passage.add(p2); }
    { const p3 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 13.0, 8), M.dark); p3.rotation.z = Math.PI / 2; p3.position.set(8.1, 2.54, -1.6); passage.add(p3); }
    // 通道照明
    for (const [x, y, z] of [[4, 2.7, 45.5], [10, 2.7, 45.5], [13.62, 2.7, 37], [13.62, 2.7, 24], [13.62, 2.7, 10], [13.62, 2.6, -0.6], [6.2, 2.5, -0.5], [11.2, 2.5, -0.5]]) {
      const l = new THREE.PointLight(0xcfe6ff, 24, 16, 1.5); l.position.set(x, y, z); passage.add(l);
    }
  }

  /* ============================ 阶段切换 ============================ */
  function setHudForPhase() {
    const p = S.phase;
    const launch = p === 'aim' || p === 'ignite' || p === 'failed';
    ui.top.classList.toggle('hidden', !launch);
    for (const el of ui.launchEls) if (el) el.classList.toggle('hidden', !launch);
    const fpPhase = p === 'corridor' || p === 'eva' || p === 'control';
    ui.cross.classList.toggle('hidden', !fpPhase);
    ui.obj.classList.toggle('hidden', !(p === 'corridor' || p === 'eva' || p === 'control' || p === 'talk'));
    ui.act.classList.toggle('hidden', true);
    ui.dlg.classList.toggle('hidden', p !== 'talk');
    ui.item.classList.toggle('hidden', !(fpPhase && P.held));
    if (launch) { ui.reticle.classList.toggle('hidden', p !== 'aim'); ui.target.classList.toggle('hidden', p !== 'aim'); ui.lockWrap.classList.toggle('hidden', p !== 'aim'); ui.tlock.classList.toggle('hidden', p !== 'aim'); }
  }
  function showObj(title, sub) { ui.objTitle.textContent = title; ui.objSub.textContent = sub; }
  function setAct(label) { if (label) { ui.act.textContent = label; ui.act.classList.remove('hidden'); } else ui.act.classList.add('hidden'); }

  /** 走廊/通道可走区域：闸门未开时只有 A 区走廊；出舱任务后闸门打开 → 走廊 + 门洞 + B 区连接通道三段 + 主控站后门 + 主控站 */
  function corridorRooms() { return P.gateOpen ? [ROOM.corridor, ROOM.gate, ROOM.leg1, ROOM.leg2, ROOM.leg3, ROOM.door, ROOM.control] : [ROOM.corridor]; }

  function goCorridor(resetPos = true) {
    S.phase = 'corridor'; P.stage = 'toEVA'; P.gateOpen = 0; P.gateAnim = 0; P.retStep = 0;
    if (gateFar) { gateFar.position.x = 0; gateFar.visible = true; }
    if (gateLamp) gateLamp.material = M.red;
    interior.visible = true; evaGrp.visible = false; station.visible = false;
    bottleHall.visible = !P.held; bottleRoom.visible = !P.held; heldBottle.visible = false;
    fp.setEye(1.68);
    fp.setWorld(null, CORRIDOR_BLOCKERS, corridorRooms());
    if (resetPos) fp.setPose(0, 41.5, 0, 0);
    fp.setEnabled(true);
    camera.fov = 70; camera.updateProjectionMatrix();
    setHudForPhase();
    showObj('领航员空间站 · A 区走廊', P.held ? (isTouch() ? '带着酒瓶去走廊另一头的气闸舱门，点「出舱」' : '带着酒瓶去走廊另一头的气闸舱门，按 E 出舱') : '前往走廊另一头的气闸舱门；柜顶上有东西可以带上');
  }
  /** EVA 全部完成后：自己从气闸走回 A 区走廊（面朝 +Z 主控站方向），远端闸门已解锁；不再瞬移 */
  function goCorridorReturn() {
    S.phase = 'corridor'; P.stage = 'return'; P.retStep = 0; P.gateOpen = 1; P.gateAnim = 0;
    interior.visible = true; evaGrp.visible = false; station.visible = false;
    bottleHall.visible = !P.held; bottleRoom.visible = !P.held; heldBottle.visible = false;
    fp.setEye(1.68);
    fp.setWorld(null, CORRIDOR_BLOCKERS, corridorRooms());
    fp.setPose(0, 10.4, Math.PI, 0);
    fp.setEnabled(true);
    camera.fov = 70; camera.updateProjectionMatrix();
    setHudForPhase();
    showObj('领航员空间站 · A 区走廊', isTouch() ? '主控站已解锁 · 沿走廊走到另一端的舱门，进入 B 区连接通道' : '主控站已解锁 · 沿走廊走到另一端的舱门（按住 Shift 可快走）');
    toast('回到站内 · 走廊另一头传来门锁解锁的声音', 3);
  }
  function goEVA() {
    S.phase = 'eva'; P.evaStep = 0; P.autoT = 0;
    interior.visible = false; evaGrp.visible = true; station.visible = false;
    heldBottle.visible = false;
    fp.setEye(1.68);
    fp.setWorld({ minX: EX - 17.6, maxX: EX + 17.6, minZ: -19.8, maxZ: 13.4 }, [
      { x1: 211.8, x2: 214.2, z1: -6.8, z2: -5.2 }, { x1: 185.4, x2: 188.5, z1: -8.9, z2: -7.1 },
      { x1: 207.8, x2: 210.2, z1: -3.8, z2: 1.5 }, { x1: 196, x2: 197, z1: 0.8, z2: 2.2 },
    ]);
    fp.setPose(EX, 10.5, 0, 0);
    fp.setEnabled(true);
    camera.fov = 72; camera.updateProjectionMatrix();
    leverA.rotation.x = 0.55; panelAMat[0].emissive.setHex(0x39c2ff);
    panelBMat[0].emissive.setHex(0xffa62a);
    teammate.position.set(196.5, 0, 1.5); teammate.rotation.y = Math.atan2(EX - 196.5, 10.5 - 1.5); tmWalk = 0; resetTeammatePose();
    setHudForPhase();
    showObj('舱外 EVA · 与队友配合', EVA_STEPS[0].hint);
    toast('出舱完成 · 队友张鹏就在旁边，跟着提示配合操作', 2.8);
  }
  /** 玩家自己走进主控站、走到 MOSS 面前时触发：保持第一人称机位（可转头），锁住脚步，开始对话 */
  function beginTalk() {
    S.phase = 'talk'; P.dlgIdx = 0;
    P.talkX = fp.S.x; P.talkZ = fp.S.z;
    heldBottle.visible = false;
    // 进入主控站后，若还没拿到酒瓶，把主控室台面上的酒瓶显示出来
    bottleRoom.visible = !P.held;
    setHudForPhase();
    showObj('主控站', 'MOSS 的红色摄像头正对着你');
    updateDialog();
    sound.blip(520, 0.12, 'sine', 0.08);
  }
  function updateDialog() {
    const d = DIALOG[Math.min(P.dlgIdx, DIALOG.length - 1)];
    ui.dlgWho.textContent = d.who; ui.dlgTxt.textContent = d.txt; ui.dlg.classList.remove('hidden');
  }
  function advanceDialogue() {
    if (S.phase !== 'talk') return;
    sound.blip(DIALOG[P.dlgIdx].who === 'MOSS' ? 520 : 720, 0.07, 'sine', 0.07);
    P.dlgIdx++;
    if (P.dlgIdx >= DIALOG.length) {
      ui.dlg.classList.add('hidden');
      S.phase = 'control'; fp.setEnabled(true);
      camera.fov = 70; camera.updateProjectionMatrix();
      fp.setEye(1.68);
      fp.setWorld({ minX: -5.35, maxX: 5.35, minZ: -20.9, maxZ: -2.0 }, CONTROL_BLOCKERS, null);
      // 对话结束后原地恢复行动（不瞬移）：保留玩家走进主控站时的站位，只把视角轻轻抬向 MOSS
      fp.setPose(fp.S.x, fp.S.z, fp.S.yaw, Math.max(0.03, Math.min(0.12, fp.S.pitch)));
      setHudForPhase();
      showObj('MOSS 拒绝交出控制权', P.held ? (isTouch() ? '抬头瞄准 MOSS 的红色摄像头，点「砸向 MOSS」' : '抬头瞄准 MOSS 的红色摄像头，按 E 把酒瓶砸过去') : '台面上有只伏特加酒瓶，先拿上它');
      return;
    }
    updateDialog();
  }
  function pickBottle(mesh) {
    P.held = true; if (mesh) mesh.visible = false;
    heldBottle.visible = true;
    sound.blip(880, 0.1, 'triangle', 0.12); sound.blip(1180, 0.14, 'sine', 0.1);
    ui.item.classList.remove('hidden');
    toast('拿到了：伏特加酒瓶', 2.2);
  }
  function startSmash() {
    if (S.phase !== 'control' || !P.held) return;
    S.phase = 'smash'; P.smashT = 0; P.smashHit = false;
    fp.setEnabled(false); heldBottle.visible = false;
    throwBottle.visible = true; P.botT = 0.0;
    { const f = fp.lookDir(_vDir), r = fp.right(_vRight); P.smashFrom = { x: camera.position.x + f.x * 0.55 + r.x * 0.24, y: camera.position.y - 0.32, z: camera.position.z + f.z * 0.55 + r.z * 0.24 }; }
    sound.blip(300, 0.1, 'triangle', 0.12);
    setHudForPhase(); showObj('', ''); ui.obj.classList.add('hidden'); ui.act.classList.add('hidden');
  }
  function mossDie() {
    P.mossDead = 1; P.mossDeadT = 0; P.saidLine = false;
    mossEye.material.emissive.setHex(0x000000); mossEye.material.color.setHex(0x1a0a08); mossEye.material.emissiveIntensity = 0;
    if (mossEyeGlow) mossEyeGlow.visible = false;
    mossLight.intensity = 0.1; mossLight.color.setHex(0x401008);
    mossRingMats.forEach((m) => { m.emissive.setHex(0x2a0a06); m.emissiveIntensity = 0.25; });
    consoleMats.forEach((m, i) => { if (i % 3 === 0) { m.emissive.setHex(0x552200); } });
    mossMats.forEach((m) => { m.color.copy(m.userData.baseColor).multiplyScalar(0.42); if (m.emissive) m.emissive.setHex(0x301008); });
    mossFire.visible = true; mossFireLight.intensity = 26; mossFire.visible = true;
  }
  function mossReset() {
    mossEye.material.emissive.setHex(0xff2210); mossEye.material.emissiveIntensity = 2.4; mossEye.material.color.setHex(0xff3a22); mossEye.scale.set(1, 1, 0.55);
    if (mossEyeGlow) mossEyeGlow.visible = true;
    mossLight.intensity = 6.5; mossLight.color.setHex(0xff2a16);
    mossRingMats.forEach((m) => { m.emissive.setHex(0xff2a16); m.emissiveIntensity = 1.1; });
    mossMats.forEach((m) => { m.color.copy(m.userData.baseColor); if (m.emissive) { m.emissive.copy(m.userData.baseEmissive || new THREE.Color(0)); m.emissiveIntensity = m.userData.baseEmissiveIntensity; } });
    if (mossFire) mossFire.visible = false; if (mossFireLight) mossFireLight.intensity = 0;
  }
  /** 命中后的火焰跳动 */
  function tickMossFire(t) {
    if (!mossFire || !mossFire.visible) return;
    for (let i = 0; i < mossFireSprites.length; i++) {
      const sp = mossFireSprites[i]; const f = 0.75 + 0.25 * Math.sin(t * (9 + i * 1.7) + i * 2.3);
      sp.scale.set(1.0 + 0.3 * f, 1.35 + 0.5 * f, 1); sp.material.opacity = 0.65 + 0.3 * f;
      sp.position.y += Math.sin(t * 6 + i) * 0.0016;
    }
    if (mossFireLight) mossFireLight.intensity = 22 + 8 * Math.sin(t * 17) + 4 * Math.sin(t * 7.3);
  }
  function startLaunch() {
    S.phase = 'aim'; S.t = 0; S.rx = 0; S.ry = 0; S.lock = 0; S.timeLeft = TIME_LIMIT; S.locked = false; S.ignT = 0; S.camA = 0.6;
    interior.visible = false; evaGrp.visible = false; station.visible = true; holdBottleOff(); if (mossFire) mossFire.visible = false; if (mossFireLight) mossFireLight.intensity = 0;
    station.position.set(0, 0, 0); station.rotation.set(0, 0, 0); station.scale.setScalar(1);
    flames.forEach((f) => { f.material.opacity = 0; });
    ui.flash.style.opacity = 0;
    camera.fov = 50; camera.updateProjectionMatrix();
    updateCamera(0, true);
    setHudForPhase(); updateHUD();
    toast('MOSS 离线 · 手动操控已解锁：把准星压在木星上并按住「锁定」', 3.4);
  }
  function holdBottleOff() { heldBottle.visible = false; throwBottle.visible = false; }

  /* ============================ 交互（E / 交互按钮） ============================ */
  function nearBottleHall() { return Math.hypot(fp.S.x - 2.5, fp.S.z - 28) < 2.7; }
  function nearBottleRoom() { return Math.hypot(fp.S.x - 1.45, fp.S.z - (-13.9)) < 2.4; }
  function nearHatch() { return fp.S.z < 11.2 && Math.abs(fp.S.x) < 1.6; }
  function nearPanelA() { return Math.hypot(fp.S.x - 213, fp.S.z - (-4.6)) < 2.9; }
  function nearPanelB() { return Math.hypot(fp.S.x - 186.6, fp.S.z - (-8)) < 2.9; }
  function nearExitHatch() { return Math.hypot(fp.S.x - EX, fp.S.z - 12.2) < 2.8; }

  function onInteract() {
    if (!active) return;
    const p = S.phase;
    if (p === 'corridor') {
      if (P.stage !== 'toEVA') return;
      if (!P.held && nearBottleHall() && fp.facing(2.5, 1.8, 28, 3.2, 0.25)) { pickBottle(bottleHall); showObj('领航员空间站 · A 区走廊', isTouch() ? '带着酒瓶去走廊另一头的气闸舱门，点「出舱」' : '带着酒瓶去走廊另一头的气闸舱门，按 E 出舱'); return; }
      if (nearHatch()) { sound.blip(420, 0.3, 'square', 0.12); P.dim = 1; goEVA(); return; }
    } else if (p === 'eva') {
      if (P.evaStep >= EVA_STEPS.length) {
        if (nearExitHatch()) { sound.blip(420, 0.3, 'square', 0.12); P.dim = 1; goCorridorReturn(); }
        else toast('设备已恢复 · 走回气闸舱门返回空间站', 2.2);
        return;
      }
      const st = EVA_STEPS[P.evaStep]; if (!st || st.auto) return;
      if (st.panel === 'A' && nearPanelA()) evaAdvance();
      else if (st.panel === 'B' && nearPanelB()) evaAdvance();
      else toast(st.panel === 'A' ? '走到左侧控制台（发光的橙色站位）' : '走到右侧配电箱旁（队友那边）', 2);
    } else if (p === 'talk') { advanceDialogue(); }
    else if (p === 'control') {
      if (!P.held) { if (nearBottleRoom()) { pickBottle(bottleRoom); showObj('MOSS 拒绝交出控制权', isTouch() ? '抬头瞄准 MOSS 的红色摄像头，点「砸向 MOSS」' : '抬头瞄准 MOSS 的红色摄像头，按 E 把酒瓶砸过去'); } else toast('先拿台面上的伏特加酒瓶', 2); return; }
      if (fp.facing(MOSS_EYE_W.x, MOSS_EYE_W.y, MOSS_EYE_W.z, 40, 0.9)) startSmash();
      else toast('先抬头，把视线对准 MOSS 的红色摄像头', 2.2);
    }
  }
  function evaAdvance() {
    const st = EVA_STEPS[P.evaStep];
    if (st.panel === 'A') { leverA.rotation.x = -0.55; panelAMat[0].emissive.setHex(0x37e08a); sound.blip(520, 0.18, 'square', 0.14); setTimeout(() => { if (S.phase === 'eva') panelAMat[0].emissive.setHex(0x39c2ff); }, 900); }
    else { panelBMat[0].emissive.setHex(0x37e08a); sound.blip(660, 0.16, 'sine', 0.14); }
    P.evaStep++;
    if (P.evaStep === 1) { P.autoT = EVA_STEPS[1].auto; showObj('舱外 EVA · 与队友配合', EVA_STEPS[1].hint); toast('泄压完成 · 队友张鹏正走向配电箱…', 2.4); }
    else if (P.evaStep === 2) { showObj('舱外 EVA · 与队友配合', EVA_STEPS[2].hint); toast('队友：配电箱已断开！过来帮我确认一下读数', 2.6); }
    else if (P.evaStep === 3) { showObj('舱外 EVA · 与队友配合', EVA_STEPS[3].hint); toast('读数正常 · 队友：点火旁路就交给你了', 2.6); }
    else {
      // EVA 全部完成：不瞬移 —— 玩家自己走回气闸、穿过走廊与 B 区连接通道进入主控站
      sound.blip(880, 0.2, 'sine', 0.14); sound.blip(1180, 0.24, 'sine', 0.1);
      showObj('舱外 EVA · 返回气闸', '设备已恢复 · 走回舱门，返回空间站主控站');
      toast('队友：这边搞定了！你先回舱，我在外面收尾', 3.4);
    }
  }

  /* ============================ 外景瞄准（原第四幕玩法） ============================ */
  function updateCamera(dt, snap = false) {
    S.camA += dt * 0.016;
    const r = 1700 - (S.phase === 'ignite' ? Math.min(1, S.ignT / 4.2) * 420 : 0);
    const px = station.position.x + Math.sin(S.camA) * r, pz = station.position.z + Math.cos(S.camA) * r, py = station.position.y + 330 + 70 * Math.sin(S.camA * 0.7);
    if (snap) camera.position.set(px, py, pz); else { camera.position.x = damp(camera.position.x, px, 2.2, dt); camera.position.y = damp(camera.position.y, py, 2.2, dt); camera.position.z = damp(camera.position.z, pz, 2.2, dt); }
    camera.up.set(0, 1, 0);
    camera.lookAt(station.position.x, station.position.y + 40, station.position.z);
  }
  function updateHUD() {
    ui.timer.textContent = String(Math.max(0, Math.ceil(S.timeLeft)));
    ui.timer.classList.toggle('urgent', S.timeLeft <= 10);
    ui.lockFill.style.width = clamp(S.lock, 0, 100).toFixed(0) + '%';
    ui.lockFill.classList.toggle('full', S.lock >= 99);
  }
  function fail(reason) {
    if (S.phase !== 'aim') return;
    S.phase = 'failed'; sound.silence(); sound.thud();
    setHudForPhase(); ui.top.classList.remove('hidden');
    api.showModal?.('任务失败', reason, '重新尝试', () => { api.hideModal?.(); startLaunch(); sound.resume(); });
  }
  function beginIgnite() {
    S.phase = 'ignite'; S.ignT = 0; S.locked = true;
    setHudForPhase(); ui.top.classList.remove('hidden');
    sound.roar(4.6, 0.45, 90); sound.blip(880, 0.3, 'sine', 0.2);
    toast('点火 · 30 万吨燃料注入 · 航向：木星', 3.2);
  }
  function aimStep(dt) {
    S.t += dt;
    const W = window.innerWidth, H = window.innerHeight;
    const kv = 1.25;
    let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    if (kx || ky) { S.usePtr = false; S.rx = clamp(S.rx + kx * kv * dt, -0.96, 0.96); S.ry = clamp(S.ry + ky * kv * dt, -0.92, 0.92); }
    else if (S.usePtr) { S.rx = damp(S.rx, S.ptrX, 14, dt); S.ry = damp(S.ry, S.ptrY, 14, dt); }
    if (S.phase === 'aim') {
      camera.getWorldDirection(_vDir);
      _vRight.crossVectors(_vDir, camera.up).normalize();
      _vUp.crossVectors(_vRight, _vDir).normalize();
      const aspect = W / H, tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const narrow = aspect < 0.85;
      const nx = (narrow ? 0.20 : 0.40) + Math.sin(S.t * 0.31) * 0.055;
      const ny = (narrow ? 0.46 : 0.40) + Math.sin(S.t * 0.23 + 1.2) * 0.04;
      const jd = clamp(300 * (H / 2) / (tanV * 40), 2200, 7200);
      jupiter.position.copy(camera.position).addScaledVector(_vDir, jd).addScaledVector(_vRight, nx * tanV * aspect * jd).addScaledVector(_vUp, ny * tanV * jd);
      jupiter.rotation.y += dt * 0.02;
      const ndc = jupiter.position.clone().project(camera);
      const tx = (ndc.x * 0.5 + 0.5) * W, ty = (-ndc.y * 0.5 + 0.5) * H;
      const dist = camera.position.distanceTo(jupiter.position);
      const radPx = Math.tan(Math.atan(300 / dist)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (H / 2) * 0.95;
      const R = Math.max(44, Math.min(H * 0.16, radPx));
      S.targetPx = { x: tx, y: ty, r: R };
      const rxPx = (S.rx * 0.5 + 0.5) * W, ryPx = (-S.ry * 0.5 + 0.5) * H;
      ui.reticle.style.left = rxPx + 'px'; ui.reticle.style.top = ryPx + 'px';
      ui.target.style.left = (tx - R) + 'px'; ui.target.style.top = (ty - R) + 'px'; ui.target.style.width = ui.target.style.height = (R * 2) + 'px';
      const d = Math.hypot(rxPx - tx, ryPx - ty);
      const onTarget = d < R * 0.95;
      const holding = keys.lockKey || keys.lockBtn;
      ui.target.classList.toggle('on', onTarget);
      ui.reticle.classList.toggle('on', onTarget && holding);
      if (onTarget && holding) {
        S.lock = Math.min(100, S.lock + (100 / LOCK_TIME) * dt);
        if (Math.floor(S.lock / 12) !== Math.floor((S.lock - (100 / LOCK_TIME) * dt) / 12)) sound.blip(660 + S.lock * 5, 0.06, 'sine', 0.07);
      } else S.lock = Math.max(0, S.lock - 30 * dt);
      ui.lockTxt.textContent = S.lock >= 99 ? '锁定完成' : onTarget ? (holding ? `锁定中 ${Math.round(S.lock)}%` : '准星已就位 · 按住「锁定」') : '将准星移到木星上';
      S.timeLeft -= dt;
      if (S.timeLeft <= 0) { S.timeLeft = 0; fail('空间站已脱离轨道，错过了点火窗口。'); return; }
      if (S.lock >= 100) { beginIgnite(); return; }
    } else if (S.phase === 'ignite') {
      S.ignT += dt;
      const k = clamp(S.ignT / 4.2, 0, 1);
      flames.forEach((f, i) => { const fl = 0.85 + 0.15 * Math.sin(S.ignT * 26 + i * 2); f.material.opacity = clamp(k * 2, 0, 1) * 0.95; f.scale.set(34 + k * 30, (180 + k * 520) * fl, 1); f.position.y = -180 - (k * 260); });
      const dir = jupiter.position.clone().sub(station.position).normalize();
      const sp = k * k * 1500 + k * 250;
      station.position.addScaledVector(dir, sp * dt);
      station.lookAt(jupiter.position);
      station.rotateZ(Math.sin(S.ignT * 2.2) * 0.08);
      jupiter.scale.setScalar(300 + k * 60);
      ui.flash.style.opacity = clamp((S.ignT - 3.1) / 0.9, 0, 1).toFixed(3);
      if (S.ignT > 4.4) { S.phase = 'done'; ui.root.classList.add('hidden'); sound.silence(); onComplete({ time: S.t }); return; }
    }
    updateCamera(dt);
  }

  /* ============================ 第一人称阶段逐帧 ============================ */
  function isTouch() { return document.body.classList.contains('touch-device'); }
  // 手持酒瓶：固定在镜头右下方（按朝向取偏移后写世界坐标）
  function attachBottle() {
    heldBottle.visible = P.held;
    if (!P.held) return;
    const right = fp.right(_vRight), fwd = fp.lookDir(_vDir);
    heldBottle.position.set(
      camera.position.x + right.x * 0.44 + fwd.x * 0.75,
      camera.position.y - 0.31 + fwd.y * 0.5,
      camera.position.z + right.z * 0.44 + fwd.z * 0.75,
    );
    heldBottle.scale.setScalar(0.72);
    heldBottle.rotation.set(0.25, fp.S.yaw + 0.4, -0.18);
  }
  function angDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function dampAngle(a, b, l, dt) { return a + angDiff(a, b) * (1 - Math.exp(-l * dt)); }
  const _qBone = new THREE.Quaternion(), _qBoneDelta = new THREE.Quaternion(), _axBone = new THREE.Vector3(1, 0, 0);
  /** 以“绕骨骼本地 X 轴摆动 ang 弧度”的增量旋转叠加到静止姿态上（负值 = 肢体向前摆） */
  function setBoneX(b, ang) { if (!b) return; b.userData.ang = ang; _qBoneDelta.setFromAxisAngle(_axBone, ang); b.quaternion.copy(b.userData.restQ).multiply(_qBoneDelta); }
  function dampBoneX(b, target, l, dt) { if (!b) return; setBoneX(b, damp(b.userData.ang || 0, target, l, dt)); }
  function resetTeammatePose() {
    if (tmBones) for (const k in tmBones) setBoneX(tmBones[k], 0);
    if (tmModel) { tmModel.rotation.set(0, 0, 0); tmModel.position.y = 0; }
    if (tmArmL) tmArmL.rotation.x = 0; if (tmArmR) tmArmR.rotation.x = 0;
  }
  /** 队友姿态：行走 = 摆腿 + 反向摆臂 + 身体起伏；操作配电箱 = 双臂抬起并小幅摆动；等待 = 自然站立（蒙皮骨骼见 tools/rig_z2_skin.py） */
  function animTeammate(dt, moving, working, gesturing) {
    const B = tmBones;
    if (tmModel) {
      tmModel.rotation.x = damp(tmModel.rotation.x, moving ? 0.07 : working ? 0.15 : 0, 6, dt);
      tmModel.position.y = damp(tmModel.position.y, moving ? Math.abs(Math.sin(tmWalk)) * 0.028 : 0, 10, dt);
    }
    if (moving) {
      tmWalk += dt * 6.4;
      const s = Math.sin(tmWalk);
      if (B) {
        dampBoneX(B.legL, -0.5 * s, 22, dt); dampBoneX(B.legR, 0.5 * s, 22, dt);
        dampBoneX(B.armL, 0.28 * s, 22, dt); dampBoneX(B.armR, -0.28 * s, 22, dt);
      } else { if (tmArmL) tmArmL.rotation.x = 0.4 * s; if (tmArmR) tmArmR.rotation.x = -0.4 * s; }
    } else {
      tmWalk = 0;
      if (B) {
        const tgtL = working ? -0.95 + Math.sin(S.t * 8.4) * 0.22 : gesturing ? -0.2 + Math.sin(S.t * 2.6) * 0.06 : 0;
        const tgtR = working ? -0.8 + Math.sin(S.t * 8.4 + 1.5) * 0.26 : gesturing ? -0.62 + Math.sin(S.t * 3.1) * 0.1 : 0;
        dampBoneX(B.armL, tgtL, 7, dt); dampBoneX(B.armR, tgtR, 7, dt);
        dampBoneX(B.legL, 0, 8, dt); dampBoneX(B.legR, 0, 8, dt);
      } else {
        if (tmArmL) tmArmL.rotation.x = damp(tmArmL.rotation.x, working ? -1.0 + Math.sin(S.t * 8) * 0.3 : 0, 7, dt);
        if (tmArmR) tmArmR.rotation.x = damp(tmArmR.rotation.x, working ? -1.0 + Math.sin(S.t * 8 + 1) * 0.3 : 0, 7, dt);
      }
    }
  }
  function fpTick(dt) {
    const p = S.phase;
    if (p === 'corridor') {
      fp.update(dt);
      attachBottle();
      if (P.stage === 'toEVA') {
        const nearHall = !P.held && nearBottleHall() && fp.facing(2.5, 1.8, 28, 3.2, 0.25);
        if (nearHall) setAct('拿起酒瓶');
        else if (nearHatch()) setAct('出舱');
        else setAct(null);
        return;
      }
      // —— 出舱归来：A 区走廊 → 远端闸门 → B 区连接通道 → 主控站后门 → 主控站（全程第一人称自己走，无瞬移） ——
      setAct(null);
      if (P.stage === 'return') {
        if (P.retStep < 1 && fp.S.z > 24 && fp.S.z < 27) { P.retStep = 1; toast('走廊里的白色 MOSS 550W 红灯闪了一下……', 2.6); }
        if (fp.S.z > 43.1) {
          P.stage = 'passage'; P.retStep = 2;
          showObj('领航员空间站 · B 区连接通道', '沿通道一直向前，尽头左转进入主控站');
          toast('进入 B 区连接通道 · 沿地面指示灯前进', 2.6);
        }
        return;
      }
      if (P.stage === 'passage') {
        if (fp.S.z < -2.15 && Math.abs(fp.S.x) < 4.6) {
          P.stage = 'approach';
          showObj('主控站', '走到 MOSS 面前');
          toast('主控站 · MOSS 的红色摄像头正对着你', 2.8);
          sound.blip(300, 0.2, 'sine', 0.08);
        }
        return;
      }
      if (P.stage === 'approach') { if (fp.S.z < -5.3) beginTalk(); return; }
      return;
    }
    if (p === 'eva') {
      // 队友自动步骤（队友步行到配电箱约需 6 秒）
      const st = EVA_STEPS[P.evaStep];
      if (st && st.auto) { P.autoT -= dt; if (P.autoT <= 0) evaAdvance(); }
      // —— 队友张鹏（NASA Z2 蒙皮）：目标点 / 步行 / 操作 / 站立朝向 ——
      let tx = 196.5, tz = 1.5, working = false;
      const nSteps = EVA_STEPS.length;
      if (P.evaStep === 0) { tx = 196.5; tz = 1.5; }
      else if (P.evaStep === 1 || P.evaStep === 2) { tx = 188.95; tz = -8.0; working = true; }
      else if (P.evaStep === 3) { tx = 190.7; tz = -6.8; }
      else { tx = 191.4; tz = -5.6; }
      const dx = tx - teammate.position.x, dz = tz - teammate.position.z, d = Math.hypot(dx, dz);
      let moving = 0;
      if (d > 0.08) {
        const stepM = Math.min(d, 2.05 * dt);              // 正常步行速度 ≈ 2 m/s（脚步频率与位移匹配，不再滑步）
        teammate.position.x += dx / d * stepM; teammate.position.z += dz / d * stepM;
        teammate.rotation.y = dampAngle(teammate.rotation.y, Math.atan2(dx, dz), 6, dt);   // 模型正面为 +Z → yaw = atan2(dx, dz)
        moving = d > 0.22 ? 1 : 0;
      } else {
        let fy = null;
        if (P.evaStep === 0) fy = Math.atan2(fp.S.x - teammate.position.x, fp.S.z - teammate.position.z);        // 看着玩家
        else if (P.evaStep <= 2) fy = Math.atan2(187.55 - teammate.position.x, -8 - teammate.position.z);        // 面向配电箱
        else if (P.evaStep === 3) fy = Math.atan2(fp.S.x - teammate.position.x, fp.S.z - teammate.position.z);  // 看着玩家
        else fy = Math.atan2(EX - teammate.position.x, 13.4 - teammate.position.z);                               // 望向气闸舱门
        if (fy !== null && Number.isFinite(fy)) teammate.rotation.y = dampAngle(teammate.rotation.y, fy, 4, dt);
      }
      animTeammate(dt, moving, working && P.evaStep <= 2, P.evaStep === 3);
      fp.update(dt);
      if (P.evaStep >= nSteps) { setAct(nearExitHatch() ? '返回空间站' : null); return; }
      const st2 = EVA_STEPS[P.evaStep];
      if (st2 && !st2.auto) { const near = st2.panel === 'A' ? nearPanelA() : nearPanelB(); setAct(near ? (st2.panel === 'A' ? '扳动操纵杆' : '确认读数') : null); } else setAct(null);
      return;
    }
    if (p === 'control') {
      fp.update(dt);
      if (!P.held) setAct(nearBottleRoom() ? '拿起酒瓶' : null);
      else { setAct(fp.facing(MOSS_EYE_W.x, MOSS_EYE_W.y, MOSS_EYE_W.z, 40, 0.9) ? '砸向 MOSS' : null); }
      attachBottle();
      // MOSS 红眼呼吸
      if (!P.mossDead) { const b = 0.85 + 0.15 * Math.sin(S.t * 3.1); mossEye.material.emissiveIntensity = 2.8 * b; mossLight.intensity = 6.2 * b; mossEye.scale.set(1 + 0.05 * Math.sin(S.t * 3.1), 1 + 0.05 * Math.sin(S.t * 3.1), 0.55); if (mossEyeGlow) { mossEyeGlow.material.opacity = 0.6 + 0.3 * b; mossEyeGlow.scale.setScalar(1.05 + 0.12 * b); } }
      else tickMossFire(S.t);
      return;
    }
    if (p === 'smash') {
      P.smashT += dt;
      const k = clamp(P.smashT / 0.42, 0, 1);
      const from = _v.set(P.smashFrom.x, P.smashFrom.y, P.smashFrom.z), to = _v2.set(MOSS_EYE_W.x, MOSS_EYE_W.y, MOSS_EYE_W.z);
      throwBottle.visible = !P.smashHit;
      throwBottle.position.lerpVectors(from, to, k); throwBottle.position.y += Math.sin(k * Math.PI) * 0.7;
      throwBottle.rotation.x += dt * 14; throwBottle.rotation.z += dt * 6;
      if (!P.smashHit && k >= 1) {
        P.smashHit = true; mossDie(); sound.thud(); sound.blip(160, 0.5, 'square', 0.2); sound.blip(90, 0.7, 'sawtooth', 0.14);
        ui.flash.style.opacity = 0.75;
        toast('MOSS：检测到高浓度乙醇……消防系统已离线……', 1.9);
      }
      if (P.smashHit) { tickMossFire(S.t); if (!P.saidLine && P.smashT > 1.25) { P.saidLine = true; toast('MOSS：让人类永远保持理智，确实是一种奢求。', 2.4); } }
      if (P.smashHit) ui.flash.style.opacity = clamp(1 - (P.smashT - 0.42) / 0.6, 0, 0.75).toFixed(3);
      if (P.smashT > 2.0) { P.dim = 1; startLaunch(); }
      return;
    }
    if (p === 'talk') {
      // 对话中：保持第一人称自由转头，但把脚步锁在触发位置（不切换固定机位、不瞬移）
      fp.S.x = P.talkX; fp.S.z = P.talkZ; fp.S.vx = 0; fp.S.vz = 0;
      fp.S.keys.f = fp.S.keys.b = fp.S.keys.l = fp.S.keys.r = false; fp.S.joy.x = 0; fp.S.joy.y = 0;
      fp.update(dt);
      return;
    }
  }

  /* ============================ 主更新 ============================ */
  function update(dt) {
    if (!active || S.phase === 'idle') return;
    S.t += dt;
    if (P.dim > 0) { P.dim = Math.max(0, P.dim - dt * 2.4); ui.black.style.opacity = P.dim.toFixed(3); }
    if (P.toastT > 0) { P.toastT -= dt; if (P.toastT <= 0) ui.toast.classList.remove('show'); }
    // EVA 完成后，A 区走廊远端的闸门滑开（指示灯由红变琥珀）
    if (P.gateOpen && P.gateAnim < 1 && gateFar) {
      P.gateAnim = Math.min(1, P.gateAnim + dt * 0.75);
      gateFar.position.x = -2.36 * easeInOut(P.gateAnim);
      if (gateLamp) { gateLamp.material = M.amber; }
      if (P.gateAnim >= 1) gateFar.visible = false;
    }
    const p = S.phase;
    if (p === 'aim' || p === 'ignite' || p === 'failed') {
      if (p === 'failed') { updateCamera(dt); } else aimStep(dt);
      stars.position.copy(camera.position);
      if (p === 'aim') updateHUD();
    } else {
      fpTick(dt);
      stars.position.copy(camera.position);
      sunSprite.position.set(camera.position.x + 15000, 8200, camera.position.z + 11000);
    }
    renderer.render(scene, camera);
  }

  function enter() {
    build(); active = true; sound.init(); sound.resume();
    ui.root.classList.remove('hidden'); ui.toast.classList.remove('show'); ui.black.style.opacity = 0;
    api.hideModal?.();
    P.held = false; P.mossDead = 0; P.dim = 0; P.saidLine = false;
    mossReset();
    consoleMats.forEach((m, i) => { if (i % 3 === 0) m.emissive.setHex(0xffb040); });
    ui.item.classList.add('hidden');
    goCorridor(true);
    toast('登上领航员空间站 · 主控站已被 MOSS 封锁，先沿走廊去气闸舱门出舱', 3);
  }
  function exit() {
    active = false; S.phase = 'idle'; sound.silence(); fp.setEnabled(false);
    ui.root.classList.add('hidden'); ui.toast.classList.remove('show'); ui.flash.style.opacity = 0; ui.dlg.classList.add('hidden');
    for (const k in keys) keys[k] = false;
  }

  /* 输入 */
  const kmap = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'lockKey' };
  const onKeyDown = (e) => { if (kmap[e.code]) { if (active) e.preventDefault(); keys[kmap[e.code]] = true; } };
  const onKeyUp = (e) => { if (kmap[e.code]) keys[kmap[e.code]] = false; };
  const onBlur = () => { for (const k in keys) keys[k] = false; };
  const setPtr = (e) => { const W = window.innerWidth, H = window.innerHeight; S.ptrX = clamp(((e.clientX / W) * 2 - 1), -0.96, 0.96); S.ptrY = clamp(-((e.clientY / H) * 2 - 1), -0.92, 0.92); S.usePtr = true; };
  const onPtrMove = (e) => { if (active && S.phase === 'aim') setPtr(e); };
  const onPtrDown = (e) => { if (active && S.phase === 'aim') setPtr(e); };
  ui.tlock?.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.lockBtn = true; ui.tlock.classList.add('on'); });
  const bOff = () => { keys.lockBtn = false; ui.tlock?.classList.remove('on'); };
  ui.tlock?.addEventListener('pointerup', bOff); ui.tlock?.addEventListener('pointercancel', bOff); ui.tlock?.addEventListener('lostpointercapture', bOff);
  ui.act?.addEventListener('pointerdown', (e) => { e.preventDefault(); onInteract(); });
  ui.dlgNext?.addEventListener('click', () => advanceDialogue());

  function enterWrapped() {
    enter();
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('pointermove', onPtrMove); renderer.domElement.addEventListener('pointerdown', onPtrDown);
    fp.S.onInteract = () => onInteract();
  }
  function exitWrapped() {
    exit();
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    renderer.domElement.removeEventListener('pointermove', onPtrMove); renderer.domElement.removeEventListener('pointerdown', onPtrDown);
    ui.tlock?.classList.remove('on');
  }

  return {
    enter: enterWrapped, exit: exitWrapped, update,
    resize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); },
    _debug: {
      get S() { return S; }, get P() { return P; }, fp, keys, advanceDialogue, onInteract, chooseMode: null, goCorridor, goCorridorReturn, goEVA, goTalk: beginTalk, beginTalk, startLaunch, evaAdvance, pickBottle, startSmash, get gateFar() { return gateFar; }, get tmBones() { return tmBones; }, aimStep: (dt) => aimStep(dt),
      setPointer: (x, y) => { S.ptrX = x; S.ptrY = y; S.usePtr = true; }, get camera() { return camera; }, get scene() { return scene; }, get jupiter() { return jupiter; }, get station() { return station; }, get moss() { return moss; }, get mossEyeWorld() { return MOSS_EYE_W.clone(); }, get mossHall() { return mossHall; }, get teammate() { return teammate; }, get interior() { return interior; }, get evaGrp() { return evaGrp; },
    },
  };
}