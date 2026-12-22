// Keeps one bad pixel from blacking out the view. A pixel that comes out of a scene as NaN or Inf (a light's highlight that divides by
// zero, a colour past the half-float limit) is harmless on its own: one dark dot. But UnrealBloomPass blurs it over smaller and smaller
// copies of the picture and adds the blur back onto all of it, so the one pixel grows into a big black square over your eyes.
// Importing this file (import './bloomguard.js';) makes every UnrealBloomPass on the page read such a pixel as black, and cap very
// bright ones, in its first step (the bright-pass), so nothing bad gets into the blur. The look of the bloom does not change.
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export const GUARD_GLSL = `
vec4 scfSafe(vec4 c){
  bvec4 bad = equal(floatBitsToUint(c) & uvec4(0x7f800000u), uvec4(0x7f800000u));
  c = mix(c, vec4(0.0), vec4(bad));
  return vec4(min(c.rgb, vec3(100.0)), c.a);
}
`;
export function guardBloom(bloom) {
  const m = bloom && bloom.materialHighPassFilter;
  if (!m || m.userData.scfGuard) return bloom;
  m.userData.scfGuard = true;
  const fs = m.fragmentShader, at = fs.indexOf('void main()'), src = 'vec4 texel = texture2D( tDiffuse, vUv );';
  if (at < 0 || fs.indexOf(src) < 0) { console.warn('bloomguard: unknown bright-pass shader, left as it is'); return bloom; }
  m.fragmentShader = fs.slice(0, at) + GUARD_GLSL + fs.slice(at).replace(src, 'vec4 texel = scfSafe( texture2D( tDiffuse, vUv ) );');
  m.needsUpdate = true;
  return bloom;
}
const P = UnrealBloomPass.prototype;
if (!P.__scfGuard) {
  P.__scfGuard = true;
  const render = P.render;
  P.render = function (...a) { guardBloom(this); return render.apply(this, a); };
}
