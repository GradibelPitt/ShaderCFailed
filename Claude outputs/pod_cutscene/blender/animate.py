# Blender (headless): animate the pod-cutscene arms, render first-person previews, export the GLB.
#   blender -b arms.blend --python animate.py -- <outdir> [preview|export|both]
# Space: camera at the origin looking along +Y, +Z up, +X to your right (metres). Times are the cutscene's own seconds.
import bpy, math, sys, os
from mathutils import Vector, Matrix, Quaternion

OUTDIR = sys.argv[-2]; MODE = sys.argv[-1]
FPS = 30
arm = bpy.data.objects['Arms']
bpy.context.scene.render.fps = FPS; bpy.context.scene.render.fps_base = 1.0
Jc = {n: Vector(p) for n, p in arm['joints'].items()}
FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
Y_E, Y_S = -0.26, -0.56
L1, L2 = Y_E - Y_S, -Y_E
E0, S0 = Vector((0, Y_E, 0)), Vector((0, Y_S, 0))
MX = Matrix.Diagonal((-1, 1, 1, 1))
V = lambda *a: Vector(a)

def sstep(x): x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)
def T(v): return Matrix.Translation(v)
def frame3(x, y, z): return Matrix((x, y, z)).transposed().to_4x4()
def rot_about(p, axis, ang): return T(p) @ Matrix.Rotation(ang, 4, axis) @ T(-p)
def hand_rot(F, Pn):
    y = F.normalized(); z = -Pn; z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    return frame3(x, y, z)

# finger axes in the canonical rest hand
ZUP = V(0, 0, 1)
FLEX = {}
for f in FINGERS:
    d = (Jc[f + '-phalanx-intermediate'] - Jc[f + '-phalanx-proximal']).normalized()
    FLEX[f] = d.cross(ZUP).normalized()
_td = (Jc['thumb-phalanx-proximal'] - Jc['thumb-metacarpal']).normalized()
_dors = Jc['thumb-phalanx-distal'] - Jc['index-finger-phalanx-proximal']; _dors = (_dors - _td * _dors.dot(_td)).normalized()
TH_FLEX = _td.cross(_dors).normalized()

def solve(p, tw_prev):
    """One arm, in right-arm space. p: W, F, P, curl[4], spread, th(opp, curl), pole, S. Returns ({bone: skin matrix}, twist)."""
    W = p['W'].copy(); S = p['S'].copy()
    Rh = hand_rot(p['F'], p['P'])
    d = (W - S).length; mx = (L1 + L2) * 0.985
    if d > mx: S = W + (S - W).normalized() * mx; d = mx     # (the shoulder gives: you lean into it)
    n = (W - S) / d; a = (L1 * L1 - L2 * L2 + d * d) / (2 * d); h = math.sqrt(max(1e-8, L1 * L1 - a * a))
    pole = p['pole']; pp = (pole - n * pole.dot(n)).normalized()
    E = S + n * a + pp * h
    u = (E - S).normalized(); f = (W - E).normalized(); xh = u.cross(f).normalized()
    Rf = frame3(xh, f, xh.cross(f)); Ru = frame3(xh, u, xh.cross(u))
    out = {}
    out['upper_arm'] = T(S) @ Ru @ T(-S0)
    Sf = T(E) @ Rf @ T(-E0); out['forearm'] = Sf
    q = (Rf.to_3x3().inverted() @ Rh.to_3x3()).to_quaternion()
    tw = 2 * math.atan2(q.y, q.w)
    if tw_prev is None:
        while tw > math.radians(250): tw -= math.tau
        while tw < math.radians(-110): tw += math.tau
    else:
        while tw - tw_prev > math.pi: tw -= math.tau
        while tw - tw_prev < -math.pi: tw += math.tau
    out['fore_tw1'] = Sf @ Matrix.Rotation(tw * 0.5, 4, 'Y'); out['fore_tw2'] = Sf @ Matrix.Rotation(tw, 4, 'Y')
    Sh = T(W) @ Rh; out['wrist'] = Sh; out['grip'] = Sh
    curl = p['curl']; spread = p['spread']; cup = p.get('cup', 0.0)
    for k, fn in enumerate(FINGERS):
        c = curl[k]
        out[fn + '-metacarpal'] = Sh @ rot_about(Jc[fn + '-metacarpal'], V(0, 1, 0), cup * (k - 1.5) * 0.08)
        M = out[fn + '-metacarpal'] @ rot_about(Jc[fn + '-phalanx-proximal'], ZUP, spread * (1.5 - k) * 0.13) @ rot_about(Jc[fn + '-phalanx-proximal'], FLEX[fn], -c * 1.35 if c > 0 else -c * 0.5)
        out[fn + '-phalanx-proximal'] = M
        M = M @ rot_about(Jc[fn + '-phalanx-intermediate'], FLEX[fn], -max(c, -0.05) * 1.65); out[fn + '-phalanx-intermediate'] = M
        M = M @ rot_about(Jc[fn + '-phalanx-distal'], FLEX[fn], -max(c, -0.15) * 1.0); out[fn + '-phalanx-distal'] = M
        out[fn + '-tip'] = M
    opp, tc = p['th']
    M = Sh @ rot_about(Jc['thumb-metacarpal'], V(0, 1, 0), -opp * 1.0) @ rot_about(Jc['thumb-metacarpal'], TH_FLEX, -tc * 0.25); out['thumb-metacarpal'] = M
    M = M @ rot_about(Jc['thumb-phalanx-proximal'], TH_FLEX, -tc * 0.7); out['thumb-phalanx-proximal'] = M
    M = M @ rot_about(Jc['thumb-phalanx-distal'], TH_FLEX, -tc * 1.0); out['thumb-phalanx-distal'] = M
    out['thumb-tip'] = M
    return out, tw

