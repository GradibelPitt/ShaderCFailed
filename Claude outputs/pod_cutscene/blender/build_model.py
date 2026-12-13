# Blender (headless): build the pod-cutscene arms + plug from the WebXR generic hand.
#   blender -b --python build_model.py -- <right.glb> <out.blend>
# Result (saved to out.blend): one armature "Arms" with a right and a left arm (upper arm, forearm with twist bones, hand, fingers),
# the two skinned meshes ArmR / ArmL (nail + crease masks in the UV layer), and the plug (PlugSteel / PlugRubber / PlugGlow).
# Space: Blender, camera at the origin looking along +Y, +Z up (so glTF export gives the game's camera space).
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

SRC, OUT = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC, merge_vertices=True)
arm0 = bpy.data.objects['Armature']
hand = bpy.data.objects['r_handMeshNode']
J0 = {b.name: b.head_local.copy() for b in arm0.data.bones}

# rest (fingers -Z, back of hand +X, thumb +Y) -> canonical (fingers +Y, back of hand +Z, thumb -X), wrist joint at the origin
def canon(v): return Vector((-v.y, -v.z, v.x))
W0 = canon(J0['wrist'])
J = {n: canon(p) - W0 for n, p in J0.items()}

for m in list(hand.modifiers): hand.modifiers.remove(m)
hand.parent = None
bpy.data.objects.remove(arm0)
for o in list(bpy.data.objects):
    if o is not hand: bpy.data.objects.remove(o)
me = hand.data
for v in me.vertices: v.co = canon(v.co) - W0
hand.matrix_world = Matrix.Identity(4)
bpy.context.view_layer.objects.active = hand; hand.select_set(True)
try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception as e: print('splitnormals', e)
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
# the wrist is capped: take the cap off, so that the arm can be grown from its rim
ymin = min(v.co.y for v in bm.verts)
capf = [f for f in bm.faces if f.normal.y < -0.6 and f.calc_center_median().y < ymin + 0.012]
print('cap faces', len(capf), 'ymin', ymin)
bmesh.ops.delete(bm, geom=capf, context='FACES')
bm.to_mesh(me); bm.free()
while me.materials: me.materials.pop()

# one level of subdivision: a smoother silhouette up close
mod = hand.modifiers.new('sub', 'SUBSURF'); mod.levels = 1; mod.render_levels = 1
bpy.ops.object.modifier_apply(modifier='sub')
print('HAND verts after subdivision', len(me.vertices))

FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---- the arm: lofted back from the open wrist to the elbow and on up to the shoulder ----
Y_E, Y_S = -0.26, -0.56
TAB = [(-0.07, 0.0300, 0.0235), (-0.15, 0.0390, 0.0335), (-0.21, 0.0440, 0.0395), (-0.26, 0.0415, 0.0390), (-0.31, 0.0440, 0.0460), (-0.44, 0.0480, 0.0530), (-0.57, 0.0500, 0.0550)]
bm = bmesh.new(); bm.from_mesh(me)
dl = bm.verts.layers.deform.verify()
bedges = [e for e in bm.edges if len(e.link_faces) == 1]
print('boundary edges', len(bedges))
assert bedges, 'the hand has no open wrist'
# order the loop
nxt = {}
for e in bedges:
    a, b = e.verts; nxt.setdefault(a, []).append(b); nxt.setdefault(b, []).append(a)
loop = [bedges[0].verts[0]]; prev = None
while True:
    cur = loop[-1]; cand = [v for v in nxt[cur] if v is not prev]
    n = cand[0]
    if n is loop[0]: break
    loop.append(n); prev = cur
