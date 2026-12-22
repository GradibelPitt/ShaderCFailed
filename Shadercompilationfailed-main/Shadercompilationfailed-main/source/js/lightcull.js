// Scenes with many lamps, cheaper to draw with the same picture. three.js works out every lamp for every pixel, also the lamps too far away
// to reach it, and writes the sum out once per lamp in the shader, so a scene with 38 lamps is slow on a weak graphics card and slow to load.
// Here a pixel passes over a lamp that adds exactly nothing to it: a point or spot lamp out of range or switched off, an area lamp it is
// behind or that is off. The point and area lamps are also a plain loop, a much shorter shader to compile. Nothing is approximated.
// Import it (import './lightcull.js';) before anything of the page is drawn. If three.js's own text ever changes, it is left as it was.
import * as THREE from 'three';

const C = THREE.ShaderChunk;
if (!C.__scfLightCull) {
  C.__scfLightCull = true;
  let s = C.lights_fragment_begin, ok = true;
  const swap = (from, to) => { if (s.split(from).length !== 2) ok = false; else s = s.replace(from, () => to); };
  const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const block = (name) => { const a = s.indexOf('#pragma unroll_loop_start\n\tfor ( int i = 0; i < ' + name + ';'), e = '#pragma unroll_loop_end', b = a < 0 ? -1 : s.indexOf(e, a); if (b < 0) { ok = false; return ''; } return s.slice(a, b + e.length); };
  const pt = block('NUM_POINT_LIGHTS'), sp = block('NUM_SPOT_LIGHTS'), ra = block('NUM_RECT_AREA_LIGHTS');
  if (ok) {
    // (a point lamp with a shadow needs its number written out, so those scenes keep three.js's own loop)
    swap(pt, `#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	${pt}
	#else
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		vec3 scfTo = pointLight.position - geometryPosition;
		if ( pointLight.color == vec3( 0.0 ) || ( pointLight.distance > 0.0 && dot( scfTo, scfTo ) >= pointLight.distance * pointLight.distance ) ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		${CALL}
	}
	#endif`);
    if (sp.split(CALL).length === 2) swap(sp, sp.replace(CALL, 'if ( directLight.visible ) { ' + CALL + ' }')); else ok = false;
    swap(ra, `for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		if ( rectAreaLight.color == vec3( 0.0 ) || dot( cross( rectAreaLight.halfWidth, rectAreaLight.halfHeight ), geometryPosition - rectAreaLight.position ) > 0.0 ) continue;
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}`);
  }
  // the area lamps' two tables have no smaller copies, so read them plainly: a table read that needs its neighbours' would undo the skipping
  let r = C.lights_physical_pars_fragment;
  for (const n of ['ltc_1', 'ltc_2']) { const f = `texture2D( ${n}, uv )`; if (r.split(f).length === 2) r = r.replace(f, `textureLod( ${n}, uv, 0.0 )`); else ok = false; }
  if (ok) { C.lights_fragment_begin = s; C.lights_physical_pars_fragment = r; } else console.warn('lightcull: unknown light shader, left as it is');
}
