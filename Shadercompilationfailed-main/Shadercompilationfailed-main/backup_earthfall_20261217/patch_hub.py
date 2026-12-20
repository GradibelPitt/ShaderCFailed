import sys
p=sys.argv[1]; s=open(p,encoding='utf-8',newline='').read()
assert 'WK.t' not in s
def rep(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:60])
    s=s.replace(a,b)
# 1 no walking while lying there
rep("  if(HB.menu){P.yaw-=dt*0.022;P.pitch=0.05;return;} // the main menu: no walking, the view turns slowly over the grass (js/menu.js)\n",
    "  if(HB.menu){P.yaw-=dt*0.022;P.pitch=0.05;return;} // the main menu: no walking, the view turns slowly over the grass (js/menu.js)\n"
    "  if(WK.t>=0&&WK.t<WK_FREE){P.vx=P.vz=P.av=0;return;} // waking on the grass (hub.html#wake): lying there, then getting up, before you can walk\n")
# 2 its clock
rep("function tickHub(dt){\n","function tickHub(dt){\n  if(WK.t>=0)wakeTick(dt);\n")
# 3 the view
rep("function cameraHub(){const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(P.pitch),sp=Math.sin(P.pitch);\n  return {eye:[HB.x,HB.y+eyeH(),HB.z],F:[fx*cp,sp,fz*cp],U:[-fx*sp,cp,-fz*sp],g:1};}\n",
    "function cameraHub(){const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(P.pitch),sp=Math.sin(P.pitch);\n"
    "  if(WK.t>=0)return wakeCam();\n"
    "  return {eye:[HB.x,HB.y+eyeH(),HB.z],F:[fx*cp,sp,fz*cp],U:[-fx*sp,cp,-fz*sp],g:1};}\n"
    "/* ---------- waking on the grass ---------- */\n"
    "// Only when the page is opened as hub.html#wake (the end of js/earthfall.js: the pod is hit, black). Out of the black the eyes open, shut\n"
    "// and open again: you are lying on your back in the grass, looking up at the sky, head a little to one side. Then you get up, and it is\n"
    "// the hall as always. Opened any other way, none of this runs (WK.t stays -1).\n"
    "const WK={t:location.hash==='#wake'?0:-1,lid:null},WK_UP=4.2,WK_LEN=3.2,WK_FREE=6.4;\n"
    "if(WK.t>=0){WK.lid=document.createElement('div');WK.lid.style.cssText='position:fixed;inset:0;background:#000;z-index:9;pointer-events:none';document.body.appendChild(WK.lid);}\n"
    "function wakeTick(dt){\n"
    "  if(G.mode!=='hub'||HB.menu){wakeEnd();return;}\n"
    "  if(HB.title>=0||(window.SCF_LOADING&&SCF_LOADING.active))return; // the eyes stay shut until the hall is there (and, the first time, until the name has been and gone)\n"
    "  if(WK.t===0){try{history.replaceState(null,'',location.pathname);}catch(e){}}\n"
    "  G.fade=0;WK.t+=dt;const t=WK.t,st=(a,b)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};\n"
    "  if(WK.lid)WK.lid.style.opacity=String(t<2.0?1-0.78*st(0.6,2.0):t<2.5?0.22+0.72*st(2.0,2.5):0.94*(1-st(2.5,3.7)));\n"
    "  if(t>=WK_UP+WK_LEN)wakeEnd();\n"
    "}\n"
    "function wakeEnd(){WK.t=-1;if(WK.lid){WK.lid.remove();WK.lid=null;}}\n"
    "function wakeCam(){\n"
    "  const u=clamp((WK.t-WK_UP)/WK_LEN,0,1),k=u*u*(3-2*u),pt=clamp(P.pitch+(0.85+0.015*Math.sin(WK.t*1.3))*(1-k),-1.5,1.5),rl=0.42*(1-k);\n"
    "  const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(pt),sp=Math.sin(pt),F=[fx*cp,sp,fz*cp],U0=[-fx*sp,cp,-fz*sp],R=cross(F,U0),c=Math.cos(rl),s=Math.sin(rl);\n"
    "  return {eye:[HB.x,HB.y+0.24+(eyeH()-0.24)*k,HB.z],F,U:[U0[0]*c+R[0]*s,U0[1]*c+R[1]*s,U0[2]*c+R[2]*s],g:1};}\n")
open(p,'w',encoding='utf-8',newline='').write(s)
print('patched',p)