assert len(loop) == len(bedges), 'more than one hole'
N = len(loop)
c0 = sum((v.co for v in loop), Vector()) / N
a0 = max(abs(v.co.x - c0.x) for v in loop); b0 = max(abs(v.co.z - c0.z) for v in loop)
print('wrist loop', N, 'centre', tuple(round(x, 4) for x in c0), 'half sizes', round(a0, 4), round(b0, 4))
TAB = [(c0.y, a0, b0)] + TAB
def radii(y):
    for i in range(len(TAB) - 1):
        y1, a1, b1 = TAB[i]; y2, a2, b2 = TAB[i + 1]
        if y <= y1 and y >= y2:
            t = sstep(0, 1, (y1 - y) / (y1 - y2)); return a1 + (a2 - a1) * t, b1 + (b2 - b1) * t
    return TAB[-1][1], TAB[-1][2]
offs = [(v.co.x - c0.x, v.co.z - c0.z) for v in loop]
angs = [math.atan2(o[1] / b0, o[0] / a0) for o in offs]
rings = [loop]; newv = []
y = c0.y; STEP = 0.0125
while y > Y_S + 1e-6:
    y = max(Y_S, y - STEP); d = c0.y - y; t = sstep(0, 0.045, d); a, b = radii(y)
    cx, cz = c0.x * (1 - t), c0.z * (1 - t)
    ring = []
    for i in range(N):
        ex, ez = a * math.cos(angs[i]), b * math.sin(angs[i])
        # a little of the forearm's own shape: fuller on the inner (ulnar/flexor) side toward the elbow
        bulge = 1.0 + 0.10 * sstep(-0.08, -0.2, y) * sstep(-0.3, -0.2, y) * max(0.0, -math.sin(angs[i]))
        v = bm.verts.new((cx + (offs[i][0] * (1 - t) + ex * t), y, cz + (offs[i][1] * (1 - t) + ez * t) * bulge))
        ring.append(v); newv.append(v)
    rings.append(ring)
for k in range(len(rings) - 1):
    A, B = rings[k], rings[k + 1]
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((A[i], A[j], B[j], B[i]))
cap = bm.verts.new((0, Y_S - 0.01, 0)); newv.append(cap)
for i in range(N): bm.faces.new((rings[-1][i], rings[-1][(i + 1) % N], cap))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces: f.smooth = True
bm.verts.index_update(); bm.verts.ensure_lookup_table()

# ---- weights ----
G = {g.name: g.index for g in hand.vertex_groups}
def grp(name):
    if name not in G: G[name] = hand.vertex_groups.new(name=name).index
    return G[name]
gU, gF, gT1, gT2 = grp('upper_arm'), grp('forearm'), grp('fore_tw1'), grp('fore_tw2'); gW = G['wrist']
def armw(y):
    wu = sstep(Y_E + 0.045, Y_E - 0.045, y)
    s = (y - Y_E) / (0 - Y_E); tw = max(0.0, min(1.0, (s - 0.1) / 0.8))
    if tw < 0.5: f, t1, t2 = 1 - 2 * tw, 2 * tw, 0.0
    else: f, t1, t2 = 0.0, 2 - 2 * tw, 2 * tw - 1
    k = 1 - wu
    return {gU: wu, gF: f * k, gT1: t1 * k, gT2: t2 * k}
for v in newv:
    d = v[dl]; d.clear()
    for g, w in armw(v.co.y).items():
        if w > 1e-4: d[g] = w
# the hand's own verts round the wrist: hand over from the wrist joint to the end of the forearm, so the wrist bends at the wrist
for v in bm.verts:
    d = v[dl]
    if gW in d and v.co.y < 0.02 and v not in newv:
        k = sstep(0.018, -0.02, v.co.y) * d[gW]
        if k > 1e-4:
            d[gW] -= k; d[gT2] = d.get(gT2, 0) + k

