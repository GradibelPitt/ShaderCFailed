// Getting a three.js scene's shaders and textures onto the GPU without freezing the page.
// The pool, the bounce house and the store are built in the background while the player climbs level 1's ladder; drawing any of
// them for the first time (their environment pictures) used to compile every shader in one go, and the ladder stood still for seconds.
// Here: every program is handed to the driver at once (renderer.compile does not wait), then, where the browser can compile in
// parallel (KHR_parallel_shader_compile), we wait for them without holding the page; then each program is finished and each texture
// uploaded a few at a time, giving the frame back in between. Whatever is still missed is compiled on first use, as before.
import * as THREE from 'three';
const RTS = new WeakMap();
export const idle = () => new Promise((res) => setTimeout(res, 0));

export async function warmShaders(renderer, scene, camera, slice = 8) {
  // compiled as drawn into an off-screen target (the composer's, the environment cube's): linear, tone mapping left to the last pass.
  // (Compiled for the bare canvas they would be the wrong variants, never used, and everything would compile again on first draw.)
  let mats; const prevT = renderer.getRenderTarget();
  let rt = RTS.get(renderer); if (!rt) { rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); RTS.set(renderer, rt); }
  try { renderer.setRenderTarget(rt); mats = renderer.compile(scene, camera); } catch (e) { mats = null; }
  try { renderer.setRenderTarget(prevT); } catch (e) { /* */ }
  if (!mats) return;
  if (!mats || !mats.size) return;
  const all = [...mats], prog = (m) => { const p = renderer.properties.get(m); return p && p.currentProgram; };
  await idle();
  if (renderer.extensions && renderer.extensions.has('KHR_parallel_shader_compile')) {
    const t0 = performance.now(), left = new Set(all);
    await new Promise((res) => {
      const check = () => {
        for (const m of left) { const p = prog(m); if (!p || !p.isReady || p.isReady()) left.delete(m); }
        if (!left.size || performance.now() - t0 > 30000) res(); else setTimeout(check, 16);
      };
      check();
    });
  }
  let t = performance.now();
  const breathe = async () => { if (performance.now() - t > slice) { await idle(); t = performance.now(); } };
  const done = new Set();
  for (const m of all) {
    const p = prog(m);
    if (p && !done.has(p) && p.getUniforms) { done.add(p); try { p.getUniforms(); p.getAttributes(); } catch (e) { /* drawn as before */ } }
    await breathe();
  }
  const texs = new Set();
  for (const m of all) for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.isRenderTargetTexture) texs.add(v); }
  for (const tx of texs) { try { renderer.initTexture(tx); } catch (e) { /* uploaded on first use */ } await breathe(); }
}