SH = {'R': V(0.19, -0.09, -0.22), 'L': V(-0.19, -0.09, -0.22)}
DEF = dict(curl=[0.2] * 4, spread=0.3, th=(0.2, 0.2), cup=0.0, ease='s', drift=1.0)

def fill(keys, side):
    out = []; prev = dict(DEF); prev['S'] = SH[side]; prev['pole'] = V(0.6 if side == 'R' else -0.6, -0.4, -0.7)
    for k in keys:
        k = dict(prev, **k)
        if not isinstance(k['curl'], (list, tuple)): k['curl'] = [k['curl']] * 4
        k['ease'] = k.get('ease', 's') if 'ease' in k else 's'
        out.append(k); prev = dict(k); prev['ease'] = 's'
    return out
def lerp(a, b, k): return a + (b - a) * k
def sample(keys, t, side):
    if t <= keys[0]['t']: a = b = keys[0]; k = 0.0
    elif t >= keys[-1]['t']: a = b = keys[-1]; k = 0.0
    else:
        i = 0
        while keys[i + 1]['t'] < t: i += 1
        a, b = keys[i], keys[i + 1]; x = (t - a['t']) / (b['t'] - a['t']); e = b['ease']
        k = sstep(x) if e == 's' else x if e == 'lin' else 1 - (1 - x) ** 3 if e == 'out' else x ** 3 if e == 'in' else x
    p = {}
    for n in ('W', 'pole', 'S'): p[n] = a[n].lerp(b[n], k)
    if 'arc' in b: p['W'] = p['W'] + b['arc'] * math.sin(math.pi * k)
    qa = hand_rot(a['F'], a['P']).to_quaternion(); qb = hand_rot(b['F'], b['P']).to_quaternion()
    R = qa.slerp(qb, k).to_matrix(); p['F'] = R @ V(0, 1, 0); p['P'] = -(R @ V(0, 0, 1))
    p['curl'] = [lerp(a['curl'][i], b['curl'][i], k) for i in range(4)]
    p['spread'] = lerp(a['spread'], b['spread'], k); p['cup'] = lerp(a['cup'], b['cup'], k)
    p['th'] = (lerp(a['th'][0], b['th'][0], k), lerp(a['th'][1], b['th'][1], k))
    dr = lerp(a['drift'], b['drift'], k); ph = 0.0 if side == 'R' else 2.1
    p['W'] = p['W'] + V(math.sin(t * 1.3 + ph), math.sin(t * 0.9 + 1 + ph), math.sin(t * 1.1 + 2 + ph)) * 0.004 * dr
    sh = lerp(a.get('shake', 0), b.get('shake', 0), k)
    if sh: p['W'] = p['W'] + V(0.3, 1, 0.2) * (0.0035 * sh * math.sin(t * 41)); p['curl'] = [c + 0.03 * sh * math.sin(t * 33) for c in p['curl']]
    return p

