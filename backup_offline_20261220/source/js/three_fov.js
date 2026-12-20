// three.js as every page gets it (the importmap's "three" points here), with one change: the field of view from Settings.
// Each scene keeps writing its own camera.fov (72, 80, speed and zoom effects ...); when the projection is made, that fov is widened or
// narrowed by the player's setting (window.SCF_FOVK() from js/settings.js: 1 = as the scene was made). camera.fov itself is left as the
// scene wrote it; the fov really on screen is camera.fovEff (use that for any screen-size maths).
// Cameras that must not follow it (held-item / gun view cameras, security-camera screens) set camera.userData.fovUser = false.
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { PerspectiveCamera } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const P = PerspectiveCamera.prototype, up = P.updateProjectionMatrix, live = new Set();
const K = () => (typeof window !== 'undefined' && window.SCF_FOVK ? window.SCF_FOVK() : 1);
P.updateProjectionMatrix = function () {
  const f = this.fov, k = this.userData && this.userData.fovUser === false ? 1 : K();
  if (typeof WeakRef !== 'undefined' && !this.__scfFovRef) { this.__scfFovRef = new WeakRef(this); live.add(this.__scfFovRef); }
  if (k === 1 || !(f > 0)) { this.fovEff = f; return up.call(this); }
  const e = Math.min(170, Math.atan(Math.tan(f * Math.PI / 360) * k) * 360 / Math.PI);
  this.fov = e; try { up.call(this); } finally { this.fov = f; }
  this.fovEff = e;
};
if (typeof window !== 'undefined') window.addEventListener('scf-settings', (ev) => {   // moved in the G book: every camera at once
  if (!ev.detail || ev.detail.k !== 'fov') return;
  for (const r of live) { const c = r.deref(); if (c) c.updateProjectionMatrix(); else live.delete(r); }
});
