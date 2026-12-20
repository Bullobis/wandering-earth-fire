/* =========================================================================
   第一幕 · 行星发动机（复用 planet-engine 的建模 / 拆解 / 点火特效模块）
   玩法：环绕查看整机 → 可拆解结构 → 点击定位 3 处故障部件 → 执行重聚变点火
   ========================================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildEngine } from './planet/assembly.js';
import { createMaterials } from './planet/materials.js';
import { registry } from './planet/registry.js';
import { ExplodeController } from './planet/animation.js';
import { EffectsSystem } from './planet/effects.js';
import { PARTS, ENGINE_META } from './planet/data/parts.js';
import { clamp, easeInOut } from './util.js';

const H = ENGINE_META.totalHeight;
const FAULTS = [
  { id: 'ignition-core', name: '点火核心', hint: '点火核心温度骤降，火石闸门未响应' },
  { id: 'magnetic-coil', name: '磁约束线圈', hint: '磁约束线圈失稳，约束磁场跌至 62%' },
  { id: 'fuel-injector', name: '燃料喷注环', hint: '燃料喷注环压力不足，96 股射流有 11 股堵塞' },
];

const $ = (id) => document.getElementById(id);

export function createChapter1({ renderer, sound, onComplete }) {
  const ui = {
    root: $('hud1'), list: $('h1list'), info: $('h1info'), label: $('h1label'), en: $('h1en'), desc: $('h1desc'),
    specs: $('h1specs'), badge: $('h1badge'), explodeBtn: $('h1explode'), igniteBtn: $('h1ignite'),
    seq: $('h1seq'), step: $('h1step'), bar: $('h1bar'), hint: $('h1hint'), toast: $('h1toast'),
    obj: document.querySelector('.h1-obj'), toggle: $('h1toggle'),
  };

  let built = false;
  let scene, camera, controls, mats, engine, explode, effects, raycaster, ptr;
  let phase = 'idle';          // idle | inspect | igniting | done
  const found = new Set();
  let exploded = false, selId = null, seqResolved = false, doneT = 0;
  let camAnim = null, toastT = 0, explodeWanted = false;

  function setToast(msg, dur = 2.2) { ui.toast.textContent = msg; ui.toast.classList.add('show'); toastT = dur; }

  function build() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060912);
    scene.fog = new THREE.FogExp2(0x0a1020, 0.0000105);
    camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 60, 400000);

    const hemi = new THREE.HemisphereLight(0x8fb6ff, 0x1a1f2e, 0.62); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(900, 2600, 1400); scene.add(sun);
    const fill = new THREE.DirectionalLight(0x4ea8ff, 0.9); fill.position.set(-1400, 700, -1100); scene.add(fill);

    // 地面 / 极坐标网格
    const ground = new THREE.Mesh(new THREE.CircleGeometry(H * 2.7, 96), new THREE.MeshStandardMaterial({ color: 0x232a36, roughness: 0.95, metalness: 0.05 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6; scene.add(ground);
    const grid = new THREE.PolarGridHelper(H * 2.4, 16, 12, 96, 0x1e5f8f, 0x14384f);
    grid.position.y = 0.2; grid.material.transparent = true; grid.material.opacity = 0.5; scene.add(grid);
    // 星空
    const starPos = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const r = H * 6 + Math.random() * H * 12, th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 1.6 - 0.6);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th); starPos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.9 + H * 0.05; starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbcd6ff, size: H * 0.012, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false })));

    mats = createMaterials();
    engine = buildEngine(mats);
    scene.add(engine);
    registry.buildPickMap();
    registry.engineHeight = H;

    explode = new ExplodeController(registry);
    effects = new EffectsSystem(scene, registry);
    effects.bindCamera(camera);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.07;
    controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.9; controls.panSpeed = 0.7;
    controls.minDistance = H * 0.06; controls.maxDistance = H * 4.5; controls.maxPolarAngle = Math.PI * 0.94;
    controls.target.set(0, H * 0.47, 0);

    raycaster = new THREE.Raycaster(); ptr = new THREE.Vector2();
    built = true;
  }

  function resetCam() {
    const dir = new THREE.Vector3(0.70, 0.30, 0.70).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, H * 2.15);
    controls.target.set(0, H * 0.47, 0);
    controls.update();
  }

  function updateToggle() {
    if (!ui.toggle) return;
    const open = ui.obj?.classList.contains('open');
    ui.toggle.textContent = `故障 ${found.size}/3 ${open ? '▴' : '▾'}`;
  }
  function renderList() {
    updateToggle();
    ui.list.innerHTML = FAULTS.map((f) => {
      const ok = found.has(f.id);
      return `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : '!'}</i><div><b>${f.name}</b><span>${ok ? '故障已定位 · 待更换' : f.hint}</span></div></li>`;
    }).join('');
  }

  function showPart(rec) {
    if (rec.id !== selId) { selId = rec.id; try { registry.setSelected?.(rec.id); } catch (e) {} }
    const detail = rec.detail || {};
    const p = PARTS[rec.id] || {};
    const name = p.label || rec.label || rec.id;
    ui.label.textContent = name;
    ui.en.textContent = p.labelEn || rec.labelEn || '';
    ui.desc.textContent = (p.desc || detail.desc || '').slice(0, 150) + ((p.desc || '').length > 150 ? '…' : '');
    const specs = (p.specs || detail.specs || []).slice(0, 3);
    ui.specs.innerHTML = specs.map((s) => `<div><span>${s.k}</span><b>${s.v}</b></div>`).join('');
    ui.info.classList.remove('hidden');
    const fault = FAULTS.find((f) => f.id === rec.id);
    if (fault && !found.has(rec.id)) {
      ui.badge.textContent = '已定位故障'; ui.badge.className = 'badge bad';
    } else if (fault) {
      ui.badge.textContent = '故障 · 待点火复检'; ui.badge.className = 'badge ok';
    } else {
      ui.badge.textContent = '运行正常'; ui.badge.className = 'badge';
    }
  }

  function pickAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    let hits;
    try { hits = raycaster.intersectObject(engine, true); } catch (e) { hits = null; }
    if (!hits || !hits.length) return;
    let rec = null;
    for (const h of hits) { rec = registry.partOf(h.object); if (rec) break; }
    if (!rec) return;
    showPart(rec);
    sound.blip(760, 0.08, 'sine', 0.1);
    const fault = FAULTS.find((f) => f.id === rec.id);
    if (fault && !found.has(rec.id)) {
      found.add(rec.id);
      sound.blip(1180, 0.14, 'triangle', 0.16); sound.blip(1560, 0.2, 'sine', 0.1);
      renderList();
      setToast(`故障定位：${fault.name}（${found.size} / 3）`, 2.4);
      if (found.size >= 3) {
        ui.igniteBtn.disabled = false; ui.igniteBtn.classList.add('ready');
        setToast('三处故障已全部定位 · 请先重新装配，再执行点火', 3.2);
        sound.blip(980, 0.25, 'sine', 0.14);
      }
    }
  }

  let downInfo = null;
  function onDown(e) { if (phase !== 'inspect') return; downInfo = { x: e.clientX, y: e.clientY, t: performance.now() }; }
  function onUp(e) {
    if (phase !== 'inspect' || !downInfo) return;
    const dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y;
    if (Math.hypot(dx, dy) < 9 && performance.now() - downInfo.t < 800) pickAt(e.clientX, e.clientY);
    downInfo = null;
  }
  function onKey(e) {
    if (phase === 'inspect' && (e.code === 'KeyE')) toggleExplode();
  }
  function toggleExplode() {
    if (phase !== 'inspect') return;
    exploded = !exploded;
    explode.setExploded(exploded);
    ui.explodeBtn.textContent = exploded ? '重新装配' : '拆解整机';
    ui.explodeBtn.classList.toggle('on', exploded);
    sound.blip(exploded ? 520 : 660, 0.14, 'triangle', 0.12);
    setToast(exploded ? '结构拆解视图 · 点击任意外露部件查看详情' : '正在重新装配…', 1.8);
  }

  function ignite() {
    if (phase !== 'inspect' || found.size < 3) return;
    phase = 'igniting';
    ui.igniteBtn.disabled = true; ui.igniteBtn.classList.remove('ready');
    ui.explodeBtn.disabled = true;
    ui.info.classList.add('hidden');
    if (exploded) { exploded = false; explode.setExploded(false); ui.explodeBtn.textContent = '拆解整机'; ui.explodeBtn.classList.remove('on'); }
    controls.enabled = false;
    // 镜头拉远到全景
    const from = camera.position.clone();
    const tgt = new THREE.Vector3(0, H * 0.50, 0);
    const dir = new THREE.Vector3(0.70, 0.24, 0.70).normalize();
    const to = tgt.clone().addScaledVector(dir, H * 3.05);
    camAnim = { t: 0, from, to, tgt, fromTgt: controls.target.clone() };
    ui.seq.classList.remove('hidden');
    ui.step.textContent = '点火序列准备…'; ui.bar.style.width = '0%';
    sound.roar(3.2, 0.3, 120); sound.blip(660, 0.4, 'sine', 0.16);
    seqResolved = false;
    effects.runSequence('ignition', (text, pct) => {
      ui.step.textContent = text; ui.bar.style.width = Math.round(clamp(pct, 0, 1) * 100) + '%';
    }).then(() => { seqResolved = true; doneT = 0; });
  }

  function enter() {
    if (!built) build();
    phase = 'inspect'; found.clear(); exploded = false; selId = null; seqResolved = false;
    doneT = 0; camAnim = null; toastT = 0;
    effects.stop();
    try { registry.setSelected?.(null); } catch (e) {}
    explode.reset();
    resetCam();
    controls.enabled = true; controls.update();
    ui.root.classList.remove('hidden');
    ui.info.classList.add('hidden'); ui.seq.classList.add('hidden');
    ui.explodeBtn.disabled = false; ui.explodeBtn.textContent = '拆解整机'; ui.explodeBtn.classList.remove('on');
    ui.igniteBtn.disabled = true; ui.igniteBtn.classList.remove('ready');
    ui.toast.classList.remove('show');
    ui.obj?.classList.remove('open');
    const isTouch = document.body.classList.contains('touch-device');
    if (ui.hint) ui.hint.textContent = isTouch ? '单指旋转 · 双指缩放 · 轻点部件查看详情，找出 3 处故障' : '拖动旋转 · 滚轮 / 双指缩放 · 点击部件查看详情，找出 3 处故障';
    renderList();
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    setToast(isTouch ? '单指旋转 · 双指缩放 · 轻点部件查看详情，找出 3 处故障' : '拖动旋转视角 · 滚轮缩放 · 点击部件查看详情，找出 3 处故障', 3.4);
  }

  function exit() {
    phase = 'idle';
    ui.root.classList.add('hidden');
    renderer.domElement.removeEventListener('pointerdown', onDown);
    renderer.domElement.removeEventListener('pointerup', onUp);
    window.removeEventListener('keydown', onKey);
    try { effects.stop(); } catch (e) {}
  }

  function update(dt, skipRender = false) {
    if (!built || phase === 'idle') return;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) ui.toast.classList.remove('show'); }
    explode.update(dt);

    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + dt / 2.6);
      const e = easeInOut(camAnim.t);
      camera.position.lerpVectors(camAnim.from, camAnim.to, e);
      const tg = controls.target.copy(camAnim.fromTgt).lerp(camAnim.tgt, e);
      camera.lookAt(tg);
    } else if (controls.enabled) {
      controls.update();
    }

    effects.update(dt, camera);

    if (!skipRender) renderer.render(scene, camera);

    if (phase === 'igniting' && seqResolved) {
      doneT += dt;
      if (doneT > 1.1) { phase = 'done'; onComplete(); }
    }
  }

  function resize() {
    if (!built) return;
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }

  ui.explodeBtn?.addEventListener('click', toggleExplode);
  ui.igniteBtn?.addEventListener('click', ignite);
  ui.toggle?.addEventListener('click', () => { ui.obj?.classList.toggle('open'); updateToggle(); });

  return {
    enter, exit, update, resize,
    get phase() { return phase; },
    // 测试钩子
    _debug: {
      get scene() { return scene; }, get camera() { return camera; }, get controls() { return controls; },
      get explode() { return explode; }, get effects() { return effects; }, found,
      ignite, toggleExplode, pickPartId: (id) => { const rec = registry.get(id); if (rec) showPart(rec); },
      debugLocateAll: () => { for (const f of FAULTS) { const rec = registry.get(f.id); if (rec && !found.has(f.id)) { showPart(rec); found.add(f.id); } } renderList(); ui.igniteBtn.disabled = false; ui.igniteBtn.classList.add('ready'); },
    },
  };
}