# ---------------- the glass: a 0.53 m tube round you; pushed, it swings out on its hinge at your left ----------------
AX = V(0, -0.08, 0)      # the pod's axis (it stands a little behind your eyes)
HINGE = V(-0.53, -0.08, 0)
LEAN = 0.21              # for the beating on the glass you lean in: your eyes this much nearer it (the game moves the camera the same)
def on_glass(x, z, push, off=0.0, lean=0.0):
    """wrist position and palm normal for a palm on the glass at side offset x, height z (push: how far the lid has given, 0..1)"""
    y = math.sqrt(0.53 ** 2 - x * x) + AX.y
    n = V(x, y - AX.y, 0).normalized(); p = V(x, y, z)
    R = Matrix.Rotation(0.2 * push, 4, 'Z')    # (the lid's far side moves away from you)
    p = HINGE + (R @ (p - HINGE)); n = R.to_3x3() @ n
    return p - n * (0.016 + off) - V(0, lean, 0), n
def glass_pose(side, push, off=0.0, dz=0.0, lean=0.0, **kw):
    sx = 1 if side == 'R' else -1
    W, n = on_glass(sx * 0.065, -0.095 + dz, push, off, lean)
    F = V(-sx * 0.16, 0.0, 1.0); F = (F - n * F.dot(n)).normalized()
    return dict(W=W, F=F + n * kw.pop('tilt', 0.0), P=n, curl=kw.pop('curl', [-0.06, -0.08, -0.07, -0.04]), spread=kw.pop('spread', 0.75), th=kw.pop('th', (0.0, -0.15)),
                pole=V(sx * 0.8, -0.25, -0.55), drift=0.0, **kw)
def down_pose(side):     # the other arm: down at your side, out of sight
    sx = 1 if side == 'R' else -1
    return dict(W=V(sx * 0.27, 0.10, -0.62), F=V(-sx * 0.1, 0.5, 0.85), P=V(-sx * 0.3, 0.3, 0.9), curl=0.3, spread=0.4, th=(0.2, 0.2), pole=V(sx * 0.7, -0.5, -0.6), drift=0.5)

