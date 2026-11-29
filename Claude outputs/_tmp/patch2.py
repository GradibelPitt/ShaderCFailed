# Second round on the final boss: the hall plane (js/bossplane_hub.js) joins the planes; the anchors become small cubes of the boss's
# own stuff with a hit effect (js/cubeboss.js makeAnchor); a crash in the planes is fixed; the moon plane's glare is brought down; the
# pool plane gets a harder key and lamps among the ruin. Exact (or tightly matched) replacements; stops if any is not found once.
import sys, io, re
root = sys.argv[1]
def load(p):
    s = io.open(p, encoding='utf-8', newline='').read(); nl = '\r\n' if '\r\n' in s else '\n'; return s.replace('\r\n', '\n'), nl
def save(p, s, nl): io.open(p, 'w', encoding='utf-8', newline='').write(s.replace('\n', nl))
def rep(s, old, new, name):
    n = s.count(old)
    if n != 1: sys.exit('%s: NOT FOUND ONCE (%d): %s' % (name, n, old[:100]))
    return s.replace(old, new)
def rex(s, pat, new, name):
    r, n = re.subn(pat, lambda m: new, s, flags=re.S)
    if n != 1: sys.exit('%s: PATTERN NOT FOUND ONCE (%d): %s' % (name, n, pat[:100]))
    return r

# ---- js/finalboss.js
p = root + '/js/finalboss.js'; s, nl = load(p)
s = rep(s, "const PLANES = { moon: null, pool: null };", "const PLANES = { moon: null, hub: null, pool: null };", 'fb')
s = rep(s, "const PLANE_PLAN = [['moon', 0.75], ['pool', 0.25]];",
        "const PLANE_PLAN = [['moon', 0.75], ['hub', 0.5], ['pool', 0.25]];   // (the hall, js/bossplane_hub.js: the sky cracks and goes red, the screen's lines turn to ERROR)", 'fb')
s = rep(s, "showMsg(name === 'moon' ? 'BLOOD MOON STATION' : 'THE BROKEN POOL', 'break the three anchors', 3);",
        "showMsg(name === 'moon' ? 'BLOOD MOON STATION' : name === 'hub' ? 'LEVEL SELECT' : 'THE BROKEN POOL', 'break the three anchors', 3);", 'fb')
s = rep(s, "makeDrone(randomFloor().setY(12), i, 2);", "makeDrone(new V3(P.pos.x + rnd(-12, 12), 12, P.pos.z + rnd(-12, 12)), i, 2);", 'fb')   # (randomFloor was never defined: this threw)
s = rex(s, r"// the anchors: a white-metal shard[^\n]*\n", "// the anchors: small cubes of the boss's own stuff (js/cubeboss.js makeAnchor), a line of light up into the sky; shot, they flare white\n", 'fb anchors note')
s = rex(s, r"    const shard = new THREE\.Mesh\(new THREE\.OctahedronGeometry.*?    anchors\.push\(\{[^\n]*\}\);\n",
        "    const ax = BS.makeAnchor(); g.add(ax.g);\n    anchors.push({ g, ax, hp: BAL.anchorHP, dead: false, y0: y, ph: Math.random() * TAU });\n", 'fb makeAnchors')
s = rex(s, r" a\.shard\.rotation\.y \+= dt \* 0\.6;[^\n]*\n[^\n]*a\.knot\.material\.color\.setRGB\([^\n]*\n", " a.ax.tick(dt, WT, a.hp / BAL.anchorHP);\n", 'fb anchorTick')
s = rex(s, r"  a\.hp -= BAL\.dmgBody \* PHYREX\.dmgMul; GORE\.emit\(p, 8, 3\); SPK\.emit\(p, 6, 3\); SND\.flesh\(p, true\); hitmark\(true\);",
        "  a.hp -= BAL.dmgBody * PHYREX.dmgMul; a.ax.hit(0.55); SPK.emit(p, 12, 4); SND.ping(p, false); hitmark(true);", 'fb hurtAnchor')
save(p, s, nl)

# ---- js/bossplane_moon.js: the glare. The fires and embers were several times over white and stacked on one another; the torn edges too.
p = root + '/js/bossplane_moon.js'; s, nl = load(p)
s = rep(s, "    vec3 c = mix(vec3(1.0, 0.80, 0.42) * 3.0, vec3(1.0, 0.20, 0.04) * 1.6, smoothstep(0.0, 0.40, vAge));",
        "    vec3 c = mix(vec3(1.0, 0.52, 0.18) * 1.5, vec3(1.0, 0.16, 0.03) * 1.0, smoothstep(0.0, 0.40, vAge));   // (was 3.0 and 1.6, near white: every fire a lamp)", 'moon')
