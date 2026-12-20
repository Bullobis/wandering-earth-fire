/** 解码 base64 -> Uint8Array */
export function decodeB64(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 在 GLB 资产上统一材质表现：提升环境反射、略微压暗背光面 */
export function enhanceModel(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.isMeshStandardMaterial) {
        m.envMapIntensity = 1.15;
        m.needsUpdate = true;
      }
    }
  });
  return scene;
}