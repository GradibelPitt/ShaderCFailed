// TV maze: picking up where you left off (js/resume.js). Loaded as a module after js/tvmaze.js, so window.__tv is already there.
// The maze is the same every time (seeded), so a spot in it means the same place on every visit. Noted with your facing; on the grapple's
// line or in the air it counts as the floor under you. A note inside a wall of sets (an older layout) is refused: the usual start instead.
// Real play here also makes the maze what Continue opens (a way out to the hall writes 'hub' over it, as before).
const TV = window.__tv, R = window.SCF_RESUME;
const num = (v) => typeof v === 'number' && isFinite(v), RAD = 0.3;
const inWall = (x, z) => TV.segs.some((s) => x + RAD > s.x0 && x - RAD < s.x1 && z + RAD > s.z0 && z - RAD < s.z1);
if (TV && TV.player && Array.isArray(TV.segs) && !/[?&](deep|fig)\b/.test(location.search)) {
  if (window.SCF_SAVE) window.SCF_SAVE.set('scene', 'tvmaze');
  if (R) {
    const P = TV.player;
    R.provide(() => {
      const p = P.pos; if (!num(p.x) || !num(p.z) || inWall(p.x, p.z)) return null;
      return { key: 'tvmaze', x: p.x, y: 0, z: p.z, yaw: P.yaw, pitch: P.pitch };
    });
    const got = R.take(['tvmaze']), r = got && got.rec;
    if (r && num(r.x) && num(r.z) && !inWall(r.x, r.z)) {
      P.pos.set(r.x, 0, r.z); P.vel.set(0, 0, 0); P.onGround = true;
      if (num(r.yaw)) P.yaw = r.yaw;
      if (num(r.pitch)) P.pitch = Math.max(-1.5, Math.min(1.5, r.pitch));
    }
  }
}
