// The ejection pod's blast shutters: two heavy plates that slide shut in front of your eyes as the pod clamps onto RELAY 0417
// (js/podflight.js, on the Moon Station page) and slide open again inside the relay's airlock (js/satellite.js). The page's view changes
// over from the Moon to the relay while they are shut, so they are one and the same thing for both: plates drawn over the whole screen,
// right in front of the eyes, untouched by either scene's light or screen effects.
//   makeShutter(THREE) -> { g, set(k) }   k: 0 open ... 1 shut. (g: an empty group, kept so a scene can hang it on its camera.)
export function makeShutter(THREE) {
  let root = window.__scfShutter;
  if (!root) {
    // brushed dark steel, ribs, rivets, a yellow and black edge where the two halves meet
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d');
    x.fillStyle = '#2a2d31'; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 2600; i++) { const v = 34 + Math.random() * 18 | 0; x.fillStyle = `rgba(${v},${v + 3},${v + 7},.5)`; x.fillRect(Math.random() * 512, Math.random() * 1024, 30 + Math.random() * 90, 1); }
    for (let y = 60; y < 1024; y += 150) { x.fillStyle = '#1b1d20'; x.fillRect(0, y, 512, 12); x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(0, y + 12, 512, 2); }
    x.fillStyle = '#16181b'; for (let y = 30; y < 1024; y += 75) for (let k = 30; k < 430; k += 64) { x.beginPath(); x.arc(k, y, 4, 0, 7); x.fill(); }
    for (let y = -60; y < 1100; y += 56) { x.fillStyle = '#d8a720'; x.beginPath(); x.moveTo(450, y); x.lineTo(504, y + 30); x.lineTo(504, y + 56); x.lineTo(450, y + 26); x.fill(); }
    x.fillStyle = '#0c0d0f'; x.fillRect(444, 0, 8, 1024); x.fillRect(504, 0, 8, 1024);
    const url = c.toDataURL('image/jpeg', 0.85);
    root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden;display:none';
    const halves = [];
    for (const s of [-1, 1]) {
      const h = document.createElement('div');
      h.style.cssText = `position:absolute;top:-2%;bottom:-2%;width:51%;${s < 0 ? 'left:0' : 'right:0'};background:url(${url}) center/100% 100%;box-shadow:0 0 40px 10px rgba(0,0,0,.75)`;
      root.appendChild(h); halves.push([h, s]);
    }
    root._halves = halves;
    (document.body || document.documentElement).appendChild(root);
    window.__scfShutter = root;
  }
  const set = (k) => {
    k = Math.max(0, Math.min(1, k)); root.style.display = k > 0.001 ? 'block' : 'none';
    for (const [h, s] of root._halves) h.style.transform = `translateX(${s * (1 - k) * 105}%)` + (s > 0 ? ' scaleX(-1)' : '');
  };
  return { g: new THREE.Group(), set };
}