# ---- nail + crease masks, kept in the UV layer (u = nail, 1 - v = crease) ----
bm.normal_update()
nail = [0.0] * len(bm.verts); crease = [0.0] * len(bm.verts)
def nails_for(dn, tn, dorsal, hw):
    D, T = J[dn], J[tn]; a = (T - D).normalized(); L = (T - D).length
    dorsal = (dorsal - a * dorsal.dot(a)).normalized(); side = a.cross(dorsal)
    u0, u1 = 0.35 * L, L + 0.0105; uc = (u0 + u1) / 2; ul = (u1 - u0) / 2
    for v in bm.verts:
        p = v.co - D; u = p.dot(a)
        if u < u0 - 0.003 or u > u1 + 0.003: continue
        w = p.dot(side)
        if abs(w) > hw + 0.003 or p.dot(dorsal) < 0.0: continue
        if p.length > L + 0.03: continue
        e = math.sqrt(((u - uc) / ul) ** 2 * (1.0 if u > uc else 0.75) + (w / hw) ** 2)
        m = (1 - sstep(0.8, 1.05, e)) * sstep(0.25, 0.6, v.normal.dot(dorsal))
        nail[v.index] = max(nail[v.index], m)
for f in FINGERS:
    nails_for(f + '-phalanx-distal', f + '-tip', Vector((0, 0, 1)), 0.0052 if f == 'pinky-finger' else 0.0062)
tD = J['thumb-phalanx-distal']
nails_for('thumb-phalanx-distal', 'thumb-tip', tD - J['index-finger-phalanx-proximal'], 0.0078)
# crease: how far a vertex sits below its neighbours
for v in bm.verts:
    if not v.link_edges: continue
    s = 0.0; l = 0.0
    for e in v.link_edges:
        o = e.other_vert(v); s += v.normal.dot(o.co - v.co); l += (o.co - v.co).length
    crease[v.index] = s / max(l, 1e-9)
for it in range(2):
    c2 = crease[:]
    for v in bm.verts:
        if v.link_edges: c2[v.index] = 0.5 * crease[v.index] + 0.5 * sum(crease[e.other_vert(v).index] for e in v.link_edges) / len(v.link_edges)
    crease = c2
crease = [max(0.0, min(1.0, c * 5.5)) for c in crease]
print('nail verts', sum(1 for x in nail if x > 0.5), 'crease max', max(crease))
while bm.loops.layers.uv: bm.loops.layers.uv.remove(bm.loops.layers.uv[0])
uvl = bm.loops.layers.uv.new('detail')
for f in bm.faces:
    for l in f.loops: l[uvl].uv = (nail[l.vert.index], 1.0 - crease[l.vert.index])
bm.to_mesh(me); bm.free()
me.update()
print('ARM verts', len(me.vertices), 'polys', len(me.polygons))

# ---- names: right arm groups get R_, the left arm is the mirror with L_ ----
for g in hand.vertex_groups: g.name = 'R_' + g.name
hand.name = 'ArmR'; me.name = 'ArmR'
left = hand.copy(); left.data = me.copy(); left.name = 'ArmL'; left.data.name = 'ArmL'
bpy.context.scene.collection.objects.link(left)
for v in left.data.vertices: v.co.x = -v.co.x
left.data.flip_normals()
for g in left.vertex_groups: g.name = 'L_' + g.name[2:]

# ---- the armature ----
ad = bpy.data.armatures.new('Arms'); arm = bpy.data.objects.new('Arms', ad); bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
def mk(name, head, tail, parent):
    b = ad.edit_bones.new(name); b.head = head; b.tail = tail; b.roll = 0
    if parent: b.parent = ad.edit_bones[parent]
    b.use_connect = False; return b
for side, sx in (('R_', 1), ('L_', -1)):
    P = lambda v: Vector((v[0] * sx, v[1], v[2]))
    mk(side + 'upper_arm', P((0, Y_S, 0)), P((0, Y_E, 0)), None)
    mk(side + 'forearm', P((0, Y_E, 0)), P((0, -0.14, 0)), side + 'upper_arm')
    mk(side + 'fore_tw1', P((0, -0.14, 0)), P((0, -0.06, 0)), side + 'forearm')
    mk(side + 'fore_tw2', P((0, -0.06, 0)), P((0, 0, 0)), side + 'forearm')
    mk(side + 'wrist', P((0, 0, 0)), P((0, 0.03, 0)), side + 'forearm')
    chains = [[f + s for s in ('-metacarpal', '-phalanx-proximal', '-phalanx-intermediate', '-phalanx-distal', '-tip')] for f in FINGERS]
    chains.append(['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'])
    for ch in chains:
        par = side + 'wrist'
        for i, n in enumerate(ch):
            h = J[n]; t = J[ch[i + 1]] if i + 1 < len(ch) else h + (h - J[ch[i - 1]]).normalized() * 0.01
            mk(side + n, P(h), P(t), par); par = side + n
    # where the plug sits in the fist: this bone's +Y is the way the needle points (out of the thumb side)
    mk(side + 'grip', P((0.007, 0.075, -0.032)), P((-0.023, 0.075, -0.032)), side + 'wrist')