s = rep(s, "    gl_FragColor = vec4(c * a * uBright, 1.0);", "    gl_FragColor = vec4(c * a * min(uBright, 1.0) * 0.55, 1.0);   // added one on another: kept low, so a fire is a fire and not a glare", 'moon')
s = rep(s, "  col += vec3(1.0, 0.30, 0.06) * (ember * ember * 3.2 + burnt * 0.10) * fl;", "  col += vec3(1.0, 0.24, 0.05) * (ember * ember * 1.25 + burnt * 0.08) * fl;", 'moon')
s = rep(s, "  c += vec3(0.16, 0.025, 0.015) * BL_FL;", "  c += vec3(0.14, 0.021, 0.013) * BL_FL;", 'moon')
s = rep(s, "        col += vec3(1.0, 0.75, 0.40) * 4.0 * exp(-(x * x + y * y) / (w * w)) * fade;", "        col += vec3(1.0, 0.62, 0.30) * 2.0 * exp(-(x * x + y * y) / (w * w)) * fade;", 'moon')
s = rep(s, "new THREE.DirectionalLight(new THREE.Color(1.0, 0.22, 0.10), 2.2);", "new THREE.DirectionalLight(new THREE.Color(1.0, 0.22, 0.10), 1.6);", 'moon')
s = rep(s, "new THREE.DirectionalLight(new THREE.Color(1.0, 0.45, 0.15), 0.7);", "new THREE.DirectionalLight(new THREE.Color(1.0, 0.45, 0.15), 0.5);", 'moon')
save(p, s, nl)

# ---- js/bossplane_pool.js: more light and shadow once the room has gone: less flat fill, a harder key (its shadows show), lamps in the ruin
p = root + '/js/bossplane_pool.js'; s, nl = load(p)
s = rep(s, "const OUT_SKY = new THREE.Color(0x5a6676).multiplyScalar(2.6), OUT_GND = new THREE.Color(0x2a241c).multiplyScalar(1.6);",
        "const OUT_SKY = new THREE.Color(0x4c5a70).multiplyScalar(1.55), OUT_GND = new THREE.Color(0x2a241c).multiplyScalar(0.95);   // (was 2.6 and 1.6: so much fill that nothing cast a shadow you could see)", 'pool')
s = rep(s, "const OUT_DIR = new THREE.Color(0xa8b2c4).multiplyScalar(3.0), FLASH_C = new THREE.Color(0xc8d8ff);",
        "const OUT_DIR = new THREE.Color(0xc2cce0).multiplyScalar(4.2), FLASH_C = new THREE.Color(0xc8d8ff);\n"
        "  // lamps among the ruin: small lit points (a status light, a hot coil, a live trace), each throwing its colour on what stands near it\n"
        "  const ruinLamps = [[-17, 6.5, -13, 0xff5a1e, 1.0], [19, 5.0, -6, 0x2cffb4, 0.8], [9, 7.5, 18, 0xff2a16, 1.0], [-21, 5.5, 12, 0xffb040, 0.9], [2, 10, -24, 0x5a8cff, 0.8]].map(([x, y, z, c, k], i) => {\n"
        "    const l = new THREE.PointLight(c, 0, 60, 1.5); l.position.set(x, y, z); root.add(l);\n"
        "    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0) })); b.position.copy(l.position); root.add(b);\n"
        "    return { l, b, c: new THREE.Color(c), k, ph: i * 1.7 }; });", 'pool')
s = rep(s, "    sun.color.copy(U.uDirC.value); sun.intensity = 1;\n",
        "    sun.color.copy(U.uDirC.value); sun.intensity = 1;\n"
        "    for (const L of ruinLamps) { const f = roof * L.k * (0.8 + 0.2 * Math.sin(t * 2.3 + L.ph)) * (Math.sin(t * 13 + L.ph * 5) > -0.93 ? 1 : 0.3); L.l.intensity = 260 * f; L.b.material.color.copy(L.c).multiplyScalar(3.2 * f); }\n", 'pool')
save(p, s, nl)
print('patched', root)
