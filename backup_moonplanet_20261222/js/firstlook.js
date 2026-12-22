// So that nothing stalls the first time it comes into view: a scene's shaders are all built, and its shapes and textures all sent to the
// graphics card, before you see it. Used by the Moon Station, RELAY 0417 and Earthfall, behind the loading screen (js/loading.js) or shutters.
//   prepare(renderer, scene, camera, states)   a promise: every shader ready. states: functions that put the scene the way it will be later
//        (lights that come on, a cockpit that appears: a different set of lights means different shaders) and return a function that undoes it
//   drawAll(scene, draw)   draw() once with nothing left out for being out of view
import { warmShaders } from './shaderwarm.js';

export async function prepare(renderer, scene, camera, states = []) {
  for (const st of [null, ...states]) {
    const undo = st && st(); let p;
    try { p = warmShaders(renderer, scene, camera); } finally { if (undo) undo(); }   // (what it has to see of the scene it sees at once, before its first wait)
    try { await p; } catch (e) { console.warn('firstlook', e); }
  }
}
export function drawAll(scene, draw) {
  const l = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; l.push(o); } });
  try { draw(); } finally { for (const o of l) o.frustumCulled = true; }
}