# ---------------- the takes ----------------
T0 = 6.0   # (the pull starts here in the cutscene's time)
def pull_keys():
    R = [
        dict(t=6.0, W=V(0.26, 0.16, -0.56), F=V(-0.1, 0.5, 0.85), P=V(-0.4, -0.85, 0.2), curl=0.35, spread=0.3, th=(0.25, 0.3), pole=V(0.7, -0.5, -0.6)),
        # up in front of your face: your own hand, looked at, the fingers tried
        dict(t=7.05, W=V(0.05, 0.25, -0.135), F=V(-0.22, 0.10, 1.0), P=V(-0.30, -1.0, 0.12), curl=0.22, spread=0.55, th=(0.15, 0.1), pole=V(0.75, -0.5, -0.55)),
        dict(t=7.4, W=V(0.045, 0.245, -0.13), F=V(-0.2, 0.12, 1.0), P=V(-0.26, -1.0, 0.1), curl=[0.75, 0.8, 0.85, 0.9], spread=0.2, th=(0.45, 0.6)),
        dict(t=7.75, W=V(0.05, 0.25, -0.125), F=V(-0.22, 0.10, 1.0), P=V(-0.36, -1.0, 0.12), curl=0.12, spread=0.7, th=(0.1, 0.05)),
        # round the side of your head and in behind it
        dict(t=8.05, W=V(0.215, 0.07, 0.03), F=V(-0.35, -0.45, 0.82), P=V(-0.95, 0.25, -0.1), curl=0.25, spread=0.4, th=(0.2, 0.2), pole=V(0.85, 0.35, 0.3)),
        dict(t=8.35, W=V(0.115, -0.125, 0.045), F=V(-0.95, -0.25, 0.15), P=V(-0.1, 1.0, 0.1), curl=0.3, spread=0.3, th=(0.3, 0.2), pole=V(0.8, 0.5, 0.55)),
        dict(t=8.5, W=V(0.11, -0.125, 0.045), F=V(-0.95, -0.25, 0.15), P=V(-0.1, 1.0, 0.1), curl=1.0, spread=0.0, th=(0.75, 0.65), drift=0.0),
        dict(t=9.15, W=V(0.118, -0.14, 0.052), F=V(-0.95, -0.2, 0.2), P=V(-0.1, 1.0, 0.12), curl=1.0, spread=0.0, th=(0.75, 0.65), shake=1.0, drift=0.0),
        # it comes: out past your ear, the fist carried through and up in front of you, the needle up
        dict(t=9.42, W=V(0.12, 0.27, -0.10), F=V(-0.1, 0.9, 0.35), P=V(-0.92, 0.0, -0.3), curl=1.0, spread=0.0, th=(0.75, 0.65), ease='out', arc=V(0.10, 0.0, 0.05), pole=V(0.8, -0.3, -0.5), drift=0.3),
        dict(t=9.9, W=V(0.095, 0.27, -0.105), F=V(-0.1, 0.9, 0.35), P=V(-0.92, 0.0, -0.3), curl=1.0, th=(0.75, 0.65), drift=1.0),
        # turned, to look at what was in your head
        dict(t=10.5, W=V(0.075, 0.26, -0.10), F=V(-0.2, 0.75, 0.55), P=V(-0.93, -0.08, -0.23), curl=1.0, th=(0.75, 0.65)),
        dict(t=10.95, W=V(0.08, 0.26, -0.105), F=V(-0.2, 0.75, 0.55), P=V(-0.93, -0.08, -0.23), curl=1.0, th=(0.75, 0.65)),
        # let go
        dict(t=11.3, W=V(0.10, 0.27, -0.13), F=V(-0.15, 0.75, 0.6), P=V(-0.85, -0.2, 0.3), curl=0.18, spread=0.6, th=(0.1, 0.05)),
        dict(t=12.3, **down_pose('R')),
    ]
    g0 = glass_pose('L', 0)
    L = [
        dict(t=6.0, W=V(-0.26, 0.16, -0.58), F=V(0.1, 0.5, 0.85), P=V(0.3, 0.9, 0.2), curl=0.35, spread=0.3, th=(0.25, 0.3), pole=V(-0.7, -0.5, -0.6)),
        dict(t=7.9, W=V(-0.26, 0.18, -0.56), F=V(0.1, 0.5, 0.85), P=V(0.3, 0.9, 0.2), curl=0.35),
        # the other hand finds the glass and braces on it
        dict(t=8.45, **dict(g0, curl=0.1, spread=0.5)),
        dict(t=9.15, **dict(glass_pose('L', 0, -0.004), shake=0.6)),
        dict(t=9.3, **dict(glass_pose('L', 0, 0.03, dz=-0.02, curl=0.25, spread=0.4, tilt=-0.25), ease='out')),   # knocked off it by the pull
        dict(t=9.75, **dict(g0)),
        dict(t=12.3, **dict(g0)),
    ]
    return R, L, 6.0, 12.3
def idle_keys(push):
    L = []
    for i in range(5):
        t = i * 0.75; w = math.sin(i / 4 * math.tau)
        L.append(dict(t=t, **glass_pose('L', push, lean=LEAN, off=0.0015 * w, dz=0.003 * w, curl=[-0.06 + 0.02 * w, -0.08, -0.07 + 0.02 * w, -0.04])))
    R = [dict(t=0.0, **down_pose('R')), dict(t=3.0, **down_pose('R'))]
    return R, L, 0.0, 3.0
def slap_keys(push):
    g = lambda **kw: glass_pose('L', push, lean=LEAN, **kw)
    L = [
        dict(t=0.0, **g()),
        dict(t=0.085, **dict(g(off=0.10, dz=0.03, curl=0.25, spread=0.35, th=(0.15, 0.1), tilt=-0.55), ease='out')),     # back off the glass
        dict(t=0.14, **dict(g(off=-0.004, curl=[-0.1, -0.12, -0.1, -0.07], spread=1.0, th=(0.0, -0.25)), ease='in')),   # and onto it, flat
        dict(t=0.21, **g(off=-0.007, curl=[-0.1, -0.12, -0.1, -0.07], spread=1.0)),
        dict(t=0.42, **g()),
    ]
    R = [dict(t=0.0, **down_pose('R')), dict(t=0.42, **down_pose('R'))]
    return R, L, 0.0, 0.42
