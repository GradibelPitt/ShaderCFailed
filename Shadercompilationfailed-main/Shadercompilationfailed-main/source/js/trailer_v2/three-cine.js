// three.js as the levels import it, with one addition: every camera, renderer and scene a level makes is reported to the trailer's stage
// (window.__cine, put there by js/trailer/stage.js before the level's own scripts run). The game's pages never load this file: only
// trailer.html does, by pointing the level's import map here. Nothing in the game itself is changed.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
export * from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const C = window.__cine || null;
export class PerspectiveCamera extends T.PerspectiveCamera { constructor(...a) { super(...a); if (C) C.cams.push(this); } }
export class WebGLRenderer extends T.WebGLRenderer { constructor(p) { super(p); if (C) { C.renderers.push(this); if (C.onRenderer) C.onRenderer(this); } } }
export class Scene extends T.Scene { constructor() { super(); if (C) C.scenes.push(this); } }
