# Bakes one falling stream with Mantaflow and turns it into a looping VAT-style grid (js/poolflood.js plays it).
# blender -b --python bake_stream.py -- <outdir> <name> <W> <L> <res> <v0> <inR> <box|cyl> <seconds> <NR> <NS>
import sys, os, math, random, time, tempfile, json
import bpy
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:]
outd, name = A[0], A[1]; W, L = float(A[2]), float(A[3]); res = int(A[4]); v0, inR = float(A[5]), float(A[6]); shape = A[7]; secs = float(A[8]); NR, NS = int(A[9]), int(A[10])
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vatsample import sample, loop, write
log = open(os.path.join(outd, name + '.log'), 'w')
def say(*a): print(*a, file=log, flush=True); print(*a, flush=True)
FPS = 30; NF = int(secs * FPS)
cache = os.path.join(tempfile.gettempdir(), 'scf_fluid_' + name)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = FPS; sc.frame_start = 1; sc.frame_end = NF
TOP = 0.15
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, (TOP - L) / 2 - 0.1)); dom = bpy.context.object; dom.scale = (W, W, L + TOP + 0.2); dom.name = 'Domain'
bpy.ops.object.transform_apply(scale=True)
m = dom.modifiers.new('Fluid', 'FLUID'); m.fluid_type = 'DOMAIN'; d = m.domain_settings
d.domain_type = 'LIQUID'; d.resolution_max = res; d.cache_directory = cache; d.cache_type = 'ALL'
d.cache_frame_start = 1; d.cache_frame_end = NF; d.use_mesh = True
d.timesteps_max = 20; d.timesteps_min = 1; d.cfl_condition = 3.0
for b in ('front', 'back', 'right', 'left', 'top', 'bottom'): setattr(d, 'use_collision_border_' + b, False)
if shape == 'box':
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.03)); f = bpy.context.object; f.scale = (2 * inR, 2 * inR, 0.08); bpy.ops.object.transform_apply(scale=True)
else:
    bpy.ops.mesh.primitive_cylinder_add(radius=inR, depth=0.06, vertices=24, location=(0, 0, 0.03)); f = bpy.context.object
fm = f.modifiers.new('Fluid', 'FLUID'); fm.fluid_type = 'FLOW'; fs = fm.flow_settings
fs.flow_type = 'LIQUID'; fs.flow_behavior = 'INFLOW'; fs.flow_source = 'MESH'; fs.use_initial_velocity = True; fs.subframes = 2
rng = random.Random(sum(map(ord, name))); ph = [rng.random() * 6.28 for _ in range(8)]
for fr in range(1, NF + 2, 2):
    t = fr / FPS
    vz = -v0 * (1 + 0.25 * math.sin(t * 7.3 + ph[0]) + 0.15 * math.sin(t * 17.1 + ph[1]) + 0.1 * math.sin(t * 29 + ph[6]))
    vx = v0 * (0.08 * math.sin(t * 3.1 + ph[2]) + 0.05 * math.sin(t * 11.7 + ph[3]))
    vy = v0 * (0.08 * math.sin(t * 2.7 + ph[4]) + 0.05 * math.sin(t * 13.3 + ph[5]))
    fs.velocity_coord = (vx, vy, vz); fs.keyframe_insert('velocity_coord', frame=fr)
bpy.context.view_layer.objects.active = dom; dom.select_set(True)
say('blender', bpy.app.version_string, 'res', res, 'frames', NF, 'cache', cache)
t0 = time.time()
with bpy.context.temp_override(object=dom, active_object=dom, selected_objects=[dom]):
    r = bpy.ops.fluid.bake_all()
say('baked', r, round(time.time() - t0), 's')
Rs = np.zeros((NF, NR, NS), np.float32); Cs = np.zeros((NF, NR, 2), np.float32)
for fr in range(1, NF + 1):
    sc.frame_set(fr); dg = bpy.context.evaluated_depsgraph_get(); ev = dom.evaluated_get(dg); me = ev.to_mesh()
    n = len(me.vertices); v = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    me.calc_loop_triangles(); nt = len(me.loop_triangles); tt = np.zeros(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tt)
    mw = np.array(ev.matrix_world, np.float32); v = v @ mw[:3, :3].T + mw[:3, 3]
    Rs[fr - 1], Cs[fr - 1], has = sample(v, tt.reshape(-1, 3), L, NR, NS)
    ev.to_mesh_clear()
    if fr % 30 == 0: say('frame', fr, 'verts', n, 'rings with water', int(has.sum()), 'rmax', float(Rs[fr - 1].max()))
np.savez_compressed(os.path.join(outd, name + '_raw.npz'), R=Rs, C=Cs)
a, Lf, K = int(3.0 * FPS), int(4.0 * FPS), int(0.8 * FPS)
R, C = loop(Rs, Cs, a, Lf, K)
meta = write(os.path.join(outd, name), R, C, dict(L=L, fps=FPS, inR=inR, v0=v0, res=res))
say('wrote', json.dumps(meta), 'total', round(time.time() - t0), 's')
log.close()