def shove_keys():
    g = glass_pose('L', 1, lean=LEAN)
    L = [dict(t=0.0, **g),
         dict(t=0.22, **dict(g, W=g['W'] + V(-0.03, 0.12, 0.02), curl=0.05, spread=1.0, ease='out')),
         dict(t=0.6, **dict(g, W=g['W'] + V(-0.08, 0.08, -0.38), F=V(0, 0.9, 0.3), P=V(0, 0.3, -0.95), curl=0.3, spread=0.5, drift=0.0))]
    R = [dict(t=0.0, **down_pose('R')), dict(t=0.6, **down_pose('R'))]
    return R, L, 0.0, 0.6
TAKES = {
    'pull': pull_keys, 'idle0': lambda: idle_keys(0), 'idle1': lambda: idle_keys(1),
    'slapL0': lambda: slap_keys(0), 'slapL1': lambda: slap_keys(1), 'shove': shove_keys,
}

# ---------------- baking a take onto the bones ----------------
bones = arm.data.bones
REST = {b.name: b.matrix_local.copy() for b in bones}
PAR = {b.name: (b.parent.name if b.parent else None) for b in bones}
ORDER = [b.name for b in bones]
for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
def skin_at(R, L, t, st):
    pr = sample(R, t, 'R'); sr, st['R'] = solve(pr, st.get('R'))
    pl = sample(L, t, 'L')
    pm = dict(pl);
    for n in ('W', 'F', 'P', 'pole', 'S'): pm[n] = V(-pl[n].x, pl[n].y, pl[n].z)
    sl, st['L'] = solve(pm, st.get('L'))
    S = {'R_' + n: m for n, m in sr.items()}
    S.update({'L_' + n: MX @ m @ MX for n, m in sl.items()})
    return S
def apply(S, lastq=None):
    for n in ORDER:
        pose = S[n] @ REST[n]; par = PAR[n]
        if par: basis = (REST[par].inverted() @ REST[n]).inverted() @ (S[par] @ REST[par]).inverted() @ pose
        else: basis = REST[n].inverted() @ pose
        loc, q, sc = basis.decompose(); pb = arm.pose.bones[n]
        if lastq is not None:
            if n in lastq and lastq[n].dot(q) < 0: q.negate()
            lastq[n] = q.copy()
        pb.location = loc; pb.rotation_quaternion = q
def bake(name):
    R, L, t0, t1 = TAKES[name](); R = fill(R, 'R'); L = fill(L, 'L')
    act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act
    n = int(round((t1 - t0) * FPS)); st = {}; lastq = {}; tws = []
    for f in range(n + 1):
        t = t0 + f / FPS
        apply(skin_at(R, L, t, st), lastq); tws.append((round(t, 2), round(math.degrees(st['R'])), round(math.degrees(st['L']))))
        for nme in ORDER:
            pb = arm.pose.bones[nme]
            pb.keyframe_insert('location', frame=f); pb.keyframe_insert('rotation_quaternion', frame=f)
    print('TAKE', name, 'frames', n + 1, 'twist R/L (deg) every 0.5 s:', [x for i, x in enumerate(tws) if i % 15 == 0])
    return act, (R, L, t0, t1)

