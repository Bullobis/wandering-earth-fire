/* =========================================================================
   第三幕 · 太空电梯（复用 SpaceElevator 仓库资产：car.glb 轿厢 SEV-02 / collar.glb 导向环 /
   station.glb 领航员国际空间站 / earth.jpg / clouds.jpg；flight.json 的缆索布局参考）
   剧情：第一人称走进 SEV-02 轿厢 → 找座位坐下 → 选择 自动上升 / 手动(外景) / 手动(第一人称) → 对接领航员空间站
   第一人称控制器见 ./fp.js（Pointer Lock + 触屏虚拟摇杆）
   ========================================================================= */
import * as THREE from 'three';
import { clamp, damp, smoothstep, easeInOut, makeEnvMap, makeStars, glowTexture } from './util.js';
import { createFP } from './fp.js';

const $ = (id) => document.getElementById(id);
const TOP_Y = 23000, STATION_Y = 24650, CLIMB_RATE = 0.032;
const V_MIN = 0, V_GREEN_LO = 0.45, V_GREEN_HI = 0.82, V_MAX = 1.2;
const RINGS = [0.24, 0.50, 0.76];
const TIME_LIMIT = 48, RING_BONUS = 6;
const AUTO_BONUS_TIME = 30;

export function createChapter3(api, assets) {
  const { renderer, sound, onComplete } = api;
  const ui = {
    root: $('hud3'), timer: $('e3timer'), prog: $('e3prog'), progTxt: $('e3progTxt'),
    spd: $('e3spdFill'), spdTxt: $('e3spdTxt'), heat: $('e3heatFill'), heatTxt: $('e3heatTxt'),
    rings: $('e3rings'), hint: $('e3hint'), toast: $('e3toast'), accel: $('t3accel'), warn: $('e3warn'),
    flash: $('e3flash'), top: $('e3top'), progWrap: $('e3progWrap'), gauges: $('e3gauges'),
    obj: $('e3obj'), objTitle: $('e3objTitle'), objSub: $('e3objSub'), cross: $('e3cross'), act: $('e3act'), mode: $('e3mode'),
  };
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120000);
  const fp = createFP({ camera, dom: renderer.domElement, speed: 4.2 });
  let scene, built = false, active = false;
  let car, carFlames = [], cableMat, ringObjs = [], station, earth, skyMat, cloudMeshes = [], stars;
  let cabin, seatMarkers = [], seats = [];
  let S = { phase: 'idle', mode: null, p: 0, v: 0, heat: 0, timeLeft: TIME_LIMIT, ringNext: 0, ringHit: [false, false, false], elapsed: 0, dockT: 0, camA: 0, toastT: 0, throttle: false, shake: 0, cloudFlash: 0, seat: -1, nearSeat: -1 };

  function toast(msg, dur = 2) { ui.toast.textContent = msg; ui.toast.classList.add('show'); S.toastT = dur; }

  /* ======================= 外景（沿用原场景） ======================= */
  function build() {
    if (built) return; built = true;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x02040a);
    scene.environment = makeEnvMap(renderer, { top: '#0a1630', horizon: '#9fc2ea', bottom: '#1b2634', sun: [0.68, 0.40], sunColor: '255,240,215' });
    scene.fog = new THREE.FogExp2(0x9dbde0, 0.000012);

    const hemi = new THREE.HemisphereLight(0xa9c9f2, 0x22344c, 0.9); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.8); sun.position.set(900, 1700, 700); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x6fb0ff, 1.1); rim.position.set(-800, 200, -600); scene.add(rim);

    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSpace: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform float uSpace;
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y * .5 + .5, 0.0, 1.0);
          vec3 horDay = vec3(.62,.76,.90), zenDay = vec3(.10,.26,.52);
          vec3 horSp = vec3(.03,.07,.16), zenSp = vec3(.004,.008,.022);
          vec3 hor = mix(horDay, horSp, uSpace), zen = mix(zenDay, zenSp, uSpace);
          vec3 c = mix(hor, zen, smoothstep(.5,.80,h));
          c += vec3(.30,.16,.06) * smoothstep(.52,.44,abs(h-.5)) * 0.55 * (1.0 - uSpace * 0.9) * (0.75+0.25*sin(d.x*3.0+1.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(60000, 48, 24), skyMat);
    dome.frustumCulled = false; dome.renderOrder = -5; scene.add(dome);

    stars = makeStars(2200, 50000, 4242); scene.add(stars);

    const R = 52000;
    const earthMat = new THREE.MeshStandardMaterial({ map: assets.earthTex, roughness: 0.86, metalness: 0.0, emissive: 0x16324e, emissiveIntensity: 0.22, emissiveMap: assets.earthTex });
    earth = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), earthMat);
    earth.position.set(0, -R, 0); earth.rotation.y = 2.1; scene.add(earth);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.006, 64, 48), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vP; void main(){ float f = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vP))) * 1.0, 0.0, 1.0), 3.2); gl_FragColor = vec4(vec3(.28,.55,1.0) * f * 1.25, f * .9); }`,
    }));
    atmo.position.copy(earth.position); scene.add(atmo);

    const mkClouds = (y, op, tint, rep) => {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(70000, 70000), new THREE.MeshBasicMaterial({ map: assets.cloudTex, transparent: true, opacity: op, depthWrite: false, color: tint, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.x = -Math.PI / 2; m.rotation.z = k * 1.5; m.position.set(0, y + k * 520, 0); m.renderOrder = 1;
        m.material.map && (m.material.map.repeat.set(rep, rep));
        scene.add(m); cloudMeshes.push({ mesh: m, baseY: y + k * 520, op });
      }
    };
    if (assets.cloudTex) { mkClouds(1100, 0.85, 0xfff1e2, 3); mkClouds(2100, 0.7, 0xffffff, 3); }

    cableMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ee, metalness: 0.92, roughness: 0.22, emissive: 0x2b3d55, emissiveIntensity: 0.9 });
    const cableGeo = new THREE.CylinderGeometry(0.42, 0.42, STATION_Y + 2500, 6, 1, true);
    const cablePos = [[-15.2, -13.4], [15.2, -13.4], [-15.2, 13.4], [15.2, 13.4], [-21, 0], [21, 0], [0, -17], [0, 17]];
    for (const [x, z] of cablePos) { const c = new THREE.Mesh(cableGeo, cableMat); c.position.set(x, (STATION_Y + 2500) / 2, z); scene.add(c); }

    const ringMat = new THREE.MeshStandardMaterial({ color: 0xbfd2e6, metalness: 0.8, roughness: 0.3, emissive: 0x1c6fa8, emissiveIntensity: 0.8 });
    RINGS.forEach((frac, i) => {
      const grp = new THREE.Group(); grp.position.y = frac * TOP_Y;
      if (assets.collar) { grp.add(assets.collar); }
      else { const m = new THREE.Mesh(new THREE.TorusGeometry(84, 6, 12, 48), ringMat); m.rotation.x = Math.PI / 2; grp.add(m); }
      const glowSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(120,220,255,.7)', 'rgba(40,140,255,0)'), color: 0x7fdcff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      glowSp.scale.set(260, 150, 1); grp.add(glowSp);
      const light = new THREE.PointLight(0x7fd4ff, 30000, 700, 1.6); light.position.y = 12; grp.add(light);
      scene.add(grp);
      ringObjs.push({ grp, mat: ringMat, glowSp, light, frac, passed: false });
    });

    station = new THREE.Group(); station.position.y = STATION_Y;
    if (assets.station) { station.add(assets.station); }
    const stGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,226,180,.65)', 'rgba(255,180,90,0)'), color: 0xffe0b0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    stGlow.scale.set(1900, 1100, 1); station.add(stGlow);
    scene.add(station);

    car = new THREE.Group();
    if (assets.car) { car.add(assets.car); }
    else { const m = new THREE.Mesh(new THREE.BoxGeometry(40, 16, 34), new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.5, roughness: 0.4 })); car.add(m); }
    const flameMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,205,120,.85)', 'rgba(255,110,30,0)'), color: 0xffb466, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (const [x, z] of [[-18, -14], [18, -14], [-18, 14], [18, 14]]) {
      const sp = new THREE.Sprite(flameMat.clone()); sp.position.set(x, -10, z); sp.scale.set(13, 4, 1); sp.material.opacity = 0; sp.renderOrder = 5; car.add(sp); carFlames.push(sp);
      const l = new THREE.PointLight(0xffa040, 0, 500, 1.6); l.position.set(x * 0.6, -22, z * 0.6); car.add(l); carFlames.push(l);
    }
    scene.add(car);
    buildCabin();
  }

  /* ======================= 轿厢内景（第一人称） ======================= */
  const CAB_W = 13, CAB_D = 15, CAB_H = 9; // 内景半宽 x、半深 z、高
  function buildCabin() {
    cabin = new THREE.Group(); cabin.visible = false; scene.add(cabin);
    const M = {
      hull: new THREE.MeshStandardMaterial({ color: 0xaeb9c6, roughness: 0.46, metalness: 0.55 }),
      panel: new THREE.MeshStandardMaterial({ color: 0x55616f, roughness: 0.5, metalness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x222a35, roughness: 0.55, metalness: 0.55 }),
      floor: new THREE.MeshStandardMaterial({ color: 0x2c3644, roughness: 0.42, metalness: 0.5 }),
      fabric: new THREE.MeshStandardMaterial({ color: 0x2a3d55, roughness: 0.86, metalness: 0.05 }),
      fabric2: new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.82, metalness: 0.05 }),
      strip: new THREE.MeshStandardMaterial({ color: 0xdff3ff, emissive: 0xbfe6ff, emissiveIntensity: 1.5, roughness: 0.4 }),
      amber: new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff9c2a, emissiveIntensity: 1.2, roughness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
    };
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); cabin.add(m); return m; };
    const W = CAB_W, D = CAB_D, H = CAB_H;
    add(new THREE.BoxGeometry(W * 2, 0.2, D * 2), M.floor, 0, -0.1, 0);
    add(new THREE.BoxGeometry(W * 2, 0.2, D * 2), M.panel, 0, H + 0.1, 0);
    // 地板中央导向灯带
    add(new THREE.BoxGeometry(0.5, 0.03, D * 2 - 2), M.strip, 0, 0.02, 0);
    add(new THREE.BoxGeometry(0.16, 0.03, D * 2 - 2), M.amber, 0.7, 0.02, 0);
    add(new THREE.BoxGeometry(0.16, 0.03, D * 2 - 2), M.amber, -0.7, 0.02, 0);
    // 顶灯带 + 顶肋
    for (const x of [-7.5, -3, 3, 7.5]) add(new THREE.BoxGeometry(0.3, 0.06, D * 2 - 2), M.strip, x, H - 0.04, 0);
    for (let z = -12.5; z <= 12.5; z += 5) add(new THREE.BoxGeometry(W * 2, 0.32, 0.42), M.dark, 0, H - 0.18, z);
    // 侧壁：下墙 0~2.6，上墙 5.6~9，中间是连续舷窗；每 5m 一根立柱
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.25, 2.6, D * 2), M.hull, sx * (W + 0.125), 1.3, 0);
      add(new THREE.BoxGeometry(0.25, H - 5.6, D * 2), M.hull, sx * (W + 0.125), (H + 5.6) / 2, 0);
      add(new THREE.BoxGeometry(0.06, 3.0, D * 2), M.glass, sx * (W + 0.02), 4.1, 0);
      add(new THREE.BoxGeometry(0.3, 0.22, D * 2), M.dark, sx * (W - 0.05), 2.62, 0);
      add(new THREE.BoxGeometry(0.3, 0.22, D * 2), M.dark, sx * (W - 0.05), 5.58, 0);
      for (let z = -12.5; z <= 12.5; z += 5) { add(new THREE.BoxGeometry(0.42, 3.1, 0.36), M.panel, sx * (W - 0.08), 4.1, z); add(new THREE.BoxGeometry(0.06, 2.2, 0.1), M.strip, sx * (W - 0.3), 4.1, z); }
    }
    // 前壁（-z）：观景大窗
    add(new THREE.BoxGeometry(W * 2, 1.0, 0.3), M.hull, 0, 0.5, -D - 0.1);
    add(new THREE.BoxGeometry(W * 2, 1.6, 0.3), M.hull, 0, H - 0.8, -D - 0.1);
    for (const x of [-W, -4.2, 0, 4.2, W]) add(new THREE.BoxGeometry(x === 0 ? 0.34 : 1.6, H - 2.6, 0.3), M.hull, x === 0 ? 0 : x + Math.sign(x) * 0.8, 4.3, -D - 0.1);
    add(new THREE.BoxGeometry(W * 2, H - 2.6, 0.06), M.glass, 0, 4.3, -D - 0.02);
    add(new THREE.BoxGeometry(W * 2, 0.24, 0.42), M.dark, 0, 1.05, -D + 0.1); add(new THREE.BoxGeometry(W * 2, 0.24, 0.42), M.dark, 0, 7.55, -D + 0.1);
    // 后壁（+z）：舱门
    add(new THREE.BoxGeometry(W * 2, H, 0.3), M.hull, 0, H / 2, D + 0.15);
    add(new THREE.BoxGeometry(3.4, 3.6, 0.24), M.dark, 0, 1.8, D - 0.02);
    add(new THREE.BoxGeometry(3.0, 3.3, 0.1), M.panel, 0, 1.75, D - 0.16);
    add(new THREE.BoxGeometry(0.12, 3.2, 0.08), M.amber, 0.16, 1.8, D - 0.24); add(new THREE.BoxGeometry(0.12, 3.2, 0.08), M.amber, -0.16, 1.8, D - 0.24);
    add(new THREE.BoxGeometry(3.8, 0.14, 0.3), M.strip, 0, 3.7, D - 0.1);
    // 座椅
    const mkSeat = (x, z, yaw, tone = 0) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw;
      const mat = tone ? M.fabric2 : M.fabric;
      const gm = (geo, mm, px, py, pz) => { const m = new THREE.Mesh(geo, mm); m.position.set(px, py, pz); g.add(m); return m; };
      gm(new THREE.BoxGeometry(1.05, 0.5, 1.0), M.dark, 0, 0.25, 0);
      gm(new THREE.BoxGeometry(1.0, 0.18, 0.96), mat, 0, 0.6, 0.02);
      gm(new THREE.BoxGeometry(1.0, 1.25, 0.2), mat, 0, 1.28, -0.46);
      gm(new THREE.BoxGeometry(0.66, 0.34, 0.16), mat, 0, 2.02, -0.46);
      for (const ax of [-0.54, 0.54]) { gm(new THREE.BoxGeometry(0.14, 0.52, 0.9), M.dark, ax, 0.82, -0.02); gm(new THREE.BoxGeometry(0.05, 0.06, 0.7), M.amber, ax, 0.62, 0.04); }
      gm(new THREE.BoxGeometry(0.8, 0.05, 0.05), M.strip, 0, 1.86, 0.42); // 头部提示灯
      cabin.add(g);
      const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,214,140,.75)', 'rgba(255,170,60,0)'), color: 0xffc46b, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      marker.position.set(x, 3.2, z); marker.scale.set(1.9, 1.9, 1); cabin.add(marker);
      // 座位朝向（坐着的人看的方向）
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const eye = new THREE.Vector3(x, 0, z).addScaledVector(dir, 0.02); eye.y = 1.24;
      // 该座位的碰撞盒
      const hx = Math.abs(Math.sin(yaw)) > 0.5 ? 0.62 : 0.62, hz = 0.62;
      return { g, marker, eye, dir, yaw: Math.atan2(-dir.x, -dir.z), box: { x1: x - hx, x2: x + hx, z1: z - hz, z2: z + hz } };
    };
    seats = [
      mkSeat(-11.2, 6.0, Math.PI / 2, 0), mkSeat(-11.2, 1.2, Math.PI / 2, 1), mkSeat(-11.2, -3.6, Math.PI / 2, 0),
      mkSeat(11.2, 6.0, -Math.PI / 2, 0), mkSeat(11.2, 1.2, -Math.PI / 2, 1), mkSeat(11.2, -3.6, -Math.PI / 2, 0),
      mkSeat(0, -12.2, Math.PI, 1), // 前方指挥座，面朝观景大窗
    ];
    seatMarkers = seats.map((s) => s.marker);
    // 轿厢内点光
    const l1 = new THREE.PointLight(0xcfe8ff, 60, 30, 1.6); l1.position.set(0, 7.6, 3); cabin.add(l1);
    const l2 = new THREE.PointLight(0xffd9a0, 26, 22, 1.6); l2.position.set(0, 4.2, -10); cabin.add(l2);
    fp.setEye(1.68);
    fp.S.onInteract = () => trySit();
  }

  const CAB_BOUNDS = { minX: -CAB_W + 0.7, maxX: CAB_W - 0.7, minZ: -CAB_D + 0.9, maxZ: CAB_D - 0.8 };
  function cabinBlockers() { return seats.map((s) => s.box); }

  /* ======================= 流程 ======================= */
  function reset() {
    S = { phase: 'board', mode: null, p: 0, v: 0, heat: 0, timeLeft: TIME_LIMIT, ringNext: 0, ringHit: [false, false, false], elapsed: 0, dockT: 0, camA: 0.55, toastT: 0, throttle: false, shake: 0, cloudFlash: 0, seat: -1, nearSeat: -1 };
    ringObjs.forEach((r) => { r.passed = false; r.mat.emissive.setHex(0x1c6fa8); r.mat.emissiveIntensity = 0.8; r.glowSp.material.color.setHex(0x7fdcff); r.light.color.setHex(0x7fd4ff); });
    car.position.set(0, 0, 0); car.rotation.set(0, 0, 0); cabin.position.set(0, 0, 0); cabin.rotation.set(0, 0, 0);
    ui.flash.style.opacity = 0; ui.mode.classList.add('hidden'); ui.act.classList.add('hidden'); ui.warn.classList.add('hidden');
    enterFirstPerson();
    refreshUI(true);
  }
  function enterFirstPerson() {
    cabin.visible = true; car.visible = false;
    seatMarkers.forEach((m) => { m.visible = true; });
    fp.setEye(1.68);
    fp.setEnabled(false);
    fp.setWorld(CAB_BOUNDS, cabinBlockers());
    fp.setPose(0, 12.6, 0, 0);
    fp.setEnabled(true);
    camera.fov = 68; camera.updateProjectionMatrix();
  }
  function pointerNearSeat() {
    if (S.phase !== 'board') return -1;
    let best = -1, bd = 2.5;
    for (let i = 0; i < seats.length; i++) { const d = Math.hypot(fp.S.x - seats[i].eye.x, fp.S.z - seats[i].eye.z); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function trySit() {
    if (S.phase !== 'board') return false;
    const i = pointerNearSeat(); if (i < 0) return false;
    sitAt(i); return true;
  }
  function sitAt(i) {
    S.seat = i; S.phase = 'choose';
    fp.setEnabled(false);
    seatMarkers.forEach((m) => { m.visible = false; });
    sound.blip(660, 0.1, 'sine', 0.1);
    applySeatCamera();
    ui.mode.classList.remove('hidden');
    refreshUI();
  }
  function applySeatCamera() {
    const st = seats[Math.max(0, S.seat)];
    camera.position.copy(st.eye);
    camera.rotation.set(0, st.yaw, 0, 'YXZ');
    camera.fov = 68; camera.updateProjectionMatrix();
  }
  function chooseMode(mode) {
    if (S.phase !== 'choose') return;
    S.mode = mode; S.phase = 'climb'; S.timeLeft = mode === 'auto' ? TIME_LIMIT + AUTO_BONUS_TIME : TIME_LIMIT;
    ui.mode.classList.add('hidden');
    ui.toast.classList.remove('show');
    if (mode === 'fp') {
      // 就座后第一人称：只能转头看，不能离座（活动范围锁在座位旁）
      const st = seats[S.seat];
      fp.setEye(1.24);
      fp.setWorld({ minX: st.eye.x - 0.15, maxX: st.eye.x + 0.15, minZ: st.eye.z - 0.15, maxZ: st.eye.z + 0.15 }, []);
      fp.setPose(st.eye.x, st.eye.z, st.yaw, 0);
      fp.setEnabled(true);
      cabin.visible = true; car.visible = false;
      toast('第一人称手动：按住「加力」让轿厢上升，松开减速', 3);
    } else {
      fp.setEnabled(false);
      cabin.visible = false; car.visible = true;
      updateCamera(0, true);
      toast(mode === 'auto' ? '自动上升启动 · 轿厢将自行校准导向环' : '手动模式：按住「加力」让轿厢上升，松开则减速', 3);
    }
    sound.blip(880, 0.12, 'sine', 0.12);
    refreshUI();
  }

  function refreshUI(force = false) {
    const p = S.phase;
    const inClimb = p === 'climb' || p === 'failed' || p === 'dock';
    ui.top.classList.toggle('hidden', p !== 'climb' && p !== 'failed');
    ui.progWrap.classList.toggle('hidden', p !== 'climb' && p !== 'failed');
    ui.gauges.classList.toggle('hidden', p !== 'climb' && p !== 'failed');
    ui.accel.classList.toggle('hidden', !(p === 'climb' && (S.mode === 'ext' || S.mode === 'fp')));
    ui.hint.classList.toggle('hidden', !inClimb || p === 'dock');
    ui.cross.classList.toggle('hidden', !(p === 'board' || (p === 'climb' && S.mode === 'fp')));
    // 目标提示
    if (p === 'board') {
      ui.obj.classList.remove('hidden'); ui.objTitle.textContent = 'SEV-02 轿厢 · 找位置坐下'; ui.objSub.textContent = '走进轿厢，靠近任何一张座椅';
      const near = pointerNearSeat(); S.nearSeat = near;
      ui.act.classList.toggle('hidden', near < 0); ui.act.textContent = '坐下';
      ui.hint.textContent = document.body.classList.contains('touch-device') ? '左半屏拖动行走 · 右半屏拖动看四周 · 靠近座位点「坐下」' : 'WASD 行走 · 拖动鼠标看四周（点击画面可锁定鼠标）· 靠近座位按 E 坐下';
    } else if (p === 'choose') {
      ui.obj.classList.add('hidden'); ui.act.classList.add('hidden'); ui.hint.classList.add('hidden');
    } else if (p === 'climb') {
      ui.obj.classList.remove('hidden'); ui.act.classList.add('hidden');
      if (S.mode === 'auto') { ui.objTitle.textContent = '自动上升中'; ui.objSub.textContent = '轿厢会自己稳住速度，穿过三道导向环同步校准'; ui.hint.textContent = '自动上升 · 请就座欣赏'; }
      else if (S.mode === 'fp') { ui.objTitle.textContent = '第一人称手动上升'; ui.objSub.textContent = '按住「加力」上升，让速度保持在绿色区间'; ui.hint.textContent = '按住「加力」/ W / 空格 上升 · 松开减速 · 拖动画面看四周'; }
      else { ui.objTitle.textContent = '手动上升 · 外景'; ui.objSub.textContent = '按住「加力」上升，让速度保持在绿色区间'; ui.hint.textContent = '按住「加力」上升 · 让速度保持在绿色区间，通过导向环即可同步校准'; }
    } else if (p === 'dock') { ui.obj.classList.add('hidden'); ui.act.classList.add('hidden'); ui.hint.classList.add('hidden'); }
    if (force) updateHUD();
  }

  function updateCamera(dt, snap = false) {
    const p = S.phase;
    if (p === 'board') { fp.update(dt); return; }
    if (p === 'choose' || (p === 'failed' && S.mode === 'fp') || (p === 'failed' && !S.mode)) { applySeatCamera(); return; }
    if (p === 'climb' && S.mode === 'fp') {
      fp.update(dt);
      const cy = car.position.y;
      camera.position.y = fp.S.eyeH + fp.S.bob + cy;
      const time = performance.now() * 0.001;
      const thr = clamp(S.v / V_MAX, 0, 1);
      camera.position.x += Math.sin(time * 37) * 0.012 * thr; camera.position.z += Math.sin(time * 29 + 1) * 0.012 * thr;
      camera.rotation.x = fp.S.pitch + Math.sin(time * 23) * 0.004 * thr;
      return;
    }
    if (p === 'failed') return;
    // 外景轨道（ext / auto / dock / done）
    const e = easeInOut(clamp(S.p, 0, 1));
    const dockK = S.phase === 'dock' || S.phase === 'done' ? clamp(S.dockT / 2.2, 0, 1) : 0;
    const a = 0.55 + e * 2.2 + (S.phase === 'dock' ? S.dockT * 0.3 : 0);
    const radius = 132 - e * 26 - dockK * 10;
    const cy = car.position.y + 6;
    const spaceK = smoothstep(0.20, 0.78, S.p) * (1 - dockK);
    const px = Math.cos(a) * radius, pz = Math.sin(a) * radius, py = cy - 30 + e * 20 + spaceK * 52 - dockK * 50;
    if (snap) camera.position.set(px, py, pz); else { camera.position.x = damp(camera.position.x, px, 3, dt); camera.position.y = damp(camera.position.y, py, 3.2, dt); camera.position.z = damp(camera.position.z, pz, 3, dt); }
    const ty = cy + 10 - e * 6 - spaceK * 44 - spaceK * 19 + dockK * 560;
    camera.up.set(0, 1, 0);
    camera.lookAt(0, ty, 0);
    if (S.shake > 0) camera.position.x += (Math.random() - 0.5) * S.shake * 3;
    if (Math.abs(camera.fov - 55) > 0.01) { camera.fov = 55; camera.updateProjectionMatrix(); }
  }

  function fmtTime(sec) { const s = Math.max(0, Math.ceil(sec)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function updateHUD() {
    ui.timer.textContent = fmtTime(S.timeLeft); ui.timer.classList.toggle('urgent', S.timeLeft <= 10);
    ui.prog.style.width = (S.p * 100).toFixed(1) + '%'; ui.progTxt.textContent = Math.round(S.p * 100) + '%';
    ui.spd.style.height = clamp(S.v / V_MAX, 0, 1) * 100 + '%';
    ui.spd.classList.toggle('hot', S.v > V_GREEN_HI); ui.spd.classList.toggle('slow', S.v < V_GREEN_LO);
    ui.spdTxt.textContent = (S.v * 100).toFixed(0);
    ui.heat.style.width = clamp(S.heat, 0, 100) + '%'; ui.heatTxt.textContent = Math.round(S.heat);
    ui.heat.classList.toggle('danger', S.heat > 65);
    ui.rings.innerHTML = [0, 1, 2].map((i) => `<i class="${S.ringHit[i] ? 'ok' : i === S.ringNext ? 'cur' : ''}">${S.ringHit[i] ? '✓' : i + 1}</i>`).join('');
    ui.warn.classList.toggle('hidden', !(S.phase === 'climb' && (S.heat > 62 || S.timeLeft <= 10)));
    ui.warn.textContent = S.heat > 62 ? '过载警告 · 松开加力让轿厢减速' : '同步窗口即将关闭 · 全速前进';
  }

  function fail(reason) {
    if (S.phase !== 'climb') return;
    S.phase = 'failed'; S.throttle = false; sound.silence(); sound.thud();
    fp.setEnabled(false);
    api.showModal?.('上升中止', reason, '重新上升', () => { reset(); sound.resume(); });
  }

  function step(dt) {
    if (S.phase !== 'climb') return;
    // 油门：自动模式由轿厢自己维持绿色区间速度
    if (S.mode === 'auto') S.throttle = S.v < 0.60 && S.v < V_GREEN_HI;
    if (S.throttle) S.v = Math.min(V_MAX, S.v + 0.52 * dt);
    else S.v = Math.max(0, S.v - 0.42 * dt);
    if (S.v > V_GREEN_HI) S.heat += (S.v - V_GREEN_HI) * 190 * dt;
    else S.heat = Math.max(0, S.heat - 9 * dt);
    if (S.heat >= 100) { S.heat = 100; fail('轿厢结构过载，紧急制动系统已切断牵引。'); return; }
    S.p += S.v * CLIMB_RATE * dt;
    S.elapsed += dt; S.timeLeft -= dt;
    const cy = S.p * TOP_Y;
    for (const c of cloudMeshes) { const d = Math.abs(cy + 4 - c.baseY); if (d < 90) S.cloudFlash = Math.max(S.cloudFlash, (1 - d / 90) * 0.35); }
    while (S.ringNext < RINGS.length && S.p >= RINGS[S.ringNext]) {
      const i = S.ringNext, ring = ringObjs[i]; ring.passed = true;
      if (S.v >= V_GREEN_LO && S.v <= V_GREEN_HI) {
        S.ringHit[i] = true; S.timeLeft += RING_BONUS;
        ring.mat.emissive.setHex(0x1cff9a); ring.mat.emissiveIntensity = 1.6; ring.glowSp.material.color.setHex(0x7dffc0); ring.light.color.setHex(0x7dffc0);
        sound.blip(880, 0.14, 'sine', 0.16); sound.blip(1320, 0.22, 'sine', 0.12);
        toast(`导向环 ${i + 1} / 3 · 同步校准成功 · 时间 +${RING_BONUS}s`, 2.2);
      } else if (S.v > V_GREEN_HI) {
        S.heat = Math.min(100, S.heat + 16);
        ring.mat.emissive.setHex(0xff5a3c); ring.glowSp.material.color.setHex(0xff8a60); ring.light.color.setHex(0xff7a50);
        sound.blip(220, 0.25, 'square', 0.14);
        toast(`导向环 ${i + 1} 超速擦碰 · 过载 +16`, 2.2);
      } else {
        ring.mat.emissive.setHex(0x6a7380); ring.glowSp.material.color.setHex(0x9aa7b5);
        sound.blip(330, 0.2, 'triangle', 0.12);
        toast(`导向环 ${i + 1} · 速度不足，错过同步校准`, 2.2);
      }
      S.ringNext = i + 1;
      if (S.heat >= 100) { fail('轿厢结构过载，紧急制动系统已切断牵引。'); return; }
    }
    if (S.p >= 1) {
      S.p = 1; S.v = 0; S.phase = 'dock'; S.dockT = 0; S.throttle = false;
      fp.setEnabled(false); cabin.visible = false; car.visible = true;
      sound.roar(2.0, 0.25, 160); sound.blip(980, 0.3, 'sine', 0.16);
      toast('对接成功 · 已抵达领航员国际空间站', 2.6);
      refreshUI();
      return;
    }
    if (S.timeLeft <= 0) { S.timeLeft = 0; fail('同步窗口关闭，轿厢未能抵达空间站。'); return; }
  }

  function update(dt) {
    if (!active || S.phase === 'idle') return;
    const time = performance.now() * 0.001;
    if (S.phase === 'climb') step(dt);
    else if (S.phase === 'dock') {
      S.dockT += dt;
      if (S.dockT > 2.4) { S.phase = 'done'; ui.root.classList.add('hidden'); sound.silence(); onComplete({ rings: S.ringHit.filter(Boolean).length, time: S.elapsed, mode: S.mode }); return; }
    } else if (S.phase === 'board') {
      S.nearSeat = pointerNearSeat();
      ui.act.classList.toggle('hidden', S.nearSeat < 0);
      ui.objSub.textContent = S.nearSeat >= 0 ? '已找到座位 · 按 E / 点「坐下」入座' : '走进轿厢，靠近任何一张座椅';
      // 靠近时高亮座位标记
      for (let i = 0; i < seatMarkers.length; i++) seatMarkers[i].material.opacity = i === S.nearSeat ? (0.7 + 0.3 * Math.sin(time * 8)) : 0.85;
    }
    // 视觉
    const carY = S.p * TOP_Y + (S.phase === 'dock' ? Math.min(120, S.dockT * 90) : 0);
    car.position.set(0, carY, 0);
    car.rotation.y = 0.04 * Math.sin(time * 0.6);
    cabin.position.set(0, carY, 0);
    cabin.rotation.z = (S.phase === 'climb' ? 0.006 * Math.sin(time * 21) * clamp(S.v / V_MAX, 0, 1) : 0);
    const thr = clamp(S.v / V_MAX, 0, 1);
    S.shake = Math.max(0, S.shake - dt * 2) + (S.v > V_GREEN_HI ? 0.25 : 0);
    carFlames.forEach((f, i) => {
      if (i % 2 === 0) {
        const flick = 0.86 + 0.14 * Math.sin(time * 31 + i * 2.1);
        const len = 12 + thr * 78 * flick + (S.phase === 'dock' ? 40 : 0);
        f.scale.set(11 + thr * 6, len, 1); f.position.y = -10 - len * 0.32; f.material.opacity = 0.15 + thr * 0.8 + (S.phase === 'dock' ? 0.35 : 0);
      } else { f.intensity = 4000 + thr * 26000; }
    });
    const aboveClouds = smoothstep(2500, 3500, car.position.y);
    for (const c of cloudMeshes) { c.mesh.material.opacity = c.op * (1 - aboveClouds); c.mesh.visible = aboveClouds < 0.985 && (S.phase === 'board' || S.phase === 'choose' ? true : true); }
    const space = smoothstep(0.10, 0.62, S.p);
    skyMat.uniforms.uSpace.value = space; skyMat.uniforms.uTime.value = time;
    scene.fog.density = 0.000012 * (1 - space * 0.92);
    scene.fog.color.setHex(space > 0.5 ? 0x0a1424 : 0x9dbde0);
    stars.material.opacity = 0.15 + space * 0.85;
    updateCamera(dt);
    domeFollow();
    if (S.toastT > 0) { S.toastT -= dt; if (S.toastT <= 0) ui.toast.classList.remove('show'); }
    S.cloudFlash = Math.max(0, S.cloudFlash - dt * 0.9);
    ui.flash.style.opacity = S.cloudFlash.toFixed(3);
    sound.updateElevator(thr);
    updateHUD();
    renderer.render(scene, camera);
  }
  let domeRef = null;
  function domeFollow() {
    if (!domeRef) domeRef = scene.children.find((c) => c.material === skyMat);
    if (domeRef) domeRef.position.set(camera.position.x, camera.position.y, camera.position.z);
    stars.position.set(camera.position.x, camera.position.y, camera.position.z);
  }

  function enter() {
    build(); active = true; sound.init(); sound.resume();
    ui.root.classList.remove('hidden'); ui.toast.classList.remove('show');
    api.hideModal?.();
    reset();
    toast('领航员空间站对接窗口已开启 · 先进入轿厢找位置坐下', 3);
  }
  function exit() {
    active = false; S.phase = 'idle'; S.throttle = false; sound.silence();
    fp.setEnabled(false);
    ui.root.classList.add('hidden'); ui.toast.classList.remove('show'); ui.flash.style.opacity = 0;
    keyDown = ptrDown = btnDown = false; ui.accel?.classList.remove('on');
  }

  // 输入：键盘 W/↑/空格 或 屏幕按住
  let keyDown = false, ptrDown = false, btnDown = false;
  const sync = () => { S.throttle = active && S.phase === 'climb' && S.mode !== 'auto' && (keyDown || ptrDown || btnDown); };
  const onKeyDown = (e) => { if (['KeyW', 'ArrowUp', 'Space'].includes(e.code)) { if (active) e.preventDefault(); keyDown = true; sync(); } };
  const onKeyUp = (e) => { if (['KeyW', 'ArrowUp', 'Space'].includes(e.code)) { keyDown = false; sync(); } };
  const onBlur = () => { keyDown = ptrDown = btnDown = false; sync(); };
  const onPtrDown = (e) => { if (active && S.phase === 'climb' && S.mode === 'ext') { ptrDown = true; sync(); } };
  const onPtrUp = () => { ptrDown = false; sync(); };
  ui.accel?.addEventListener('pointerdown', (e) => { e.preventDefault(); btnDown = true; sync(); ui.accel.classList.add('on'); });
  const btnOff = (e) => { btnDown = false; sync(); ui.accel?.classList.remove('on'); };
  ui.accel?.addEventListener('pointerup', btnOff); ui.accel?.addEventListener('pointercancel', btnOff); ui.accel?.addEventListener('lostpointercapture', btnOff);
  ui.act?.addEventListener('pointerdown', (e) => { e.preventDefault(); trySit(); });
  ui.mode?.querySelectorAll('button[data-mode]').forEach((b) => b.addEventListener('click', () => chooseMode(b.dataset.mode)));

  const origEnter = enter, origExit = exit;
  function enterWrapped() {
    origEnter();
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    renderer.domElement.addEventListener('pointerdown', onPtrDown); window.addEventListener('pointerup', onPtrUp);
  }
  function exitWrapped() {
    origExit();
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    renderer.domElement.removeEventListener('pointerdown', onPtrDown); window.removeEventListener('pointerup', onPtrUp);
    ui.accel?.classList.remove('on');
  }

  return {
    enter: enterWrapped, exit: exitWrapped, update,
    resize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); refreshUI(true); },
    _debug: {
      get S() { return S; }, reset, step, chooseMode, trySit, sitAt, seats: () => seats, fp,
      updateCamera: (dt, snap) => updateCamera(dt, snap), setThrottle: (b) => { btnDown = !!b; sync(); },
      get car() { return car; }, get camera() { return camera; }, get scene() { return scene; }, get cabin() { return cabin; },
    },
  };
}