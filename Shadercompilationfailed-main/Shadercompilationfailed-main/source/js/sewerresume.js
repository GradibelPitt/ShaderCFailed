// Sewer: picking up where you left off (js/resume.js). Loaded as a module after js/sewer.js, so window.__sw is already there.
// You are noted on the walkway, bridge or branch ledge you stand on (mid-air or noclip counts as the floor under you), with your facing.
// The sewer has no doors or levers yet: a note is only checked against where one may stand (sewer.js settle / floorAt), which also
// moves a note made in an older layout onto the nearest walkway. Real play here also makes the sewer what Continue opens.
const SW = window.__sw, R = window.SCF_RESUME;
const num = (v) => typeof v === 'number' && isFinite(v);
if (SW && SW.player && SW.settle && SW.floorAt) {
  if (window.SCF_SAVE) window.SCF_SAVE.set('scene', 'sewer');
  if (R) {
    const P = SW.player, put = (x, z) => { const c = SW.settle(x, z); return { x: c.x, z: c.z, y: SW.floorAt(c.x, c.z) }; };
    R.provide(() => {
      const p = P.pos; if (!num(p.x) || !num(p.z)) return null;
      const q = put(p.x, p.z);
      return { key: 'sewer', x: q.x, y: q.y, z: q.z, yaw: P.yaw, pitch: P.pitch };
    });
    const got = R.take(['sewer']), r = got && got.rec;
    if (r && num(r.x) && num(r.z)) {
      const q = put(r.x, r.z);
      P.pos.set(q.x, q.y, q.z); P.vel.set(0, 0, 0); P.onGround = true; P.eyeY = q.y;
      if (num(r.yaw)) P.yaw = r.yaw;
      if (num(r.pitch)) P.pitch = Math.max(-1.5, Math.min(1.5, r.pitch));
    }
  }
}
