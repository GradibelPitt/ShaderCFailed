import bpy, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
for o in bpy.data.objects:
    print('OBJ', o.name, o.type, o.parent.name if o.parent else None, tuple(round(v,4) for v in o.location), tuple(round(v,3) for v in o.rotation_euler), tuple(o.scale))
    if o.type=='MESH':
        m=o.data; print('  verts',len(m.vertices),'polys',len(m.polygons),'uv',len(m.uv_layers),'vg',len(o.vertex_groups))
        ws=[o.matrix_world@v.co for v in m.vertices]
        print('  min',[round(min(w[i] for w in ws),4) for i in range(3)],'max',[round(max(w[i] for w in ws),4) for i in range(3)])
    if o.type=='ARMATURE':
        for b in o.data.bones:
            print('  BONE',b.name,b.parent.name if b.parent else None,[round(v,4) for v in (o.matrix_world@b.head_local)],[round(v,4) for v in (o.matrix_world@b.tail_local)])
