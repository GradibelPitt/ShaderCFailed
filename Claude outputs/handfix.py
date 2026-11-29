import sys
p=sys.argv[1]; s=open(p,encoding='utf-8').read()
if 'hand-wrist-fade' in s: print('already'); sys.exit(0)
a=s.index("  // forearms from the wrists, and what covers the seams")
b=s.index("  return { group, gR, gL, right: R, left: L, skin };")
s=s[:a]+"""  // No arms: just the two hands on the gun, kept close to it. Each fades out at its own wrist (dithered alpha, so nothing to sort), so
  // no stump and no sleeve shows where the hand ends.
  const fadeSkin = (w) => {
    const m = skin.clone(); m.alphaHash = true;
    const W = w.p.clone(), B = new V3(0, 0, 1).applyQuaternion(w.q).normalize();   // the wrist, and the way back from it (away from the fingers)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uW = { value: W }; sh.uniforms.uB = { value: B };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\\nvGP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\\nvarying vec3 vGP; uniform vec3 uW, uB;')
        .replace('#include <alphahash_fragment>', 'diffuseColor.a *= 1.0 - smoothstep(-0.014, 0.01, dot(vGP - uW, uB));\\n#include <alphahash_fragment>');
    };
    m.customProgramCacheKey = () => 'hand-wrist-fade'; return m;
  };
  meshR.material = fadeSkin(R.want.wrist); meshL.material = fadeSkin(L.want.wrist);
"""+s[b:]
o="The forearms are added, the seams at the wrists\n// covered by a hospital ID band (left) and the tape over an IV site (right)."
if s.count(o)==1: s=s.replace(o,"No forearms: each hand fades out at its wrist\n// (only the hands holding the gun are shown).")
else: print('note: header comment not found')
open(p,'w',encoding='utf-8',newline='').write(s); print('ok')