# ---------------- previews: the first-person camera, the glass, red light ----------------
def setup_preview():
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam'); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(70); cam.clip_start = 0.05; cam.clip_end = 50
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); co.rotation_euler = (math.pi / 2, 0, 0); sc.camera = co
    sc.render.resolution_x = 640; sc.render.resolution_y = 360; sc.render.film_transparent = False
    try: sc.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
        except TypeError: sc.render.engine = 'BLENDER_WORKBENCH'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.25, 0.03, 0.025, 1); bg.inputs[1].default_value = 1.0
    def mat(name, col, rough=0.5, metal=0.0, emit=None, alpha=1.0):
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 4.0
        if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
        return m
    skin = mat('skin', (0.62, 0.42, 0.34), 0.45)
    # show the nail / crease masks in the preview
    nt = skin.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    uv = nt.nodes.new('ShaderNodeUVMap'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs[0], sep.inputs[0])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (0.62, 0.42, 0.34, 1); mix.inputs[7].default_value = (0.9, 0.72, 0.68, 1)
    nt.links.new(sep.outputs[0], mix.inputs[0])
    mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'POWER'; inv.inputs[1].default_value = 2.0; nt.links.new(sep.outputs[1], inv.inputs[0])
    comb = nt.nodes.new('ShaderNodeCombineColor');
    for i in range(3): nt.links.new(inv.outputs[0], comb.inputs[i])
    nt.links.new(mix.outputs[2], mul.inputs[6]); nt.links.new(comb.outputs[0], mul.inputs[7]); nt.links.new(mul.outputs[2], b.inputs['Base Color'])
    for n in ('ArmR', 'ArmL'):
        o = bpy.data.objects[n]; o.data.materials.clear(); o.data.materials.append(skin)
    bpy.data.objects['PlugSteel'].data.materials.append(mat('steel', (0.35, 0.35, 0.37), 0.3, 1.0))
    bpy.data.objects['PlugRubber'].data.materials.append(mat('rubber', (0.02, 0.02, 0.02), 0.6))
    bpy.data.objects['PlugGlow'].data.materials.append(mat('glow', (1, 0.1, 0.05), 0.5, 0, (1, 0.08, 0.03)))
    # the glass
    import bmesh
    bm = bmesh.new(); seg = 48
    for k in range(2):
        for i in range(seg + 1):
            a = math.radians(20) + i / seg * math.radians(140)
            bm.verts.new((AX.x + 0.53 * math.cos(a), AX.y + 0.53 * math.sin(a), -0.9 + 1.8 * k))
    bm.verts.ensure_lookup_table()
    for i in range(seg): bm.faces.new((bm.verts[i], bm.verts[i + 1], bm.verts[seg + 2 + i], bm.verts[seg + 1 + i]))
    gm = bpy.data.meshes.new('glass'); bm.to_mesh(gm); bm.free()
    go = bpy.data.objects.new('GlassPreview', gm); sc.collection.objects.link(go); gm.materials.append(mat('glass', (0.6, 0.05, 0.04), 0.2, 0, None, 0.35))
    piv = bpy.data.objects.new('LidPreview', None); sc.collection.objects.link(piv); piv.location = HINGE; go.parent = piv; go.location = -HINGE
    for loc, e, col in (((0.0, 0.9, 0.1), 60, (1, 0.25, 0.2)), ((0.3, -0.1, 0.5), 12, (1, 0.5, 0.45)), ((-0.4, 0.2, -0.5), 10, (1, 0.3, 0.25))):
        ld = bpy.data.lights.new('l', 'POINT'); ld.energy = e; ld.color = col; ld.shadow_soft_size = 0.3
        lo = bpy.data.objects.new('l', ld); sc.collection.objects.link(lo); lo.location = loc
    return piv
def plug_to(S):
    """put the plug in the right fist (S: the skin matrices now), or at the back of your head (S None)"""
    if S is None: M = T(V(0.01, -0.13, 0.10)) @ Matrix.Rotation(-0.5, 4, 'X')
    else:
        g = S['R_grip'] @ REST['R_grip']; M = g     # the bone's +Y is the needle's way; the plug's needle is its own +Y
    for n in ('PlugSteel', 'PlugRubber', 'PlugGlow'): bpy.data.objects[n].matrix_world = M
def sheet(paths, out, cols):
    import numpy as np
    ims = [bpy.data.images.load(p) for p in paths]; w, h = ims[0].size
    rows = (len(ims) + cols - 1) // cols; big = np.zeros((rows * h, cols * w, 4), dtype=np.float32); big[..., 3] = 1
    for i, im in enumerate(ims):
        a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4); r, c = divmod(i, cols)
        big[(rows - 1 - r) * h:(rows - r) * h, c * w:(c + 1) * w] = a
    o = bpy.data.images.new('sheet', cols * w, rows * h); o.pixels = big.ravel(); o.filepath_raw = out; o.file_format = 'JPEG'; o.save()
    for im in ims: bpy.data.images.remove(im)
