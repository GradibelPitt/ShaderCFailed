// The grapple launcher's look (user, 2026-12-13): the old desktop arrow pointer, built as a 3D pixel (voxel) model.
// One builder for every place the launcher is seen: held low on the right (js/inspect.js), up close (js/inspect.js), on the BACKSTAGE
// workbench (js/backstage.js), the hook in flight (js/grapple.js) and the rope's hook in Relay 0417 (js/satellite.js).
//   SCF_PIXCURSOR.build(THREE, { s, outline, fill, glow })  -> THREE.Group, lying flat (thickness along y), the point at the origin
//                                                              aiming at -z; group.userData.tip = the point (0, 0, 0)
//   SCF_PIXCURSOR.rows                                      -> the 12 x 19 bitmap ('B' outline, 'W' inside, '.' empty)
// Also its item bar picture: SCF_PIXCURSOR.icon (svg markup for a 40 x 40 viewBox, js/equip.js).
'use strict';
(function () {
  if (window.SCF_PIXCURSOR) return;
  const ROWS = [
    'B', 'BB', 'BWB', 'BWWB', 'BWWWB', 'BWWWWB', 'BWWWWWB', 'BWWWWWWB', 'BWWWWWWWB', 'BWWWWWWWWB', 'BWWWWWWWWWB',
    'BWWWWWWBBBBB', 'BWWWBWWB', 'BWWBBWWB', 'BWB..BWWB', 'BB...BWWB', 'B.....BWWB', '......BWWB', '.......BB',
  ];
  function cells(ch) { const out = []; ROWS.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === ch) out.push([x, y]); }); return out; }
  function build(T, o) {
    o = o || {};
    const s = o.s || 0.011, g = new T.Group();
    const blk = new T.MeshStandardMaterial({ color: o.outline || 0x070708, roughness: 0.85, metalness: 0.0 });
    const wht = new T.MeshStandardMaterial({ color: o.fill || 0xf2f2ee, roughness: 0.45, metalness: 0.0, emissive: o.glow != null ? o.glow : 0x2a2a2a });
    const part = (list, mat, h) => {
      const m = new T.InstancedMesh(new T.BoxGeometry(s * 0.985, s * h, s * 0.985), mat, list.length), M = new T.Matrix4();
      list.forEach(([x, y], i) => { M.makeTranslation((x + 0.5) * s, 0, (y + 0.5) * s); m.setMatrixAt(i, M); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingBox && m.computeBoundingBox(); m.computeBoundingSphere && m.computeBoundingSphere();
      g.add(m); return m;
    };
    part(cells('B'), blk, 3);   // the black outline stands a little proud of the white
    part(cells('W'), wht, 2);
    g.userData.tip = new T.Vector3(0, 0, 0);
    g.userData.pixel = s;
    return g;
  }
  // the item bar picture: the same pixels, outline in the bar's colour, the inside white
  function iconSvg() {
    const px = (ch) => cells(ch).map(([x, y]) => 'M' + x + ' ' + y + 'h1v1h-1z').join('');
    return '<g transform="translate(8.5 1.5) scale(1.95)" shape-rendering="crispEdges" stroke="none"><path fill="currentColor" d="' + px('B') + '"/><path fill="#fff" d="' + px('W') + '"/></g>';
  }
  window.SCF_PIXCURSOR = { rows: ROWS, build, icon: iconSvg() };
})();
