import sys
p=sys.argv[1]; s=open(p,encoding='utf-8').read()
def rep(o,n):
    global s
    c=s.count(o); assert c==1,(c,o[:70]); s=s.replace(o,n)
rep("L.g.position.copy(C.H).add(new V3(0, drop * drop * 7 + Math.sin(t * 2.3) * 0.04, 0));", "L.g.position.copy(C.H).add(new V3(0, drop * drop * 3.2 + Math.sin(t * 2.3) * 0.04, 0));")
rep("const cam = C.H.clone().addScaledVector(C.dir, lerp(1.7, 0.95, ease(u))).add(new V3(0, -0.24, 0)).addScaledVector(side, 0.14);", "const cam = C.H.clone().addScaledVector(C.dir, lerp(2.7, 1.75, ease(u))).add(new V3(0, -0.18 + drop * 0.6, 0)).addScaledVector(side, 0.2);")
rep("L.halo.scale.setScalar(0.6 + ch * ch * 3.4); L.halo.material.opacity = 0.6 + ch * 1.4;", "L.halo.scale.setScalar(0.6 + ch * ch * 1.5); L.halo.material.opacity = 0.6 + ch * 0.9;")
rep("L.g.localToWorld(new V3(0, -0.02, -0.3)), lerp(46, 36, ease(u)));", "L.g.localToWorld(new V3(0, 0, -0.1)), lerp(42, 33, ease(u)));")
open(p,'w',encoding='utf-8',newline='').write(s); print('ok')