def preview(name, times, cols=4, push=0.0, tag=''):
    R, L, t0, t1 = TAKES[name](); R = fill(R, 'R'); L = fill(L, 'L'); st = {}
    paths = []; sc = bpy.context.scene
    piv = bpy.data.objects['LidPreview']; piv.rotation_euler = (0, 0, 0.2 * push)
    arm.animation_data_clear()
    # (run the twist forward from the start so it is the one the bake gets)
    tt = t0; done = {}
    allf = sorted(set(int(round((t - t0) * FPS)) for t in times))
    for f in range(allf[-1] + 1):
        t = t0 + f / FPS; S = skin_at(R, L, t, st)
        if f in allf:
            apply(S); plug_to(S if (name != 'pull' or t >= 8.5) and name == 'pull' and t < 11.05 else None)
            if name != 'pull' or t >= 11.05:
                for n in ('PlugSteel', 'PlugRubber', 'PlugGlow'): bpy.data.objects[n].matrix_world = T(V(0, 0, -5))
            p = os.path.join(OUTDIR, 'pv_%s%s_%03d.png' % (name, tag, f)); sc.render.filepath = p; bpy.ops.render.render(write_still=True); paths.append(p)
    sheet(paths, os.path.join(OUTDIR, 'sheet_%s%s.jpg' % (name, tag)), cols)
    for p in paths: os.remove(p)

if MODE in ('preview', 'both'):
    setup_preview()
    which = os.environ.get('PV', 'pull,idle0,slapR0,slapL1,shove').split(',')
    if os.environ.get('RES'): bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = [int(v) for v in os.environ['RES'].split('x')]
    if os.environ.get('PVT'): preview(which[0], [float(v) for v in os.environ['PVT'].split(',')], int(os.environ.get('COLS', 2)), push=float(os.environ.get('PUSH', 0)), tag='_x'); which = []
    if 'pull' in which: preview('pull', [6.6, 7.05, 7.4, 7.75, 7.9, 8.05, 8.2, 8.35, 8.5, 9.15, 9.25, 9.33, 9.42, 9.9, 10.5, 11.0, 11.3, 11.7, 12.0, 12.3], 5)
    lean_cam = lambda on: setattr(bpy.data.objects['cam'], 'location', (0, 0, 0)) or setattr(bpy.data.objects['LidPreview'], 'location', HINGE - V(0, LEAN if on else 0, 0))
    lean_cam(True)
    if 'idle0' in which: preview('idle0', [0.0, 1.5], 2)
    if 'slapL0' in which: preview('slapL0', [0.0, 0.04, 0.085, 0.11, 0.14, 0.21, 0.3, 0.42], 4)
    if 'slapL1' in which: preview('slapL1', [0.0, 0.04, 0.085, 0.11, 0.14, 0.21, 0.3, 0.42], 4, push=1.0)
    if 'shove' in which: preview('shove', [0.0, 0.1, 0.22, 0.4], 4, push=1.0)

if MODE in ('export', 'both'):
    for n in ('GlassPreview', 'LidPreview', 'cam'):
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    for o in list(bpy.data.objects):
        if o.type == 'LIGHT': bpy.data.objects.remove(o)
    for n in ('PlugSteel', 'PlugRubber', 'PlugGlow'): bpy.data.objects[n].matrix_world = Matrix.Identity(4)
    for o in bpy.data.objects:
        if o.type == 'MESH': o.data.materials.clear()
    arm.animation_data_clear(); arm.animation_data_create()
    for name in TAKES:
        act, _ = bake(name)
        arm.animation_data.action = None
        tr = arm.animation_data.nla_tracks.new(); tr.name = name
        st = tr.strips.new(name, 0, act); st.name = name
    for pb in arm.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUTDIR, 'arms_animated.blend'))
    out = os.path.join(OUTDIR, 'pod_arms.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_frame_range=False, export_skins=True, export_yup=True, export_apply=False, export_materials='NONE',
                              export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True, export_anim_single_armature=True,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_morph=False, export_cameras=False, export_lights=False,
                              export_all_influences=False, export_def_bones=False)
    print('EXPORTED', out, os.path.getsize(out))
