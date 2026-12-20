/* =========================================================================
   第二幕 · 冰原运载（冰原地形 / 公路 / 物理 / HUD 为原创；远景点火长镜头复用 earth-longtake）
   玩家座驾：wandering-earth-3-blender-assets 的 transporter.glb（履带运输车，38,326 三角面）
   ========================================================================= */
import * as THREE from 'three';
import { buildHaulTruck } from './recreation/haul-truck.js';
import { engineStructure, engineScene } from './recreation/engine.js';
import { driftingSnow } from './recreation/mine-weather.js';
import { clamp, damp, smoothstep, fbm, mulberry32, glowTexture, makeJupiterTexture, makeEnvMap } from './util.js';

const $ = (id) => document.getElementById(id);
const TIME_LIMIT = 64, CP_BONUS = 8, VMAX = 82, VMAX_BOOST = 100, ACCEL = 12.5;
const ENGINE_X = 0, ENGINE_Z = -6300;

export function createChapter2(api, transporterGltf, crawlerGltf) {
  const { renderer, sound, onComplete } = api;
  const ui = {
    hud: $('hud2'), pause: $('pause'), cine: $('cine'), fade: $('fade'), timer: $('timer'), cpText: $('cpText'),
    hullFill: $('hullFill'), hullVal: $('hullVal'), boostFill: $('boostFill'), boostVal: $('boostVal'),
    speedVal: $('speedVal'), distVal: $('distVal'), progFill: $('progFill'), progDot: $('progDot'), toast: $('toast'),
    warn: $('warn'), cineText: $('cineText'), pauseBtn: $('pauseBtn'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), camBtn: $('camBtn'),
  };
  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.6, 18000);
  let scene = null, built = false;
  let truckRig, truckWrap, truckTurn = () => {};
  const worldState = { gates: [], rocks: [], pickups: [], gateMats: [], snow: null, sky: null, stars: null, jupiter: null, engine: null, beamMats: [], topY: 1500, finishPos: new THREE.Vector3() };
  const S = {
    mode: 'idle', yaw: Math.PI, v: 0, steer: 0, x: 0, y: 0, z: 0, pitch: 0, roll: 0, travel: 0,
    timeLeft: TIME_LIMIT, hull: 100, boost: 100, cp: 0, elapsed: 0, topSpeed: 0,
    shake: 0, hitCd: 0, offRoute: false, nearD: 9999, toastT: 0, lastTick: 0, boostOn: false, throttle: 0, fov: 58, camMode: 'chase',
  };
  const keys = { up: false, down: false, left: false, right: false, boost: false, brake: false };
  const touch = { up: false, down: false, left: false, right: false, boost: false };
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let routeCurve, ROUTE_LEN, routePts, N_ROUTE, nearestRoute, heightAt;
  let active = false, cinema = null, cineT = 0, cineActive = false;
  let last = 0, snowClock = 0, hudClock = 0, sceneBuilt = false;

  function toast(msg, dur = 1.8) { ui.toast.textContent = msg; ui.toast.classList.add('show'); S.toastT = dur; }

  /* ---------- 路线与地形 ---------- */
  function initRoute() {
    routeCurve = new THREE.CatmullRomCurve3([
      [0, 300], [0, 60], [-150, -250], [-30, -560], [190, -860], [235, -1130],
      [40, -1400], [-205, -1680], [-265, -1960], [-90, -2250], [130, -2500],
      [150, -2720], [10, -2930], [0, -3070],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5);
    ROUTE_LEN = routeCurve.getLength();
    routePts = routeCurve.getSpacedPoints(240);
    N_ROUTE = routePts.length;
    nearestRoute = (x, z) => {
      let best = 1e18, bi = 0;
      for (let i = 0; i < N_ROUTE; i++) { const p = routePts[i]; const dx = x - p.x, dz = z - p.z; const d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
      return { d: Math.sqrt(best), t: bi / (N_ROUTE - 1) };
    };
    const CORRIDOR = 215;
    heightAt = (x, z) => {
      let h = (fbm(x * 0.0021 + 11.3, z * 0.0021 + 4.7, 4) - 0.5) * 17;
      const nr = nearestRoute(x, z);
      const dEng = Math.hypot(x - ENGINE_X, z - ENGINE_Z);
      const nearEngine = smoothstep(2550, 3700, dEng);
      const k = smoothstep(CORRIDOR, CORRIDOR + 760, nr.d) * nearEngine;
      const r = clamp(1 - Math.abs(fbm(x * 0.0015 + 3.1, z * 0.0015 + 8.8, 5) - 0.5) * 2.4, 0, 1);
      h += k * (r * r * 170 + 26);
      const far = smoothstep(1500, 3600, nr.d) * nearEngine;
      h += far * ((fbm(x * 0.0009 + 30, z * 0.0009 + 12, 3) - 0.5) * 300 + 120);
      h += (fbm(x * 0.013 + 5, z * 0.013 + 7, 2) - 0.5) * 1.2;
      return h;
    };
  }

  /* ---------- 天空 ---------- */
  function buildSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y * .5 + .5, 0.0, 1.0);
          vec3 hor = vec3(.54,.66,.79); vec3 mid = vec3(.13,.23,.40); vec3 top = vec3(.012,.028,.075);
          vec3 c = mix(hor, mid, smoothstep(.5,.64,h));
          c = mix(c, top, smoothstep(.60,.94,h));
          c += vec3(.05,.13,.16) * smoothstep(.56,.72,h) * (1.0 - smoothstep(.72,.86,h)) * (0.5 + 0.5 * sin(d.x * 5.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(11000, 40, 24), skyMat);
    dome.renderOrder = -3; dome.frustumCulled = false; scene.add(dome); worldState.sky = dome;

    const rand = mulberry32(20260207), N = 1500, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rand() * Math.PI * 2, el = Math.asin(0.03 + rand() * 0.97), rr = 10000;
      pos[i * 3] = Math.cos(el) * Math.cos(a) * rr; pos[i * 3 + 1] = Math.sin(el) * rr; pos[i * 3 + 2] = Math.cos(el) * Math.sin(a) * rr;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfeeff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    stars.renderOrder = -2; stars.frustumCulled = false; scene.add(stars); worldState.stars = stars;

    const jup = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 36), new THREE.MeshBasicMaterial({ map: makeJupiterTexture(), fog: false, depthWrite: false }));
    const dir = new THREE.Vector3(0.42, 0.30, -0.86).normalize();
    jup.position.copy(dir.multiplyScalar(9200)); jup.scale.setScalar(1150);
    jup.rotation.z = 0.28; jup.renderOrder = -1; jup.frustumCulled = false;
    scene.add(jup); worldState.jupiter = jup;
  }

  function buildTerrain() {
    const SIZE = 11000, SEG = 220, CX = 0, CZ = -2200;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color(0x7b98b8), cMid = new THREE.Color(0xafc5dc), cHigh = new THREE.Color(0xdfe9f5), cRock = new THREE.Color(0x5b7390), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + CX, z = pos.getZ(i) + CZ;
      const h = heightAt(x, z); pos.setX(i, x); pos.setZ(i, z); pos.setY(i, h);
      const t = smoothstep(-8, 95, h);
      tmp.copy(cLow).lerp(cMid, smoothstep(0, 0.55, t)).lerp(cHigh, smoothstep(0.5, 1, t));
      const grain = fbm(x * 0.02 + 9, z * 0.02 + 3, 2);
      tmp.lerp(cRock, smoothstep(120, 200, h) * 0.75); tmp.multiplyScalar(0.86 + grain * 0.28);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 })));
  }

  function buildRoadAndBeacons() {
    const N = 420, roadPts = routeCurve.getSpacedPoints(N);
    const pos = [], uv = [], idx = [], edgeL = [], edgeR = [], w = 9.5;
    for (let i = 0; i <= N; i++) {
      const p = roadPts[i], a = roadPts[Math.max(0, i - 1)], b = roadPts[Math.min(N, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const nx = tz, nz = -tx;
      const lx = p.x + nx * w, lz = p.z + nz * w, rx = p.x - nx * w, rz = p.z - nz * w;
      pos.push(lx, heightAt(lx, lz) + 0.35, lz, rx, heightAt(rx, rz) + 0.35, rz);
      uv.push(0, i / N, 1, i / N);
      edgeL.push(new THREE.Vector3(lx, heightAt(lx, lz) + 0.55, lz)); edgeR.push(new THREE.Vector3(rx, heightAt(rx, rz) + 0.55, rz));
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    rg.setIndex(idx); rg.computeVertexNormals();
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#22344a'; g.fillRect(0, 0, 64, 256);
    g.fillStyle = 'rgba(180,205,225,.28)'; g.fillRect(0, 0, 5, 256); g.fillRect(59, 0, 5, 256);
    g.fillStyle = 'rgba(127,227,255,.85)'; for (let y = 8; y < 256; y += 44) g.fillRect(30, y, 4, 22);
    g.fillStyle = 'rgba(0,0,0,.16)'; for (let k = 0; k < 60; k++) g.fillRect(Math.random() * 64, Math.random() * 256, 1, 12);
    const roadTex = new THREE.CanvasTexture(c); roadTex.colorSpace = THREE.SRGBColorSpace; roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; roadTex.repeat.set(1, 46);
    scene.add(new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.55, metalness: 0.25 })));
    const lineMat = new THREE.LineBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.9 });
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edgeL), lineMat));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edgeR), lineMat));

    const step = 9, poles = [];
    for (let i = 18; i <= N - 8; i += step) {
      const p = roadPts[i], a = roadPts[i - 1], b = roadPts[i + 1];
      let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const side = ((i / step) | 0) % 2 ? 1 : -1;
      const px = p.x + tz * 13.5 * side, pz = p.z - tx * 13.5 * side;
      poles.push([px, heightAt(px, pz), pz]);
    }
    const poleGeo = new THREE.CylinderGeometry(0.22, 0.38, 12, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2e3d4f, roughness: 0.6, metalness: 0.5 });
    const inst = new THREE.InstancedMesh(poleGeo, poleMat, poles.length);
    const m4 = new THREE.Matrix4(), lp = new Float32Array(poles.length * 3);
    poles.forEach(([x, y, z], i) => { m4.makeTranslation(x, y + 6, z); inst.setMatrixAt(i, m4); lp[i * 3] = x; lp[i * 3 + 1] = y + 12.2; lp[i * 3 + 2] = z; });
    inst.instanceMatrix.needsUpdate = true; scene.add(inst);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    const lampMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uMap: { value: glowTexture('rgba(255,255,255,1)', 'rgba(255,205,130,.75)', 'rgba(255,170,80,0)') }, uColor: { value: new THREE.Color(0xffc46b) }, uScale: { value: renderer.domElement.height / 720 } },
      vertexShader: `uniform float uScale; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uScale * 2100.0 / max(1.0, -mv.z), 1.6 * uScale, 13.0 * uScale); }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor * t.rgb * 1.25, t.a); }`,
    });
    const lights = new THREE.Points(lg, lampMat); lights.frustumCulled = false; scene.add(lights);
    worldState.lampMat = lampMat;
  }

  function makeGate(t, finish = false) {
    const p = routeCurve.getPointAt(t), tan = routeCurve.getTangentAt(t);
    const yaw = Math.atan2(tan.x, tan.z);
    const grp = new THREE.Group(); grp.position.set(p.x, heightAt(p.x, p.z), p.z); grp.rotation.y = yaw;
    const mat = new THREE.MeshBasicMaterial({ color: finish ? 0xffc46b : 0x7fe3ff });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d2b3c, roughness: 0.55, metalness: 0.6 });
    const half = 25;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 2.2), dark); post.position.set(s * half, 11, 0); grp.add(post);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 20, 0.5), mat); strip.position.set(s * (half - 1.1), 11, 0); grp.add(strip);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 2.2, 2.2, 2.4), dark); beam.position.set(0, 22, 0); grp.add(beam);
    const beamStrip = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.55, 0.6), mat); beamStrip.position.set(0, 22, 1.2); grp.add(beamStrip);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: finish ? 0xffc46b : 0x7fe3ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.set(0, 25, 0); sprite.scale.set(26, 16, 1); grp.add(sprite);
    scene.add(grp);
    return { group: grp, mat, p: new THREE.Vector3(p.x, 0, p.z), sprite };
  }

  function buildGatesAndPickups() {
    [0.30, 0.56, 0.80].forEach((t) => { const g = makeGate(t, false); worldState.gates.push(g); worldState.gateMats.push(g.mat); });
    worldState.gates.push(makeGate(0.972, true));
    worldState.finishPos = worldState.gates[3].p;
    const spots = [[0.13, 42], [0.34, -46], [0.50, 52], [0.68, -50], [0.87, 38]];
    spots.forEach(([t, off]) => {
      const p = routeCurve.getPointAt(t), tan = routeCurve.getTangentAt(t);
      const nx = tan.z, nz = -tan.x;
      const x = p.x + nx * off, z = p.z + nz * off, y = heightAt(x, z) + 5.2;
      const grp = new THREE.Group(); grp.position.set(x, y, z);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshBasicMaterial({ color: 0x8ff2ff }));
      const cage = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), new THREE.MeshBasicMaterial({ color: 0x2f8fbf, wireframe: true, transparent: true, opacity: 0.8 }));
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(140,230,255,.7)', 'rgba(60,160,255,0)'), color: 0x8fe6ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.set(15, 15, 1); grp.add(core, cage, sp); scene.add(grp);
      worldState.pickups.push({ grp, core, cage, x, z, active: true });
    });
  }

  function buildRocks() {
    const rand = mulberry32(90210);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8fb3d6, roughness: 0.32, metalness: 0.08, flatShading: true });
    const matDark = new THREE.MeshStandardMaterial({ color: 0x5f7fa3, roughness: 0.45, metalness: 0.05, flatShading: true });
    const gateTs = [0.30, 0.56, 0.80, 0.972];
    let tries = 0;
    while (worldState.rocks.length < 34 && tries++ < 400) {
      const t = 0.045 + rand() * 0.90;
      if (gateTs.some((g) => Math.abs(g - t) < 0.028)) continue;
      const off = (rand() > 0.5 ? 1 : -1) * (26 + rand() * 150);
      const p = routeCurve.getPointAt(t), tan = routeCurve.getTangentAt(t);
      const x = p.x + tan.z * off, z = p.z - tan.x * off;
      const r = 3.2 + rand() * 5.2;
      const m = new THREE.Mesh(geo, rand() > 0.5 ? mat : matDark);
      m.position.set(x, heightAt(x, z) + r * 0.45, z); m.scale.set(r, r * (0.6 + rand() * 0.5), r * (0.75 + rand() * 0.4)); m.rotation.set(rand() * 3, rand() * 6, rand() * 3);
      scene.add(m); worldState.rocks.push({ x, z, r, hit: 0 });
    }
  }

  // NASA Crawler（阿波罗/航天飞机履带运输车，146k 三角面）作为冰原上的废弃重型履带平台：给冰原一点工业体量感
  function buildCrawlerProp() {
    if (!crawlerGltf) return;
    try {
      const m = crawlerGltf.clone(true);
      m.updateMatrixWorld(true);
      const b0 = new THREE.Box3().setFromObject(m), s0 = b0.getSize(new THREE.Vector3());
      const sc = 40 / Math.max(s0.x, s0.z);
      m.scale.setScalar(sc); m.updateMatrixWorld(true);
      const b1 = new THREE.Box3().setFromObject(m), c1 = b1.getCenter(new THREE.Vector3());
      const t = 0.415, p = routeCurve.getPointAt(t), tan = routeCurve.getTangentAt(t), off = -58;
      const x = p.x + tan.z * off, z = p.z - tan.x * off;
      m.position.set(-c1.x, -b1.min.y, -c1.z);
      // 原模型是浅灰+金色履带的 Lambert 色块，放在白雪上会发白：压暗成旧工业灰并降低环境反射，让轮廓读得出来
      m.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const mm of ms) if (mm && mm.isMeshStandardMaterial) { mm.color.multiplyScalar(0.40); mm.envMapIntensity = 0.25; mm.roughness = 0.88; mm.metalness = 0.05; mm.needsUpdate = true; } } });
      const g = new THREE.Group(); g.add(m); g.position.set(x, heightAt(x, z) - 0.4, z); g.rotation.y = Math.atan2(tan.x, tan.z) + 0.42;
      scene.add(g);
      worldState.rocks.push({ x, z, r: 21, hit: 0 });
    } catch (e) { console.warn('[crawler] 载入失败', e); }
  }

  function buildEngineAndLights() {
    const hemi = new THREE.HemisphereLight(0xc6d8ee, 0x5a6676, 0.85); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e4, 2.0); sun.position.set(-260, 420, 360); scene.add(sun);
    const S15 = 15, raw = new THREE.Group(); engineStructure(raw);
    const bb = new THREE.Box3().setFromObject(raw);
    const groundY = heightAt(ENGINE_X, ENGINE_Z) - 4;
    raw.position.set(ENGINE_X, groundY - bb.min.y * S15, ENGINE_Z); raw.scale.setScalar(S15); scene.add(raw);
    const topY = groundY + (bb.max.y - bb.min.y) * S15;
    worldState.engine = raw; worldState.topY = topY;
    worldState.engineRadius = Math.max(Math.abs(bb.max.x), Math.abs(bb.min.x), Math.abs(bb.max.z)) * S15;

    const beamGeo = new THREE.CylinderGeometry(70, 130, 5200, 24, 1, true);
    const mk = (color, op, power) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: { value: 0 }, uH: { value: 5200 }, uOp: { value: op }, uColor: { value: new THREE.Color(color) } },
      vertexShader: `uniform float uH; varying float vY; varying vec3 vN; varying vec3 vView;
        void main(){ vY = position.y / uH + 0.5; vec4 mv = modelViewMatrix * vec4(position,1.0); vView = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime,uOp; uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vView;
        void main(){ float facing = pow(abs(dot(normalize(vN), normalize(vView))), 2.2); float fall = pow(clamp(1.0 - vY, 0.0, 1.0), ${power.toFixed(2)});
          float flick = .85 + .15 * sin(uTime * 11.0 + vY * 34.0) * sin(uTime * 3.7 + vY * 9.0);
          float a = facing * fall * flick * uOp; gl_FragColor = vec4(uColor * (1.4 + 1.6 * fall), a); }`,
    });
    const beamOuter = new THREE.Mesh(beamGeo, mk(0x5fa8ff, 0.55, 0.8));
    const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(26, 48, 5200, 16, 1, true), mk(0xd8f2ff, 0.95, 0.55));
    beamOuter.position.set(ENGINE_X, topY + 2500, ENGINE_Z); beamCore.position.copy(beamOuter.position);
    beamOuter.frustumCulled = false; beamCore.frustumCulled = false; scene.add(beamOuter, beamCore);
    worldState.beamMats.push(beamOuter.material, beamCore.material);

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(150,210,255,.65)', 'rgba(70,140,255,0)'), color: 0xaee0ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(ENGINE_X, topY + 40, ENGINE_Z); glow.scale.set(1500, 1100, 1); scene.add(glow);
    const plume = new THREE.PointLight(0x7fc4ff, 2.2e7, 6000, 1.35); plume.position.set(ENGINE_X, topY + 30, ENGINE_Z); scene.add(plume);
    worldState.snow = driftingSnow(scene);
  }

  /* ---------- 座驾：履带运输车 ---------- */
  /* 车型：wandering-earth-3-blender-assets 的 transporter（4 条履带吊舱 + 车身）。
     原始 GLB 里履带与底盘是同一张网格，轮子不会动；这里用 Blender 脚本把 4 条履带拆成独立节点：
       · Bogie_NL / Bogie_NR / Bogie_PL / Bogie_PR —— 四条履带吊舱，原点在各自中心，绕 Y 轴随转向偏摆；
       · Link_<吊舱>_## —— 履带板小节，沿各自吊舱的圆角矩形闭环在 JS 里按行驶里程循环流动（见 makeStadium）。
     GLB 内已按履带方向对齐并写入初始偏转角（rotation.y），这里只在其上叠加转向角。 */
  const bogieCtl = [], beltGroups = [];
  /** 由实测履带板中心点构造闭环折线：顶点就是履带板中心本身，按绕质心的极角排序，弧长参数化 */
  function makeRingLoop(pts) {
    let cz = 0, cy = 0; for (const p of pts) { cz += p.z; cy += p.y; } cz /= pts.length; cy /= pts.length;
    const ring = pts.slice().sort((p, q) => Math.atan2(p.z - cz, p.y - cy) - Math.atan2(q.z - cz, q.y - cy));
    const n = ring.length, cum = [0];
    for (let i = 0; i < n; i++) { const A = ring[i], B = ring[(i + 1) % n]; cum.push(cum[i] + Math.hypot(B.z - A.z, B.y - A.y)); }
    const P = cum[n];
    for (let i = 0; i < n; i++) for (const nd of ring[i].nodes) nd.userData.belt = { s0: cum[i] };
    return {
      P, ring, cum,
      at(s, out, tan) {
        s = ((s % P) + P) % P; let i = 0; while (i < n - 1 && cum[i + 1] <= s) i++;
        const A = ring[i], B = ring[(i + 1) % n], L = cum[i + 1] - cum[i] || 1e-9, t = (s - cum[i]) / L;
        out.z = A.z + (B.z - A.z) * t; out.y = A.y + (B.y - A.y) * t;
        if (tan) { tan.z = (B.z - A.z) / L; tan.y = (B.y - A.y) / L; }
      },
    };
  }
  /** 用凸包筛出履带外圈的板（内部的负重轮/齿块不动） */
  function hullOf(pts) {
    const P0 = pts.slice().sort((p, q) => p.z - q.z || p.y - q.y);
    const cross = (o, a, b) => (a.z - o.z) * (b.y - o.y) - (a.y - o.y) * (b.z - o.z);
    const lo = []; for (const p of P0) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    const up = []; for (let i = P0.length - 1; i >= 0; i--) { const p = P0[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function distToPolygon(hull, z, y) {
    let best = 1e18; const n = hull.length;
    for (let i = 0; i < n; i++) {
      const A = hull[i], B = hull[(i + 1) % n], dz = B.z - A.z, dy = B.y - A.y, L2 = dz * dz + dy * dy || 1e-12;
      let t = ((z - A.z) * dz + (y - A.y) * dy) / L2; t = clamp(t, 0, 1);
      const d = Math.hypot(z - (A.z + dz * t), y - (A.y + dy * t)); if (d < best) best = d;
    }
    return best;
  }
  const _pt = { z: 0, y: 0 }, _pt0 = { z: 0, y: 0 }, _tg = { z: 0, y: 0 }, _tg0 = { z: 0, y: 0 };
  let trackScale = 1;   // 模型局部单位 → 世界米（履带板沿弧长的流动速度按此换算）
  function setupTrackRig(model) {
    bogieCtl.length = 0; beltGroups.length = 0;
    const bogies = [], links = [];
    model.traverse((o) => { if (/^Bogie_/.test(o.name)) bogies.push(o); else if (/^Link_/.test(o.name)) links.push(o); });
    if (!bogies.length) return false;
    model.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    for (const b of bogies) {
      b.userData.baseY = b.rotation.y;
      b.getWorldPosition(wp);
      b.userData.front = wp.z >= 0 ? 1 : -1;   // 车头朝 +Z：z 更大的一对履带是前履带
      const ls = links.filter((l) => l.parent === b);
      if (ls.length < 6) { bogieCtl.push(b); continue; }
      const all = ls.map((l) => ({ z: l.position.z, y: l.position.y }));
      const hull = hullOf(all);
      const outer = [];
      for (const l of ls) {
        if (distToPolygon(hull, l.position.z, l.position.y) > 0.024) continue;
        outer.push({ z: l.position.z, y: l.position.y, node: l });
      }
      if (outer.length < 8) { bogieCtl.push(b); continue; }
      // 同一块履带板可能被拆成两个重合的小岛：按位置合并成唯一顶点，避免出现零长度边导致朝向跳变
      const uniq = [];
      for (const o of outer) {
        let u = uniq.find((q) => Math.hypot(q.z - o.z, q.y - o.y) < 0.006);
        if (!u) { u = { z: o.z, y: o.y, nodes: [] }; uniq.push(u); }
        u.nodes.push(o.node);
      }
      if (uniq.length < 8) { bogieCtl.push(b); continue; }
      const loop = makeRingLoop(uniq);
      beltGroups.push({ loop, links: outer.map((o) => o.node) });
      bogieCtl.push(b);
    }
    return true;
  }
  /** 履带板沿闭环流动：offset 为行驶里程（m，沿吊舱局部弧长） */
  function trackTurn(travel) {
    if (!beltGroups.length) return;
    for (const g of beltGroups) {
      for (const l of g.links) {
        const b = l.userData.belt;
        g.loop.at(b.s0 + travel / trackScale, _pt, _tg);
        const a1 = Math.atan2(_tg.z, _tg.y); g.loop.at(b.s0, _pt0, _tg0);
        l.position.z = _pt.z; l.position.y = _pt.y;
        l.rotation.x = a1 - Math.atan2(_tg0.z, _tg0.y);
      }
    }
  }
  /** 转向：前履带同向偏摆，后履带反向小幅偏摆（四履带转向架，类似原作运载车的转向方式） */
  function updateBogieSteer() {
    for (const b of bogieCtl) {
      const f = b.userData.front;
      b.rotation.y = b.userData.baseY + (f > 0 ? -1 : 1) * S.steer * (f > 0 ? 0.26 : 0.15);
    }
  }

  /* ---------- 驾驶舱第一人称（V / 「视角」按钮切换） ---------- */
  let cockpit = null, cockpitWheel = null, cockpitCv = null, cockpitCtx = null, cockpitTex = null;
  function buildCockpit() {
    if (cockpit) return;
    cockpit = new THREE.Group(); cockpit.visible = false; camera.add(cockpit); scene.add(camera);
    const M = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false });
    const mDark = M(0x141920), mMid = M(0x232b35), mRim = M(0x39434f);
    // 仪表台（顶部遮光罩 + 前面板）
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 0.64), mMid); top.position.set(0, -0.515, -1.22); top.rotation.x = 0.10; cockpit.add(top);
    const face = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.42), mDark); face.position.set(0, -0.95, -1.20); face.rotation.x = 0.10; cockpit.add(face);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 0.1), mRim); lip.position.set(0, -0.495, -0.90); lip.rotation.x = 0.10; cockpit.add(lip);
    // 仪表屏（canvas 贴图：车速 / 车体 / 加力）
    cockpitCv = document.createElement('canvas'); cockpitCv.width = 512; cockpitCv.height = 200; cockpitCtx = cockpitCv.getContext('2d');
    cockpitTex = new THREE.CanvasTexture(cockpitCv); cockpitTex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.30), new THREE.MeshBasicMaterial({ map: cockpitTex, fog: false, transparent: true })); scr.position.set(0.03, -0.435, -1.07); scr.rotation.x = -0.72; cockpit.add(scr);
    // 警示灯条
    for (let i = 0; i < 3; i++) { const led = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.024), M(i === 0 ? 0xff5a3a : i === 1 ? 0xffb347 : 0x59d8ff)); led.position.set(0.56 + i * 0.085, -0.42, -1.10); led.rotation.x = -0.72; cockpit.add(led); }
    // 方向盘（左侧驾驶位）
    cockpitWheel = new THREE.Group(); cockpitWheel.position.set(-0.44, -0.305, -0.93); cockpitWheel.rotation.x = -0.62; cockpit.add(cockpitWheel);
    const wheelMat = M(0x0d1014), rimMat = M(0x2a323c);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.030, 10, 40), rimMat); cockpitWheel.add(ring);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.035, 20), wheelMat); hub.rotation.x = Math.PI / 2; cockpitWheel.add(hub);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.20, 0.022), wheelMat); sp.position.set(Math.sin(k * 2.094) * 0.095, -Math.cos(k * 2.094) * 0.095, 0); sp.rotation.z = -k * 2.094; cockpitWheel.add(sp); }
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.05, 0.036), M(0xc8322a)); mark.position.set(0, 0.222, 0.012); cockpitWheel.add(mark); // 方向盘回正标记
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 10), mDark); col.position.set(-0.44, -0.40, -1.08); col.rotation.x = 1.05; cockpit.add(col);
    // A 柱与顶梁（挡风框）
    for (const sx of [-1, 1]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.3, 0.12), mDark); pil.position.set(sx * 1.18, 0.12, -1.34); pil.rotation.z = sx * 0.14; cockpit.add(pil); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.26, 0.3), mDark); roof.position.set(0, 0.80, -1.32); cockpit.add(roof);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.10, 0.3), mDark); sill.position.set(0, -0.90, -1.30); cockpit.add(sill);
  }
  function drawCockpit() {
    if (!cockpitCtx || !cockpit || !cockpit.visible) return;
    const g = cockpitCtx; g.clearRect(0, 0, 512, 200);
    g.fillStyle = 'rgba(8,14,20,0.88)'; g.beginPath(); g.roundRect(2, 2, 508, 196, 18); g.fill();
    g.strokeStyle = 'rgba(120,190,230,0.55)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#8fd8ff'; g.font = 'bold 23px sans-serif'; g.fillText('UEG 运载 · 火石运输', 62, 40);
    g.fillStyle = '#fff'; g.font = 'bold 78px sans-serif'; g.textAlign = 'right'; g.fillText(String(Math.round(Math.abs(S.v) * 3.6)), 372, 140);
    g.font = 'bold 22px sans-serif'; g.fillStyle = '#8fd8ff'; g.fillText('km/h', 492, 186); g.textAlign = 'left';
    // 底部两条状态条
    g.fillStyle = '#7d8b99'; g.font = '20px sans-serif'; g.fillText('车体', 24, 186); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(76, 170, 150, 13); g.fillStyle = S.hull <= 35 ? '#ff6a4a' : '#7dffb0'; g.fillRect(76, 170, 150 * clamp(S.hull / 100, 0, 1), 13);
    g.fillStyle = '#7d8b99'; g.fillText('加力', 246, 186); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(298, 170, 150, 13); g.fillStyle = '#59d8ff'; g.fillRect(298, 170, 150 * clamp(S.boost / 100, 0, 1), 13);
    cockpitTex.needsUpdate = true;
  }
  function toggleCam() {
    if (!cockpit) return;
    S.camMode = S.camMode === 'fp' ? 'chase' : 'fp';
    cockpit.visible = S.camMode === 'fp';
    if (ui.camBtn) ui.camBtn.textContent = S.camMode === 'fp' ? '追尾视角' : '第一人称';
    updateCamera(0.016, true);
  }

  function buildTruck() {
    truckRig = new THREE.Group(); scene.add(truckRig);
    truckWrap = new THREE.Group(); truckRig.add(truckWrap);
    let len = 17, wid = 7.2, hgt = 7.4, headY = 3.4, headZ = 8.4;
    let ok = false;
    if (transporterGltf) {
      try {
        const model = transporterGltf.clone(true);
        // 原模型在 XZ 平面上是斜着摆的（车体主轴约与 +X 成 54°），此前按包围盒对齐导致车头车尾斜着、跑起来也“车身是斜的”。
        // 用顶点协方差求主轴方向 phi，再绕 Y 旋转 (phi - 90°)，把车头方向对齐到 +Z。
        model.updateMatrixWorld(true);
        const v = new THREE.Vector3(); let n = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
        model.traverse((o) => {
          if (!o.isMesh) return; o.updateWorldMatrix(true, false);
          const pa = o.geometry.attributes.position;
          for (let i = 0; i < pa.count; i += 4) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); sx += v.x; sz += v.z; sxx += v.x * v.x; szz += v.z * v.z; sxz += v.x * v.z; n++; }
        });
        let phi = 0;
        if (n > 20) { const mx = sx / n, mz = sz / n, cxx = sxx / n - mx * mx, czz = szz / n - mz * mz, cxz = sxz / n - mx * mz; phi = 0.5 * Math.atan2(2 * cxz, cxx - czz); }
        model.rotation.y = phi - Math.PI / 2;
        model.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(model, true); const s2 = b2.getSize(new THREE.Vector3());
        const sc = 19.5 / Math.max(s2.x, s2.z);
        trackScale = sc;
        model.scale.setScalar(sc);
        model.updateMatrixWorld(true);
        const b3 = new THREE.Box3().setFromObject(model, true); const c3 = b3.getCenter(new THREE.Vector3()); const s3 = b3.getSize(new THREE.Vector3());
        model.position.set(-c3.x, -b3.min.y, -c3.z);
        // 材质恢复 GLB 原版参数（roughness≈0.625、metalness≈0.167，颜色全来自顶点色）：去掉此前的 ×1.35 提亮、自发光和偏蓝底色
        model.traverse((o) => {
          if (!o.isMesh) return;
          o.frustumCulled = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m && m.isMeshStandardMaterial) { m.roughness = 0.62; m.metalness = 0.17; m.emissive.setHex(0x000000); m.emissiveIntensity = 0; m.envMapIntensity = 0.9; m.needsUpdate = true; } }
        });
        truckWrap.add(model);
        len = s3.z; wid = s3.x; hgt = s3.y; ok = true;
        if (setupTrackRig(model)) truckTurn = trackTurn;
      } catch (e) { console.warn('[truck] glb 装载失败，回退到程序化运载车', e); ok = false; }
    }
    if (!ok) {
      const truck = buildHaulTruck(truckRig, 5.4, 0x46566a);
      truck.root.position.set(0, 0, 0);
      truckTurn = (t) => truck.turn(t);
      len = 15; wid = 6.2; hgt = 7.2;
    }
    worldState.truckDims = { len, wid, hgt };
    headY = hgt * 0.52; headZ = len * 0.46;

    // 车头大灯（两盏聚光 + 光晕）
    for (const sx of [-wid * 0.3, wid * 0.3]) {
      const hl = new THREE.SpotLight(0xfff0d2, 1500, 280, 0.6, 0.55, 1.5);
      hl.position.set(sx, headY, headZ); hl.target.position.set(sx * 2.2, 0.6, headZ + 80);
      truckRig.add(hl, hl.target);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,240,200,.6)', 'rgba(255,220,150,0)'), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.position.set(sx, headY, headZ + 0.4); sp.scale.set(4.6, 3.6, 1); truckRig.add(sp);
    }
    // 车底假阴影
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,10,.62)'); gr.addColorStop(0.6, 'rgba(0,0,10,.35)'); gr.addColorStop(1, 'rgba(0,0,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(wid * 1.55, len * 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, 0.5, 0); truckRig.add(blob);
  }

  function build() {
    if (built) return;
    built = true;
    initRoute();
    scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xa7bbcf, 0.000105);
    // 冰原环境反射：让车漆/玻璃/金属有原版那样的高光层次（此前无环境贴图，整车发灰发平）
    scene.environment = makeEnvMap(renderer, { top: '#10203a', horizon: '#d6e4f2', bottom: '#93a9c0', sun: [0.30, 0.62], sunColor: '255,246,230' });
    buildSky(); buildTerrain(); buildRoadAndBeacons(); buildGatesAndPickups(); buildRocks(); buildCrawlerProp(); buildEngineAndLights(); buildTruck(); buildCockpit();
    sceneBuilt = true;
    // 初始车位
    const p0 = routeCurve.getPointAt(0.012), tan0 = routeCurve.getTangentAt(0.012);
    S.yaw = Math.atan2(tan0.x, tan0.z); S.x = p0.x; S.z = p0.z; S.y = heightAt(p0.x, p0.z);
    truckRig.position.set(S.x, S.y, S.z); truckRig.rotation.y = S.yaw;
  }

  /* ---------- 状态 ---------- */
  function updateTruckTransform(snap = false) {
    const y = heightAt(S.x, S.z);
    S.y = snap ? y : damp(S.y, y, 12, 0.016);
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    // 车轮接地点采样：前后、左右各取两点平均（左右方向按面朝方向取真实左/右，此前左右取反），并压低系数，
    // 避免被雪面高频噪声带得整车左右乱斜（此前可达 ±9°）
    const hF = 0.5 * (heightAt(S.x + fx * 8.4 - fz * 2.6, S.z + fz * 8.4 + fx * 2.6) + heightAt(S.x + fx * 8.4 + fz * 2.6, S.z + fz * 8.4 - fx * 2.6));
    const hB = 0.5 * (heightAt(S.x - fx * 8.4 - fz * 2.6, S.z - fz * 8.4 + fx * 2.6) + heightAt(S.x - fx * 8.4 + fz * 2.6, S.z - fz * 8.4 - fx * 2.6));
    const hR = 0.5 * (heightAt(S.x - fz * 3.4 + fx * 4.2, S.z + fx * 3.4 + fz * 4.2) + heightAt(S.x - fz * 3.4 - fx * 4.2, S.z + fx * 3.4 - fz * 4.2));
    const hL = 0.5 * (heightAt(S.x + fz * 3.4 + fx * 4.2, S.z - fx * 3.4 + fz * 4.2) + heightAt(S.x + fz * 3.4 - fx * 4.2, S.z - fx * 3.4 - fz * 4.2));
    const pitchT = Math.atan2(hF - hB, 16.8) * 0.7, rollT = -Math.atan2(hL - hR, 6.8) * 0.45 + S.steer * 0.028 * clamp(Math.abs(S.v) / 30, 0, 1);
    S.pitch = damp(S.pitch, pitchT, snap ? 1000 : 6, 0.016); S.roll = damp(S.roll, rollT, snap ? 1000 : 6, 0.016);
    truckRig.position.set(S.x, S.y, S.z); truckRig.rotation.y = S.yaw;
    truckWrap.rotation.x = -S.pitch; truckWrap.rotation.z = S.roll;
    truckTurn(S.travel);
    updateBogieSteer();
  }

  function fmtTime(sec) { const s = Math.max(0, Math.ceil(sec)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function updateHUD() {
    ui.timer.textContent = fmtTime(S.timeLeft);
    ui.timer.classList.toggle('urgent', S.timeLeft <= 10 && S.mode === 'playing');
    ui.cpText.textContent = `检查点 ${S.cp} / 3`;
    const hp = clamp(S.hull, 0, 100), bp = clamp(S.boost, 0, 100);
    ui.hullFill.style.width = hp + '%'; ui.hullVal.textContent = Math.round(hp); ui.hullFill.classList.toggle('low', hp <= 35);
    ui.boostFill.style.width = bp + '%'; ui.boostVal.textContent = Math.round(bp);
    ui.speedVal.textContent = Math.round(Math.abs(S.v) * 3.6);
    const d = Math.hypot(S.x - worldState.finishPos.x, S.z - worldState.finishPos.z);
    ui.distVal.textContent = d < 1000 ? (d / 1000).toFixed(2) : (d / 1000).toFixed(1);
    const frac = clamp(nearestRoute(S.x, S.z).t, 0, 1);
    ui.progFill.style.width = (frac * 100).toFixed(1) + '%'; ui.progDot.style.left = (frac * 100).toFixed(1) + '%';
  }

  function resetGame() {
    const p0 = routeCurve.getPointAt(0.012), tan0 = routeCurve.getTangentAt(0.012);
    S.yaw = Math.atan2(tan0.x, tan0.z);
    S.x = p0.x; S.z = p0.z; S.y = heightAt(p0.x, p0.z); S.v = 0; S.steer = 0; S.travel = 0; S.pitch = 0; S.roll = 0;
    S.timeLeft = TIME_LIMIT; S.hull = 100; S.boost = 100; S.cp = 0; S.elapsed = 0; S.topSpeed = 0; S.shake = 0; S.hitCd = 0; S.offRoute = false; S.lastTick = 0; S.toastT = 0; S.fov = 58;
    worldState.gates.forEach((g, i) => { g.mat.color.setHex(i === 3 ? 0xffc46b : 0x7fe3ff); g.sprite.material.color.setHex(i === 3 ? 0xffc46b : 0x7fe3ff); });
    worldState.pickups.forEach((pk) => { pk.active = true; pk.grp.visible = true; });
    worldState.rocks.forEach((r) => { r.hit = 0; });
    ui.toast.classList.remove('show'); ui.warn.classList.add('hidden');
    updateTruckTransform(true); updateCamera(0.016, true); updateHUD();
  }

  function startDrive() {
    sound.init(); sound.resume();
    resetGame();
    S.mode = 'playing'; cineActive = false; cinema = null;
    ui.hud.classList.remove('hidden'); ui.pause.classList.add('hidden'); ui.cine.classList.add('hidden');
    ui.fade.classList.remove('on');
    api.hideModal?.();
    toast('任务开始：驾驶履带运输车，把火石送到行星发动机', 2.6);
  }

  function fail(reason) {
    if (S.mode !== 'playing') return;
    S.mode = 'failed'; sound.thud(); sound.silence();
    ui.hud.classList.add('hidden');
    api.showModal?.('任务失败', reason, '重新出发', () => { startDrive(); });
  }

  function win() {
    if (S.mode !== 'playing') return;
    S.mode = 'cinema'; cineT = -0.7; cineActive = true;
    sound.silence();
    ui.hud.classList.add('hidden'); ui.fade.classList.add('on');
    sound.blip(660, 0.5, 'sine', 0.2);
    if (!cinema) { try { cinema = engineScene(); } catch (e) { console.error(e); cinema = null; } }
  }

  const _eye = new THREE.Vector3(), _aim = new THREE.Vector3(), _tmpShake = new THREE.Vector3();
  function updateCamera(dt, snap = false) {
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    const sp = clamp(Math.abs(S.v) / VMAX, 0, 1.2);
    if (S.camMode === 'fp' && cockpit) {
      // 驾驶舱第一人称：驾驶位在车头左侧，镜头随车身俯仰/侧倾，视线看向前方，随转向小幅偏转
      const dm = worldState.truckDims || { len: 19.5, wid: 10, hgt: 7.9 };
      _eye.set(-dm.wid * 0.052, dm.hgt * 0.81, dm.len * 0.451);
      _aim.set(-dm.wid * 0.052 - S.steer * 5.5, dm.hgt * 0.42, dm.len * 0.451 + 60);
      truckWrap.localToWorld(_eye); truckWrap.localToWorld(_aim);
      camera.position.copy(_eye);
      if (S.shake > 0) camera.position.add(_tmpShake.set((Math.random() - 0.5) * S.shake * 0.5, (Math.random() - 0.5) * S.shake * 0.4, (Math.random() - 0.5) * S.shake * 0.5));
      camera.lookAt(_aim);
      const fovT = 72 + (S.boostOn ? 5 : 0) + sp * 3;
      S.fov = snap ? fovT : damp(S.fov, fovT, 4, dt);
      if (Math.abs(camera.fov - S.fov) > 0.01) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
      if (cockpitWheel) cockpitWheel.rotation.z = -S.steer * 1.45;
      drawCockpit();
      return;
    }
    const back = 46 + sp * 14, height = 17.5 + sp * 5.5;
    const dx = S.x - fx * back, dz = S.z - fz * back;
    const dy = Math.max(S.y + height, heightAt(dx, dz) + 4.5);
    if (snap) camPos.set(dx, dy, dz); else { camPos.x = damp(camPos.x, dx, 5.5, dt); camPos.y = damp(camPos.y, dy, 4.5, dt); camPos.z = damp(camPos.z, dz, 5.5, dt); }
    const lx = S.x + fx * (16 + sp * 18), lz = S.z + fz * (16 + sp * 18), ly = S.y + 6.8;
    if (snap) camLook.set(lx, ly, lz); else { camLook.x = damp(camLook.x, lx, 6, dt); camLook.y = damp(camLook.y, ly, 5, dt); camLook.z = damp(camLook.z, lz, 6, dt); }
    camera.position.copy(camPos);
    if (S.shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * S.shake * 1.6, (Math.random() - 0.5) * S.shake * 1.2, (Math.random() - 0.5) * S.shake * 1.6));
    camera.lookAt(camLook);
    const fovT = 58 + (S.boostOn ? 7 : 0) + clamp(Math.abs(S.v) / VMAX, 0, 1) * 4;
    S.fov = snap ? fovT : damp(S.fov, fovT, 4, dt);
    if (Math.abs(camera.fov - S.fov) > 0.01) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
  }

  function physics(dt) {
    const up = keys.up || touch.up, down = keys.down || touch.down, hb = keys.brake;
    const steerIn = ((keys.right || touch.right) ? 1 : 0) - ((keys.left || touch.left) ? 1 : 0);
    S.steer = damp(S.steer, steerIn, steerIn !== 0 ? 7 : 9, dt);
    let throttle = 0;
    const wantBoost = (keys.boost || touch.boost) && S.boost > 1 && up && S.v > 2;
    S.boostOn = !!wantBoost;
    if (up) throttle = 1; else if (down) throttle = -1;
    S.throttle = throttle;
    if (up) {
      if (S.v < 0) S.v = Math.min(0, S.v + 30 * dt);
      else { const vmax = S.boostOn ? VMAX_BOOST : VMAX; const a = ACCEL * (S.boostOn ? 1.75 : 1) * (1 - Math.pow(clamp(S.v / vmax, 0, 1), 1.6)); S.v += a * dt; }
    } else if (down) {
      if (S.v > 0.6) S.v = Math.max(0, S.v - 32 * dt); else if (S.mode === 'playing') S.v = Math.max(-14, S.v - 8 * dt);
    } else { S.v -= Math.sign(S.v) * Math.min(Math.abs(S.v), (2.2 + 0.022 * Math.abs(S.v)) * dt); }
    if (hb) S.v -= Math.sign(S.v) * Math.min(Math.abs(S.v), 42 * dt);
    if (S.boostOn) S.boost = Math.max(0, S.boost - 24 * dt); else S.boost = Math.min(100, S.boost + 6.5 * dt);

    const speedAbs = Math.abs(S.v);
    const steerRate = (0.98 - 0.34 * clamp(speedAbs / VMAX, 0, 1)) * clamp(speedAbs / 9, 0, 1) * (hb ? 1.25 : 1);
    S.yaw -= S.steer * steerRate * dt * (S.v < -0.5 ? -1 : 1); // 面朝 (sin yaw, cos yaw)：右转（steer=+1）需要 yaw 减小，此前符号写反导致左右键相反
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    let nx = S.x + fx * S.v * dt, nz = S.z + fz * S.v * dt;
    if (nx < -1900) nx = -1900; if (nx > 1900) nx = 1900; if (nz > 1200) nz = 1200; if (nz < -3900) nz = -3900;

    const nr = nearestRoute(nx, nz);
    const wasOff = S.offRoute; S.offRoute = nr.d > 330;
    if (S.offRoute !== wasOff) ui.warn.classList.toggle('hidden', !S.offRoute);
    if (S.offRoute) S.v = Math.min(S.v, 30);

    if (S.hitCd > 0) S.hitCd -= dt;
    for (const r of worldState.rocks) {
      const dx = nx - r.x, dz = nz - r.z; const rr = r.r + 4.6;
      if (dx * dx + dz * dz < rr * rr && S.hitCd <= 0 && speedAbs > 6) {
        S.hitCd = 0.7; S.hull -= 12; S.v *= 0.34; S.shake = 1; sound.thud();
        toast('撞击冰岩 · 车体 −12');
        if (S.hull <= 0) { S.x = nx; S.z = nz; fail('运输车损毁，火石被埋在冰原里。'); return; }
      }
    }
    for (const pk of worldState.pickups) {
      if (!pk.active) continue;
      const dx = nx - pk.x, dz = nz - pk.z;
      if (dx * dx + dz * dz < 15 * 15) {
        pk.active = false; pk.grp.visible = false;
        const add = Math.min(18, 100 - S.hull); S.hull = Math.min(100, S.hull + 18); S.boost = 100;
        sound.blip(1180, 0.16, 'triangle', 0.16); sound.blip(1560, 0.2, 'sine', 0.1);
        toast(`补给已装载 · 车体 +${Math.round(add)} · 加力回满`);
      }
    }
    for (let i = S.cp; i < 3; i++) {
      const g = worldState.gates[i]; const dx = nx - g.p.x, dz = nz - g.p.z;
      if (dx * dx + dz * dz < 33 * 33) {
        g.mat.color.setHex(0x9dffb8); g.sprite.material.color.setHex(0x9dffb8);
        S.cp = i + 1; S.timeLeft = Math.min(S.timeLeft + CP_BONUS, TIME_LIMIT + 40);
        sound.blip(880, 0.14, 'sine', 0.16); sound.blip(1320, 0.2, 'sine', 0.12);
        toast(`检查点 ${S.cp} / 3 通过 · 时间 +${CP_BONUS}s`);
      }
    }
    S.x = nx; S.z = nz; S.travel += S.v * dt; if (S.v > S.topSpeed) S.topSpeed = S.v;
    S.timeLeft -= dt; S.elapsed += dt;
    if (S.timeLeft <= 10 && S.timeLeft > 0) { const sec = Math.ceil(S.timeLeft); if (sec !== S.lastTick) { S.lastTick = sec; sound.blip(sec <= 3 ? 1180 : 880, 0.09, 'square', 0.09); } }
    if (S.timeLeft <= 0) { S.timeLeft = 0; fail('发动机停摆倒计时结束，地球错过了最后的点火窗口。'); return; }
    const fd = Math.hypot(S.x - worldState.finishPos.x, S.z - worldState.finishPos.z);
    if (fd < 44 && S.cp >= 3) { win(); return; }
    S.shake = Math.max(0, S.shake - dt * 2.2);
  }

  /* ---------- 输入 ---------- */
  const keyMap = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'boost', ShiftRight: 'boost', Space: 'brake' };
  const onKeyDown = (e) => {
    if (keyMap[e.code]) { if (S.mode === 'playing') e.preventDefault(); if (active) keys[keyMap[e.code]] = true; }
    if ((e.code === 'KeyP' || e.code === 'Escape') && active) togglePause();
    if (e.code === 'KeyV' && active && S.mode === 'playing') toggleCam();
  };
  const onKeyUp = (e) => { if (keyMap[e.code]) keys[keyMap[e.code]] = false; };
  const onBlur = () => { for (const k in keys) keys[k] = false; };
  const onMute = () => {}; // 全局静音按钮由 main 处理

  let touchBound = false;
  function bindTouch() {
    if (touchBound) return; touchBound = true;
    document.querySelectorAll('.tbtn').forEach((btn) => {
      const act = btn.dataset.act; const map = { accel: 'up', brake: 'down', left: 'left', right: 'right', boost: 'boost' };
      const on = (e) => { e.preventDefault(); if (!active) return; touch[map[act]] = true; btn.classList.add('on'); if (btn.setPointerCapture && e.pointerId != null) { try { btn.setPointerCapture(e.pointerId); } catch (err) {} } };
      const off = (e) => { e.preventDefault(); touch[map[act]] = false; btn.classList.remove('on'); };
      btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('lostpointercapture', off);
    });
  }

  function togglePause() {
    if (S.mode === 'playing') { S.mode = 'paused'; ui.pause.classList.remove('hidden'); sound.silence(); }
    else if (S.mode === 'paused') { S.mode = 'playing'; ui.pause.classList.add('hidden'); }
  }

  function updateAmbient(dt) {
    const camX = camera.position.x, camZ = camera.position.z;
    if (worldState.sky) worldState.sky.position.set(camX, 0, camZ);
    if (worldState.stars) worldState.stars.position.set(camX, 0, camZ);
    if (worldState.jupiter) worldState.jupiter.rotation.y += dt * 0.004;
    if (worldState.snow) { worldState.snow.clock.value = performance.now() * 0.001; worldState.snow.resolution.value = renderer.domElement.height; worldState.snow.abundance.value = 1.0; }
    for (const m of worldState.beamMats) m.uniforms.uTime.value = performance.now() * 0.001;
    for (const pk of worldState.pickups) if (pk.active) { pk.core.rotation.y += dt * 1.6; pk.cage.rotation.y -= dt * 0.9; pk.core.position.y = Math.sin(performance.now() * 0.0022 + pk.x) * 0.6; }
  }

  /* ---------- 帧更新 ---------- */
  function update(dt) {
    if (!active || S.mode === 'idle') return;
    const aspect = window.innerWidth / window.innerHeight;
    if (S.mode === 'paused') { renderer.render(scene, camera); return; }

    if (S.mode === 'playing') {
      physics(dt);
      if (S.mode === 'playing') { updateTruckTransform(); updateCamera(dt); }
      const sp = clamp(Math.abs(S.v) / VMAX, 0, 1.2);
      sound.update(sp, S.throttle, S.boostOn, dt);
      if (S.toastT > 0) { S.toastT -= dt; if (S.toastT <= 0) ui.toast.classList.remove('show'); }
      hudClock += dt; if (hudClock > 0.05) { hudClock = 0; updateHUD(); }
      updateAmbient(dt);
      renderer.render(scene, camera); return;
    }

    if (S.mode === 'cinema') {
      sound.silence();
      cineT += dt;
      if (cineT < 0) return;
      if (ui.fade.classList.contains('on')) { ui.fade.classList.remove('on'); ui.cine.classList.remove('hidden'); ui.cineText.textContent = '火石已送达 · 点火序列启动'; }
      if (cinema) {
        const tt = 23.5 + Math.min(Math.max(0, cineT), 7.3);
        cinema.seek(tt, aspect);
        if (cineT > 1.4 && cineT < 3.2) ui.cineText.textContent = '重聚变点火 · 推力上升';
        else if (cineT >= 3.2) ui.cineText.textContent = '行星发动机 · 喷流形成';
        renderer.render(cinema.world, cinema.camera);
        if (cineT > 7.9) { ui.cine.classList.add('hidden'); S.mode = 'done'; onComplete({ elapsed: S.elapsed, hull: S.hull, topSpeed: S.topSpeed }); }
      } else {
        renderer.render(scene, camera);
        if (cineT > 0.8) { ui.cine.classList.add('hidden'); S.mode = 'done'; onComplete({ elapsed: S.elapsed, hull: S.hull, topSpeed: S.topSpeed }); }
      }
      return;
    }
  }

  function enter() {
    build();
    bindTouch();
    active = true;
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    startDrive();
  }
  function exit() {
    active = false; sound.silence();
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    for (const k in keys) keys[k] = false; for (const k in touch) touch[k] = false;
    ui.hud.classList.add('hidden'); ui.pause.classList.add('hidden'); ui.cine.classList.add('hidden'); ui.fade.classList.remove('on');
    ui.toast.classList.remove('show'); ui.warn.classList.add('hidden');
    S.mode = 'idle';
  }

  ui.pauseBtn?.addEventListener('click', () => { if (active) togglePause(); });
  ui.camBtn?.addEventListener('click', () => { if (active && S.mode === 'playing') toggleCam(); });
  ui.resumeBtn?.addEventListener('click', () => { if (active) togglePause(); });
  ui.restartBtn?.addEventListener('click', () => { if (active) { ui.pause.classList.add('hidden'); startDrive(); } });
  // 过场可点击跳过（cineT 直接推到结尾附近）
  ui.cine?.addEventListener('click', () => { if (active && S.mode === 'cinema' && cineT > 0.6) cineT = 7.85; });

  return {
    enter, exit, update,
    resize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); if (worldState.lampMat) worldState.lampMat.uniforms.uScale.value = renderer.domElement.height / 720; },
    _debug: { S, worldState, keys, touch, startDrive, physics, updateCamera, updateTruckTransform, heightAt: (x, z) => heightAt(x, z), routeCurve: () => routeCurve, nearestRoute: (x, z) => nearestRoute(x, z), snapCamera: () => { updateTruckTransform(true); updateCamera(0.016, true); }, get bogies() { return bogieCtl.map((b) => ({ name: b.name, y: b.rotation.y, front: b.userData.front })); }, get beltLinks() { return beltGroups.map((g) => ({ n: g.links.length, P: g.loop.P, first: g.links[0] && { z: g.links[0].position.z, y: g.links[0].position.y } })); }, get truckWrap() { return truckWrap; }, toggleCam, get cockpit() { return cockpit; } },
  };
}