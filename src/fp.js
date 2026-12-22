/* =========================================================================
   第一人称宇航员控制器（原创实现，参考以下现成代码的做法）：
   · three.js 官方 PointerLockControls（three/addons/controls/PointerLockControls.js）的 Pointer Lock 视角方案
   · 开源宇航员月面行走项目 lunar-walk（MIT，github.com/hh-hang/lunar-walk）的第一人称 + 移动端虚拟摇杆思路
   功能：键盘 WASD 行走、鼠标 Pointer Lock（不可用时退化为拖拽）转视角、
        触屏左半屏虚拟摇杆移动 + 右半屏拖动转视角、AABB 走廊/房间碰撞（支持多段矩形并集 rooms，供 L 形连接通道使用）、E 键 / 交互按钮触发回调
   ========================================================================= */
import * as THREE from 'three';

const EYE = 1.68;

export function createFP({ camera, dom, eye = EYE, speed = 4.4, runMul = 1.55, lookSens = 0.0024, touchLookSens = 0.0052 }) {
  const S = {
    eyeH: eye,
    yaw: 0, pitch: 0, x: 0, z: 0, vx: 0, vz: 0, bobT: 0, bob: 0, moving: 0,
    enabled: false, locked: false, dragging: false, lastX: 0, lastY: 0,
    bounds: { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }, blockers: [], rooms: null, radius: 0.36,
    onInteract: null, keys: { f: false, b: false, l: false, r: false, run: false },
    joy: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look: { id: null, x: 0, y: 0 },
  };
  camera.rotation.order = 'YXZ';

  function setEye(h) { S.eyeH = h; }
  function look(dx, dy) { // 像素增量
    S.yaw -= dx * lookSens; S.pitch = THREE.MathUtils.clamp(S.pitch - dy * lookSens, -1.35, 1.35);
  }
  function setPose(x, z, yaw = 0, pitch = 0) {
    S.x = x; S.z = z; S.yaw = yaw; S.pitch = pitch; S.vx = 0; S.vz = 0; S.bobT = 0; S.moving = 0;
    for (const k in S.keys) S.keys[k] = false; S.joy.id = null; S.joy.x = 0; S.joy.y = 0; S.look.id = null;
    apply(0);
  }
  /** rooms（可选）：若干可走矩形并集 [{x1,x2,z1,z2}]，用于 L 形/多段连通的走廊；传 null 则回到单矩形 bounds+blockers 模式 */
  function setWorld(bounds, blockers, rooms) { if (bounds) S.bounds = bounds; if (blockers) S.blockers = blockers; S.rooms = rooms && rooms.length ? rooms : null; }
  function setEnabled(on) {
    S.enabled = !!on;
    if (!on) { for (const k in S.keys) S.keys[k] = false; S.joy.id = null; S.joy.x = S.joy.y = 0; S.look.id = null; S.dragging = false; if (document.pointerLockElement === dom) { try { document.exitPointerLock(); } catch (e) {} } }
  }
  function blocked(x, z) {
    const b = S.bounds, r = S.radius;
    if (S.rooms) {
      let ok = false;
      for (const q of S.rooms) { if (x > q.x1 + r && x < q.x2 - r && z > q.z1 + r && z < q.z2 - r) { ok = true; break; } }
      if (!ok) return true;
    } else if (x < b.minX + r || x > b.maxX - r || z < b.minZ + r || z > b.maxZ - r) return true;
    for (const k of S.blockers) if (x > k.x1 - r && x < k.x2 + r && z > k.z1 - r && z < k.z2 + r) return true;
    return false;
  }
  function forward(out = new THREE.Vector3()) { return out.set(-Math.sin(S.yaw), 0, -Math.cos(S.yaw)); }
  function right(out = new THREE.Vector3()) { return out.set(Math.cos(S.yaw), 0, -Math.sin(S.yaw)); }
  function lookDir(out = new THREE.Vector3()) {
    const cp = Math.cos(S.pitch);
    return out.set(-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp);
  }
  /** 目标点是否在视线锥内（用于 E 键交互）：ang 为半张角余弦阈值 */
  function facing(tx, ty, tz, maxDist, cosThresh = 0.86) {
    const dx = tx - S.x, dy = ty - (camera.position.y), dz = tz - S.z;
    const d = Math.hypot(dx, dy, dz); if (d > maxDist || d < 1e-4) return false;
    const f = lookDir(_v1); return (dx * f.x + dy * f.y + dz * f.z) / d >= cosThresh;
  }
  const _v1 = new THREE.Vector3();

  function apply(dt) {
    if (!S.enabled) return;
    const f = (S.keys.f ? 1 : 0) - (S.keys.b ? 1 : 0) - S.joy.y;
    const r = (S.keys.r ? 1 : 0) - (S.keys.l ? 1 : 0) + S.joy.x;
    const len = Math.hypot(f, r) || 1;
    const sp = speed * (S.keys.run ? runMul : 1);
    const tx = ((-Math.sin(S.yaw)) * f + Math.cos(S.yaw) * r) / len * sp;
    const tz = ((-Math.cos(S.yaw)) * f - Math.sin(S.yaw) * r) / len * sp;
    const k = dt > 0 ? 1 - Math.exp(-12 * dt) : 1;
    S.vx += (tx - S.vx) * k; S.vz += (tz - S.vz) * k;
    if (dt > 0) {
      const nx = S.x + S.vx * dt; if (!blocked(nx, S.z)) S.x = nx; else S.vx = 0;
      const nz = S.z + S.vz * dt; if (!blocked(S.x, nz)) S.z = nz; else S.vz = 0;
      const mv = Math.hypot(S.vx, S.vz);
      S.moving = THREE.MathUtils.clamp(mv / speed, 0, 1);
      S.bobT += dt * (4.6 + mv * 1.4) * Math.min(1, mv / 1.2);
      S.bob = Math.sin(S.bobT * 2) * 0.035 * S.moving;
    }
    camera.position.set(S.x, S.eyeH + S.bob, S.z);
    camera.rotation.y = S.yaw; camera.rotation.x = S.pitch; camera.rotation.z = 0;
  }

  /* ---------------- 输入 ---------------- */
  function interact() { if (S.enabled && S.onInteract) S.onInteract(); }

  const keyMap = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  const onKeyDown = (e) => {
    if (!S.enabled) return;
    if (keyMap[e.code]) { S.keys[keyMap[e.code]] = true; e.preventDefault(); }
    else if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'KeyF') { e.preventDefault(); interact(); }
  };
  const onKeyUp = (e) => { if (keyMap[e.code]) S.keys[keyMap[e.code]] = false; };
  const onBlur = () => { for (const k in S.keys) S.keys[k] = false; S.joy.id = null; S.joy.x = S.joy.y = 0; S.look.id = null; S.dragging = false; };
  const onLockChange = () => { S.locked = document.pointerLockElement === dom; };
  const onMouseMove = (e) => {
    if (!S.enabled) return;
    if (S.locked) { look(e.movementX || 0, e.movementY || 0); return; }
    if (S.dragging && e.pointerType !== 'touch') { look((e.clientX - S.lastX), (e.clientY - S.lastY)); S.lastX = e.clientX; S.lastY = e.clientY; }
  };
  const onPointerDown = (e) => {
    if (!S.enabled) return;
    if (e.pointerType === 'touch') {
      const W = window.innerWidth;
      if (e.clientX < W * 0.44 && S.joy.id === null) { S.joy.id = e.pointerId; S.joy.ox = e.clientX; S.joy.oy = e.clientY; S.joy.x = 0; S.joy.y = 0; }
      else if (S.look.id === null) { S.look.id = e.pointerId; S.look.x = e.clientX; S.look.y = e.clientY; }
    } else {
      S.dragging = true; S.lastX = e.clientX; S.lastY = e.clientY;
      if (!S.locked && dom.requestPointerLock) { try { const p = dom.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) {} }
    }
  };
  const onPointerMove = (e) => {
    if (!S.enabled) return;
    if (e.pointerType === 'touch') {
      if (e.pointerId === S.joy.id) {
        S.joy.x = THREE.MathUtils.clamp((e.clientX - S.joy.ox) / 52, -1, 1);
        S.joy.y = THREE.MathUtils.clamp((e.clientY - S.joy.oy) / 52, -1, 1);
      } else if (e.pointerId === S.look.id) {
        S.yaw -= (e.clientX - S.look.x) * touchLookSens; S.pitch = THREE.MathUtils.clamp(S.pitch - (e.clientY - S.look.y) * touchLookSens, -1.35, 1.35);
        S.look.x = e.clientX; S.look.y = e.clientY;
      }
    } else onMouseMove(e);
  };
  const onPointerUp = (e) => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === S.joy.id) { S.joy.id = null; S.joy.x = 0; S.joy.y = 0; }
      if (e.pointerId === S.look.id) S.look.id = null;
    } else S.dragging = false;
  };

  function bind() {
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onLockChange);
    dom.addEventListener('pointerdown', onPointerDown); window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp); window.addEventListener('pointercancel', onPointerUp);
  }
  function unbind() {
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    document.removeEventListener('pointerlockchange', onLockChange);
    dom.removeEventListener('pointerdown', onPointerDown); window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp); window.removeEventListener('pointercancel', onPointerUp);
  }
  bind();

  return {
    S, look, setEye, setPose, setWorld, setEnabled, update: apply, forward, right, lookDir, facing, interact, bind, unbind, blocked,
    setKey: (k, v) => { if (k in S.keys) S.keys[k] = !!v; }, get moving() { return S.moving; },
  };
}