bpy.ops.object.mode_set(mode='OBJECT')
for o in (hand, left):
    o.parent = arm; m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm
arm['joints'] = {n: list(p) for n, p in J.items()}

# ---- the plug: a steel barrel, a collar, a long needle with three contacts round it; a ribbed rubber boot where the hose joins ----
def lathe(name, prof, seg=20):
    bm = bmesh.new(); ringsv = []
    for (y, r) in prof:
        ringsv.append([bm.verts.new((r * math.cos(i / seg * math.tau), y, r * math.sin(i / seg * math.tau))) for i in range(seg)])
    for k in range(len(ringsv) - 1):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((ringsv[k][i], ringsv[k][j], ringsv[k + 1][j], ringsv[k + 1][i]))
    for ring in (ringsv[0], ringsv[-1]):
        try: bm.faces.new(ring)
        except Exception: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new(name); bm.to_mesh(m); bm.free(); return m
def join(name, meshes):
    bm = bmesh.new()
    for m in meshes: bm.from_mesh(m)
    out = bpy.data.meshes.new(name); bm.to_mesh(out); bm.free()
    for m in meshes: bpy.data.meshes.remove(m)
    o = bpy.data.objects.new(name, out); bpy.context.scene.collection.objects.link(o)
    return o
K = 1.2
steel = [(0.124, 0.0004), (0.118, 0.0017), (0.066, 0.0024), (0.066, 0.0062 * K), (0.058, 0.0105 * K), (0.050, 0.0125 * K),
         (0.050, 0.0200 * K), (0.044, 0.0200 * K), (0.044, 0.0160 * K)]
yy = 0.044
for i in range(6):   # the barrel, grooved for grip
    steel += [(yy - 0.008, 0.0160 * K), (yy - 0.0085, 0.0140 * K), (yy - 0.0115, 0.0140 * K), (yy - 0.012, 0.0160 * K)]; yy -= 0.012
steel += [(-0.030, 0.0160 * K), (-0.030, 0.0185 * K), (-0.038, 0.0185 * K), (-0.038, 0.0110 * K)]
parts = [lathe('s0', steel, 20)]
for i in range(3):   # the contacts
    a = i / 3 * math.tau + 0.5; m = lathe('c%d' % i, [(0.084, 0.0005), (0.082, 0.0013), (0.060, 0.0013)], 6)
    for v in m.vertices: v.co.x += 0.0085 * K * math.cos(a); v.co.z += 0.0085 * K * math.sin(a)
    parts.append(m)
join('PlugSteel', parts)
rub = [(-0.038, 0.0150 * K)]
yy = -0.038
for i in range(7):
    r = (0.0150 - i * 0.0004) * K
    rub += [(yy - 0.0045, r), (yy - 0.005, r - 0.0022), (yy - 0.0075, r - 0.0022), (yy - 0.008, r - 0.0004 * K)]; yy -= 0.008
rub += [(yy - 0.004, 0.0118 * K)]
join('PlugRubber', [lathe('r0', rub, 16)])
join('PlugGlow', [lathe('g0', [(0.0503, 0.0174 * K), (0.0503, 0.0187 * K), (0.0509, 0.0187 * K), (0.0509, 0.0174 * K)], 20)])
print('plug tail y', yy - 0.004)
for o in bpy.data.objects:
    if o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = o.name.startswith('Arm')

bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('SAVED', OUT)
