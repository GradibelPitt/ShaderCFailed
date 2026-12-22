// The hall of the white screen: where the stair void lets you out once every question has been answered.
// Grass to the horizon under a wide sky, the way an old desktop picture looked, and behind you one very large white screen standing in it.
// On the screen, three places to go back to, and below them every place found since (SCF_SAVE visited). Aim at one (or point at it, when the pointer is free) and click.
// The field has no edge: walk away from the screen in any direction and, once it is lost in the haze behind you, it is ahead of you again.
// Everything here is one full-screen shader (FS_HUB, below, kept in this file with the scene it belongs to): no geometry at all.
// The first time you arrive, the name of the game is shown before the field is (see "the name of the game", below),
// and the first time you then look at the screen, a line says the level select is open ("level select unlocked").
'use strict';
/* ---------- after Earthfall ---------- */
// (user 2026-12-18) Once the Earthfall cutscene has played in this save, and until THE KERNEL is beaten (window.SCF_RUIN, js/save.js), the
// hall is what the fight's hall plane shows (js/bossplane_hub.js): the sky red, a crack across it with the red lamps behind, the grass
// dead and dark; burning pieces come down the sky; and near where you woke lies the ejection pod, broken open and burning, in the scorched
// furrow it dug, smoke going up from it. All of it is drawn by FS_HUB under #if RUIN (compiled in only then); nothing else about the hall
// changes: the screen and its lines work as always. hub.html?red shows it without the save, ?nored never; hub.html#wake always.
const HUB_RUIN=location.hash==='#wake'||!!(window.SCF_RUIN&&window.SCF_RUIN());
// the wreck: where it lies on the grass, which way its nose points (a, from +z toward +x), nose down (pt), rolled over (rl), sunk in (up = its middle above the ground)
const WRK=(()=>{const x=2.7,z=18.6,a=-1.25,pt=0.33,rl=0.72,up=0.40,s=Math.sin(a),c=Math.cos(a),zL=[-s,-c],xL=[zL[1],-zL[0]];
  const cr=Math.cos(rl),sr=Math.sin(rl),cp=Math.cos(pt),sp=Math.sin(pt);
  const toW=(q)=>{const x1=cr*q[0]+sr*q[1],y1=-sr*q[0]+cr*q[1],y2=cp*y1+sp*q[2],z2=-sp*y1+cp*q[2];return [x+xL[0]*x1+zL[0]*z2,y2+up,z+xL[1]*x1+zL[1]*z2];};
  const gW=(g)=>[x+xL[0]*g[0]+zL[0]*g[2],g[1],z+xL[1]*g[0]+zL[1]*g[2]];
  return {x,z,r:2.0,up,xL,zL,cr,sr,cp,sp,f1:toW([0.25,0.55,-0.45]),f2:toW([0.0,0.15,1.95]),f3:gW([1.9,0.06,1.2])};})();
const glf=(n)=>{const t=(+n).toFixed(5);return t.indexOf('.')<0?t+'.0':t;},glv=(a)=>'vec'+a.length+'('+a.map(glf).join(',')+')';
/* ---------- measures ---------- */
const HP=384;               // the field repeats every HP metres; a screen stands at every crossing of that grid and only the nearest is ever seen
const SW=8,SH=9,ST=0.2;     // the screen: half its width, its height, half its thickness. It stands on the grass at the origin and faces +z.
const HUB_Z=12;             // you arrive this far in front of it, with your back to it
const LADDER_MID=0;         // "the very middle of the ladder", in metres above the chamber floor: the landing is 16 m up, the water 16 m down
// the lines on the screen, top to bottom, and where each sends you. The first three are always there.
// The ones after join the screen once this save has been to that place (each place adds itself to SCF_SAVE visited when you get there).
// A new place: add a line to HUB_LATER, mark it visited when it starts, and give hubGo a way there.
const HUB_BASE=[{label:'POOL',go:'pool'},{label:'CHECKERED ROOM',go:'room'},{label:'LADDER',go:'ladder'}];
const HUB_LATER=[{label:'BOUNCE HOUSE',go:'bounce'},{label:'STORE',go:'store'},{label:'CINEMA',go:'cinema',need:'store'},{label:'RIVER',go:'river'},{label:'MOON STATION',go:'moon'},{label:'MIRROR POOL',go:'mirror'}];
const ROW_U0=0.07,ROW_U1=0.93;
let HUB_ROWS=[],ROW_H=0.20;
const HUB_VIS=5; // at most this many lines on the screen at once
// where each line is drawn (as a fraction of the screen's height, from the top): three lines sit where they always have; more lines close up
function hubRows(){
  const v=(window.SCF_SAVE&&Array.isArray(SCF_SAVE.get('visited')))?SCF_SAVE.get('visited'):[];
  const all=!!(window.SCF_SAVE&&SCF_SAVE.get('allLevels')); // Admin settings: every level unlocked for this save
  const rows=HUB_BASE.concat(HUB_LATER.filter(r=>all||v.includes(r.need||r.go))).map(r=>Object.assign({},r));
  // the hub's breach (STAIRS.EXE, js/save.js SCF_BREACH): one more line, grey, that nothing happens on. Never explained.
  try{if(window.SCF_BREACH&&SCF_BREACH.has('hub'))rows.push({label:'BLACK TOWER',dead:true});}catch(e){}
  const n=rows.length,m=Math.min(n,HUB_VIS),gap=Math.min(0.26,0.84/m);
  // more lines than fit: HUB_VIS at a time, and the mouse wheel (aimed at the screen) scrolls the rest into view
  const top=hubRows.top=Math.max(0,Math.min(hubRows.top||0,n-m));
  rows.forEach((r,i)=>{r.y=0.5+(i-top-(m-1)/2)*gap;r.off=i<top||i>=top+m;});ROW_H=gap*0.77;HUB_ROWS=rows;hubRows.more=[top>0,top+m<n];if(hubRows.ready)HB.dirty=true;
}
const HB={x:0,z:HUB_Z,y:0,vy:0,title:-1,hover:-1,pick:-1,pt:0,gone:false,dirty:true,blink:0,step:0,tf:0.7,asp:1.78,mouse:null,down:null,tap:null,prog:null,tex:null,cv:null,wind:null,cur:'',pcOn:0,fl:-1};
hubRows();hubRows.ready=true;
// The cord of the computer behind the screen (js/hubpc.js): out of its back, along the foot of the screen, round the left-hand edge (the sunny side) and out
// into the grass in front, where its plug lies: from the front it is all there is to see of a computer with no power. A smooth line through a
// few knots (x, z), handed to the shader as short straight pieces.
const CORD=(()=>{const K=[[-0.45,-0.80],[-1.6,-0.62],[-3.4,-0.95],[-5.4,-0.55],[-7.3,-0.85],[-8.45,-0.45],[-8.85,0.40],[-8.35,1.20],[-7.2,1.55],[-6.2,2.20],[-6.15,3.15],[-6.9,3.80],[-6.7,4.75],[-5.4,5.20],[-4.2,5.85],[-3.2,5.45]],o=[];
  for(let i=0;i<K.length-1;i++){const a=K[Math.max(0,i-1)],b=K[i],c=K[i+1],d=K[Math.min(K.length-1,i+2)];
    for(let j=0;j<3;j++){const t=j/3;o.push([0,1].map(k=>0.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)));}}
  o.push(K[K.length-1]);return o;})();
const HUB_TINT=[1.0,0.995,0.94]; // printed a little warm, like an old photograph of a desktop picture

/* ---------- the picture ---------- */
const FS_HUB=`#version 300 es
precision highp float;
#define RUIN ${HUB_RUIN?1:0}
in vec3 vDir;out vec4 o;
uniform vec3 uEye;uniform float uTime;uniform sampler2D uScr;
uniform float uPC;                                   // the computer behind the screen: 0 no power .. 1 on
uniform float uFl;                                   // the screen's flicker as you get up (wakeFlash): below 0 darker, above 0 a surge of light
const vec3 CRT=vec3(0.30,1.0,0.85);                  // the colour of that computer's light
const vec2 CORD[${CORD.length}]=vec2[${CORD.length}](${CORD.map(glv).join(',')});
uniform float uGBox;uniform float uGMag;uniform float uGSky; // story glitch (js/glitch.js): the field turns to bare grey model out to uGBox metres
const vec3 SUN=vec3(-0.699,0.619,-0.359);          // over your right shoulder as you arrive: the grass ahead is all in the light, the screen's shadow lies off to one side
const vec3 BOX=vec3(${SW}.0,${SH/2},${ST});
const float GH=0.17;                                 // how tall the grass stands
const vec3 G0=vec3(0.035,0.125,0.020),G1=vec3(0.130,0.350,0.055),G2=vec3(0.350,0.570,0.120);
const vec3 HAZE=vec3(0.60,0.80,0.66);
const float BAYER[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
vec3 finalize(vec3 c){ivec2 i=ivec2(gl_FragCoord.xy)&3;float b=(BAYER[i.y*4+i.x]+0.5)/16.0;
  vec3 q=floor(sqrt(clamp(c,0.0,1.0))*31.0+b)/31.0;return q*q;}
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// value noise that comes round again every "per" cells: the field repeats every ${HP} m and nothing in it may show the seam
float vn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);vec2 a=mod(i,per),b=mod(i+1.0,per);
  return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
float fbm(vec2 p,float per){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vn(p,per);p=p*2.0+vec2(17.0,9.0);per*=2.0;a*=0.5;}return s;}
// one bank of cumulus: lit from above and from the sun's side, grey underneath
vec4 bank(vec2 uv,float per,float thr,float side){
  if(thr>0.97)return vec4(0.0);                      // fbm never gets that high: no cloud up here
  float d=fbm(uv,per),cov=smoothstep(thr,thr+0.055,d);
  if(cov<=0.0)return vec4(0.0);                      // open sky between the clouds: nothing to light
  float d2=fbm(uv+vec2(side*0.09,0.12),per);
  float lit=clamp(0.74-(d2-d)*6.5-0.22*smoothstep(thr+0.10,thr+0.30,d),0.0,1.0);
  return vec4(mix(vec3(0.50,0.61,0.67),vec3(0.99,0.965,0.87),lit),cov);
}
#if RUIN
// ---- after Earthfall (see the top of this file): the red sky and its crack, as in js/bossplane_hub.js; the pod's wreck, its fire and its smoke
const vec3 CD=vec3(0.24221,0.62282,0.74393),CA=vec3(0.87240,-0.47534,0.11392),CB=vec3(0.42457,0.62141,-0.65848); // the crack: its middle in the sky, the way it runs, and across it
const float CR=0.60;                                 // how far open it stands
const vec3 WR=vec3(${glf(WRK.x)},0.0,${glf(WRK.z)});            // the wreck: where it lies
const vec2 WX2=${glv(WRK.xL)},WZ2=${glv(WRK.zL)};   // its own right and its own back (the nose points along -z of its own), on the ground
const vec2 PCS=${glv([WRK.cp,WRK.sp])},RCS=${glv([WRK.cr,WRK.sr])};
const vec3 F1=${glv(WRK.f1)},F2=${glv(WRK.f2)},F3=${glv(WRK.f3)};   // where it burns: the hole torn in it, the motor, a plate thrown off
const vec2 WIND=vec2(0.83,0.56);
const vec3 AX=vec3(0.25293,0.95231,0.17065);        // the way the smoke goes up: leaning with the wind
float gGlow=0.0;
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1.0,0.0,0.0)),f.x),mix(h3(i+vec3(0.0,1.0,0.0)),h3(i+vec3(1.0,1.0,0.0)),f.x),f.y),
             mix(mix(h3(i+vec3(0.0,0.0,1.0)),h3(i+vec3(1.0,0.0,1.0)),f.x),mix(h3(i+vec3(0.0,1.0,1.0)),h3(i+vec3(1.0,1.0,1.0)),f.x),f.y),f.z);}
vec2 rot(vec2 v,vec2 cs){return vec2(cs.x*v.x-cs.y*v.y,cs.y*v.x+cs.x*v.y);}
float sdb(vec3 p,vec3 b){vec3 d=abs(p)-b;return length(max(d,0.0))+min(max(d.x,max(d.y,d.z)),0.0);}
float flick(){return 0.80+0.20*sin(uTime*13.0)*sin(uTime*7.7+1.3);}
// a line with corners in it: straight between knots, each knot thrown off the line by its own amount
float zig(float u,float f,float seed){float x=u*f,i=floor(x);return mix(h1(vec2(i,seed)),h1(vec2(i+1.0,seed)),fract(x))-0.5;}
// the crack: x how deep inside it (0 outside .. 1 well in), y the glow of its edge, z hairline cracks round it
vec3 crack(vec3 rd){
  float w=dot(rd,CD);if(w<0.15)return vec3(0.0);
  float u=dot(rd,CA)/w,v=dot(rd,CB)/w,L=0.16+0.95*CR,best=1e3;
  {float z=zig(u,7.0,3.0)*0.20+zig(u,23.0,5.0)*0.045,k=clamp(1.0-(u*u)/(L*L),0.0,1.0);
    float wd=(0.012+0.085*CR)*pow(k,0.7)*(0.75+0.5*h1(vec2(floor(u*23.0),9.0)));
    if(abs(u)<L)best=min(best,abs(v-z)-wd);}
  for(int k=0;k<5;k++){float fk=float(k),u0=(h1(vec2(fk,11.0))-0.5)*1.5*L,grown=clamp((CR-0.12-0.13*fk)/0.35,0.0,1.0);if(grown<=0.0)continue;
    float z0=zig(u0,7.0,3.0)*0.20+zig(u0,23.0,5.0)*0.045,a=(h1(vec2(fk,17.0))<0.5?1.0:-1.0)*(0.7+0.7*h1(vec2(fk,23.0)));
    vec2 d=vec2(cos(a),sin(a))*vec2(u0<0.0?-1.0:1.0,1.0),q=vec2(u-u0,v-z0);float s=dot(q,d),n=dot(q,vec2(-d.y,d.x)),bl=(0.18+0.30*h1(vec2(fk,29.0)))*grown;
    if(s>0.0&&s<bl){float zz=zig(s,19.0,31.0+fk)*0.05*smoothstep(0.0,0.05,s),wd=(0.004+0.022*CR)*(1.0-s/bl);best=min(best,abs(n-zz)-wd);}}
  float inside=smoothstep(0.0,-0.010,best),edge=exp(-abs(best)/0.007)+0.10*exp(-max(best,0.0)/0.07);
  float nr=exp(-max(best,0.0)/(0.10+0.35*CR))*smoothstep(0.05,0.4,CR);
  vec2 hp=vec2(u,v)*9.0;float ridge=abs(vn(hp,64.0)+0.5*vn(hp*2.3+7.0,64.0)-0.75);
  float hair=smoothstep(0.022,0.004,ridge)*nr*(1.0-inside);
  return vec3(inside,edge,hair);
}
// burning pieces coming down the sky, each on its own slow path, one after another
vec3 fallers(vec3 rd){vec3 s=vec3(0.0);
  for(int i=0;i<4;i++){float fi=float(i),per=9.0+5.0*h1(vec2(fi,1.0)),tt=uTime/per+h1(vec2(fi,2.0)),k=fract(tt),cy=floor(tt);
    float a0=6.2832*h1(vec2(fi+0.5,cy)),e0=0.45+0.6*h1(vec2(cy,fi+7.0)),a1=a0+0.9*(h1(vec2(fi+3.0,cy))-0.5);
    vec3 A=vec3(sin(a0)*cos(e0),sin(e0),cos(a0)*cos(e0)),B=vec3(sin(a1)*0.995,0.10,cos(a1)*0.995);
    vec3 H=normalize(mix(A,B,k)),T=normalize(A-H*dot(A,H)),p=rd-H;
    float al=dot(p,T),pe=length(p-T*al),len=0.10+0.10*h1(vec2(cy,fi));
    float tail=step(0.0,al)*(1.0-smoothstep(0.0,len,al)),en=smoothstep(0.0,0.08,k)*(1.0-smoothstep(0.75,1.0,k));
    s+=(vec3(1.0,0.45,0.15)*exp(-pe/0.0022)*tail*tail*1.6+vec3(1.0,0.80,0.55)*exp(-length(p)/0.006)*2.0)*en;}
  return s;}
vec3 skyR(vec3 rd){
  float y=max(rd.y,0.0),sd=max(dot(rd,SUN),0.0);
  vec3 col=mix(vec3(0.62,0.10,0.05),vec3(0.11,0.004,0.012),1.0-exp(-y*2.2));
  col+=vec3(0.9,0.12,0.05)*(0.18*pow(sd,6.0)+0.40*pow(sd,48.0)+2.0*pow(sd,900.0))*0.4;
  float az=atan(rd.x,rd.z)/6.28318,side=sin(atan(SUN.x,SUN.z)-az*6.28318);
  vec4 c1=bank(vec2(az*8.0+uTime*0.0013,y*3.6),8.0,0.50+0.30*smoothstep(0.30,0.80,y),side);
  vec4 c2=bank(vec2(az*22.0+uTime*0.0021+5.0,y*11.0+3.0),22.0,0.53+0.50*smoothstep(0.10,0.30,y),side);
  // the clouds: dark, lit from below like smoke over a fire
  float l1=clamp((c1.r-0.50)/0.49,0.0,1.0),l2=clamp((c2.r-0.50)/0.49,0.0,1.0),hz=smoothstep(0.0,0.10,y);
  vec3 lo=vec3(0.07,0.008,0.012),hi=vec3(0.50,0.07,0.035),hzc=vec3(0.45,0.06,0.03);
  col=mix(col,mix(hzc,mix(lo,hi,l2),0.25+0.60*hz),c2.a*(0.50+0.40*hz));
  col=mix(col,mix(hzc,mix(lo,hi,l1),0.45+0.55*hz),c1.a*(0.65+0.35*hz));
  if(rd.y>-0.01){
    vec3 ck=crack(rd);
    if(ck.x>0.0||ck.y>0.0||ck.z>0.0){
      // through the crack: black, and far in it rows of red lamps going on and off
      float w=max(dot(rd,CD),0.15);vec2 g=vec2(dot(rd,CA),dot(rd,CB))/w*46.0,ci=floor(g),cf=fract(g);
      float lamp=step(0.14,cf.x)*step(cf.x,0.86)*step(0.14,cf.y)*step(cf.y,0.86),hh=h1(ci),on=h1(ci*1.7+floor(uTime*(0.3+0.9*hh)+hh*10.0));
      float pt=h1(floor(g/4.0)+floor(uTime*0.25));
      vec3 inside=vec3(0.012,0.0,0.002)+vec3(1.0,0.05,0.03)*lamp*mix(0.04,1.0,smoothstep(0.35,0.75,on))*(0.25+0.9*pt)*0.75;
      col=mix(col,inside,ck.x);col=mix(col,vec3(0.05,0.0,0.0),ck.z*0.85);
      col+=vec3(1.0,0.10,0.05)*(ck.y*0.75+ck.z*0.12)+vec3(1.0,0.55,0.40)*ck.y*ck.y*ck.y*0.5;
      gGlow=max(gGlow,ck.y);}
    col+=fallers(rd);}
  return col;
}
// grass under that sky: the green gone out of it
vec3 deadc(vec3 c){float gl=dot(c,vec3(0.3,0.6,0.1));return vec3(0.30,0.035,0.025)*gl*1.5+vec3(0.02,0.0,0.0);}
// the wreck, as a distance: x how far, y what it is (1 thrown-up earth, 2 the hull, 3 what is inside it, 4 dark metal, 5 a plate of the hull lying loose)
vec2 wmap(vec3 p){
  vec3 d=p-WR,g=vec3(dot(d.xz,WX2),d.y,dot(d.xz,WZ2));
  float rr=length(g.xz-vec2(0.0,-0.45)),nz=vn(g.xz*1.7+9.0,64.0);
  vec2 res=vec2((length(vec2(rr-1.85,g.y*1.5))-0.30-0.26*nz)*0.7,1.0);
  vec3 q=g-vec3(0.0,${glf(WRK.up)},0.0);q.yz=rot(q.yz,PCS);q.xy=rot(q.xy,RCS);
  float n=n3(q*2.3),cap=length(vec3(q.xy,q.z-clamp(q.z,-0.8,0.8)))-0.95+0.06*(n-0.5);
  float bite=length(q-vec3(0.30,0.80,-0.50))-0.92-0.20*(n3(q*5.0)-0.5);
  float sh=max(abs(cap+0.035)-0.035,-bite);if(sh<res.x)res=vec2(sh,2.0);
  float seat=max(sdb(q-vec3(0.0,-0.36,0.18),vec3(0.27,0.30,0.34))-0.05,cap+0.09);if(seat<res.x)res=vec2(seat,3.0);
  float noz=max(length(q.xy)-mix(0.32,0.45,clamp((q.z-1.60)/0.35,0.0,1.0)),abs(q.z-1.78)-0.18);if(noz<res.x)res=vec2(noz,4.0);
  float ring=length(vec2(length(q.xy)-0.44,q.z+1.71))-0.04;if(ring<res.x)res=vec2(ring,4.0);
  float fin=sdb(q-vec3(-0.97,0.0,0.5),vec3(0.03,0.25,0.45));if(fin<res.x)res=vec2(fin,4.0);
  // what came off it, lying about
  vec3 a=g-vec3(1.9,0.07,1.2);a.xz=rot(a.xz,vec2(0.80,0.60));a.xy=rot(a.xy,vec2(0.97,0.24));
  float p1=sdb(a,vec3(0.46,0.018,0.30));if(p1<res.x)res=vec2(p1,5.0);
  vec3 c=g-vec3(-2.35,0.16,-0.9);c.xz=rot(c.xz,vec2(0.50,0.87));c.yz=rot(c.yz,vec2(0.82,0.57));
  float p2=sdb(c,vec3(0.03,0.25,0.45));if(p2<res.x)res=vec2(p2,4.0);
  vec3 e=g-vec3(1.1,0.0,2.9);e.xz=rot(e.xz,vec2(0.34,0.94));
  float p3=max(abs(length(e.xy-vec2(0.0,-0.62))-0.95)-0.02,max(abs(e.z)-0.42,abs(e.x)-0.55));if(p3<res.x)res=vec2(p3,5.0);
  return res;
}
// one fire: s where it starts, w0 how wide at the foot, H how tall
float flame1(vec3 p,vec3 s,float w0,float H){
  vec3 d=p-s;float h=d.y/H;if(h<-0.12||h>1.0)return 0.0;
  vec2 xz=d.xz-WIND*d.y*0.22-0.10*vec2(sin(d.y*5.0-uTime*6.0),cos(d.y*4.3-uTime*5.1))*h;
  float r=length(xz)/(w0*(1.0-0.72*h)+0.02);
  float n=n3(vec3(d.x*4.0,d.y*2.6-uTime*4.2,d.z*4.0))*0.6+n3(vec3(d.x*9.0,d.y*6.0-uTime*7.0,d.z*9.0))*0.4;
  return clamp(1.15-r-h*0.9+(n-0.5)*1.4,0.0,1.0)*smoothstep(-0.12,0.05,h);
}
float flames(vec3 p){float f=0.0;for(int i=0;i<3;i++){vec3 s=i==0?F1:i==1?F2:F3;vec2 wh=i==0?vec2(0.66,2.9):i==1?vec2(0.36,1.3):vec2(0.24,0.7);f=max(f,flame1(p,s,wh.x,wh.y));}return f;}
// all of it, laid over the picture: tmax how far the ray goes before the grass or the screen stops it
void ruin(vec3 ro,vec3 rd,float tmax,float seen,inout vec3 col,inout float alpha){
  if(gGlow>0.35&&tmax>1e8)alpha=0.75;
  if(seen<=0.0)return;
  float fk=flick(),tsol=tmax,jit=h1(gl_FragCoord.xy+fract(uTime)*17.0);
  vec3 oc=ro-(WR+vec3(0.0,1.0,0.0));float b=dot(oc,rd),hh=b*b-(dot(oc,oc)-4.2*4.2);
  if(hh>0.0&&-b+sqrt(hh)>0.0){
    float sq=sqrt(hh),ta=max(-b-sq,0.0),t=ta,t1=min(-b+sq,tmax);vec2 m=vec2(1.0,0.0);bool hit=false;
    for(int i=0;i<64;i++){if(t>=t1)break;m=wmap(ro+rd*t);if(m.x<0.003+0.0015*t){hit=true;break;}t+=m.x*0.9;}
    if(hit){
      vec3 p=ro+rd*t,n=vec3(0.0);
      for(int i=0;i<4;i++){vec3 e=0.5773*(2.0*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.0);n+=e*wmap(p+0.004*e).x;}
      n=normalize(n);
      vec3 d=p-WR,g=vec3(dot(d.xz,WX2),d.y,dot(d.xz,WZ2)),q=g-vec3(0.0,${glf(WRK.up)},0.0);q.yz=rot(q.yz,PCS);q.xy=rot(q.xy,RCS);
      float soot=smoothstep(0.30,0.70,n3(q*3.1+4.0)*0.6+n3(q*9.0)*0.4),cap=length(vec3(q.xy,q.z-clamp(q.z,-0.8,0.8)))-0.95;
      float bite=length(q-vec3(0.30,0.80,-0.50))-0.92,nearB=exp(-max(bite,0.0)/0.45);
      vec3 al=vec3(0.10,0.06,0.045)*(0.6+0.8*vn(g.xz*9.0,512.0));float em=0.0,spec=0.0;
      if(m.y>1.5&&m.y<2.5){
        if(cap>-0.045){al=mix(vec3(0.80,0.80,0.78),vec3(0.66,0.27,0.07),step(abs(q.z-0.25),0.11));
          al*=1.0-0.35*smoothstep(0.012,0.004,abs(fract(q.z*2.2+0.5)-0.5));
          al=mix(al,vec3(0.035,0.03,0.03),clamp(soot*0.36+nearB*0.75,0.0,1.0));spec=0.25*(1.0-soot);
          if(q.z<-1.60&&length(q.xy)<0.42){al=vec3(0.015,0.02,0.03);spec=0.9;}}
        else{al=vec3(0.05,0.045,0.04);}
        em=exp(-abs(bite)/0.05)*(0.45+0.55*n3(q*16.0+vec3(0.0,uTime*0.7,0.0)));}
      else if(m.y<3.5&&m.y>2.5){al=vec3(0.04,0.035,0.03);em=0.35*smoothstep(0.55,0.80,n3(q*11.0+vec3(0.0,-uTime*0.4,0.0)));}
      else if(m.y<4.5&&m.y>3.5){al=vec3(0.13,0.13,0.14)*(1.0-0.5*soot);spec=0.4;}
      else if(m.y>4.5){al=mix(vec3(0.74,0.74,0.72),vec3(0.04,0.035,0.03),soot*0.8);}
      vec3 lf=F1-p;float ld=dot(lf,lf);
      vec3 sc=al*(vec3(0.46,0.14,0.12)*(0.55+0.45*n.y)+vec3(0.95,0.30,0.20)*max(dot(n,SUN),0.0)*0.75
        +vec3(1.0,0.42,0.12)*fk*2.2*max(dot(n,normalize(lf)),0.0)/(1.0+ld*0.9));
      sc+=vec3(0.9,0.14,0.07)*spec*pow(max(dot(reflect(rd,n),SUN),0.0),24.0);
      sc+=vec3(1.0,0.34,0.07)*em*1.3;
      sc=mix(sc,vec3(0.42,0.06,0.035),0.55*(1.0-exp(-t*0.0045)));
      col=mix(col,sc,seen);tsol=t;alpha=em>0.55?0.75:1.0;}
    // the fire
    float tb=min(-b+sq,tsol);
    if(tb>ta){float st=(tb-ta)/16.0,mx=0.0;vec3 acc=vec3(0.0);
      for(int i=0;i<16;i++){float f=flames(ro+rd*(ta+st*(float(i)+jit)));acc+=mix(vec3(1.0,0.22,0.03),vec3(1.0,0.86,0.48),f*f)*f*st;mx=max(mx,f);}
      col+=acc*2.6*fk*seen;if(mx>0.45)alpha=0.75;}
  }
  // sparks going up out of it
  for(int i=0;i<9;i++){float fi=float(i),k=fract(uTime*(0.22+0.10*h1(vec2(fi,4.0)))+h1(vec2(fi,6.0)));
    vec3 sp=F1+vec3(0.0,0.3+k*5.5,0.0)+vec3(WIND.x,0.0,WIND.y)*k*k*1.6+vec3(sin(fi*2.4+k*9.0),0.0,cos(fi*1.7+k*7.0))*(0.25+0.5*k);
    vec3 v=sp-ro;float tt=dot(v,rd);if(tt<0.0||tt>tsol)continue;
    float dd=length(v-rd*tt)/(0.012*(1.0+tt*0.35));col+=vec3(1.0,0.50,0.12)*exp(-dd*dd)*(1.0-k)*1.6*seen;}
  // the smoke: a column leaning with the wind, widening as it climbs, thinning out high up
  {vec3 so=ro-F1;float hd=dot(rd,AX),ho=dot(so,AX);vec3 rp=rd-AX*hd,op=so-AX*ho;
    float qa=dot(rp,rp),qb=dot(op,rp),qc=dot(op,op)-121.0,dq=qb*qb-qa*qc;
    if(dq>0.0&&qa>1e-6){float sq=sqrt(dq),t0=(-qb-sq)/qa,t1=(-qb+sq)/qa;
      if(abs(hd)>1e-5){float tA=(0.0-ho)/hd,tB=(78.0-ho)/hd;t0=max(t0,min(tA,tB));t1=min(t1,max(tA,tB));}else if(ho<0.0||ho>78.0)t1=-1.0;
      t0=max(t0,0.0);t1=min(t1,tsol);
      if(t1>t0){float st=(t1-t0)/22.0,T=1.0;vec3 C=vec3(0.0);
        for(int i=0;i<22;i++){vec3 p=ro+rd*(t0+st*(float(i)+jit)),d=p-F1;float h=dot(d,AX);
          vec3 cc=AX*h+vec3(sin(h*0.21+uTime*0.13),0.0,cos(h*0.17-uTime*0.10))*0.04*h,off=d-cc;
          float rad=0.45+0.09*h,r=length(off)/rad;if(r>1.6)continue;
          vec3 sp=d/(1.0+h*0.035)-AX*uTime*1.3;float nn=n3(sp*0.9)*0.65+n3(sp*2.3)*0.35;
          float dn=clamp(1.0-r+(nn-0.5)*1.7,0.0,1.0)*smoothstep(0.0,1.2,h)*(1.0-smoothstep(42.0,78.0,h))*(1.3/(1.0+h*0.045));
          if(dn<=0.0)continue;
          float a=1.0-exp(-dn*st*1.7),lit=clamp(0.5+0.5*dot(normalize(off+1e-4),SUN)+0.6*(nn-0.5),0.0,1.0);
          vec3 sc=mix(vec3(0.012,0.004,0.005),vec3(0.17,0.036,0.026),lit*0.8)+vec3(1.0,0.36,0.08)*exp(-h*0.42)*fk*0.9;
          C+=T*a*sc;T*=1.0-a;if(T<0.03)break;}
        col=mix(col,col*T+C,seen);if(T<0.5&&alpha<0.9&&tsol>=tmax)alpha=mix(alpha,1.0,1.0-T);}}}
}
#endif
// The sky is only a direction: walking never brings a cloud nearer. The clouds are painted round the horizon like a backdrop.
vec3 sky(vec3 rd){
#if RUIN
  return skyR(rd);
#endif
  float y=max(rd.y,0.0),sd=max(dot(rd,SUN),0.0);
  vec3 col=mix(vec3(0.66,0.83,0.87),vec3(0.13,0.44,0.72),1.0-exp(-y*2.6));
  col+=vec3(1.0,0.90,0.70)*(0.18*pow(sd,6.0)+0.40*pow(sd,48.0)+2.0*pow(sd,900.0));
  float az=atan(rd.x,rd.z)/6.28318,side=sin(atan(SUN.x,SUN.z)-az*6.28318);
  vec4 c1=bank(vec2(az*8.0+uTime*0.0013,y*3.6),8.0,0.50+0.30*smoothstep(0.30,0.80,y),side);       // the big ones
  vec4 c2=bank(vec2(az*22.0+uTime*0.0021+5.0,y*11.0+3.0),22.0,0.53+0.50*smoothstep(0.10,0.30,y),side); // a far row of small ones low down
  float hz=smoothstep(0.0,0.10,y);
  col=mix(col,mix(vec3(0.82,0.90,0.90),c2.rgb,0.25+0.60*hz),c2.a*(0.50+0.40*hz));
  col=mix(col,mix(vec3(0.82,0.90,0.90),c1.rgb,0.45+0.55*hz),c1.a*(0.65+0.35*hz));
  return col;
}
// the slab the screen is: nearest hit and which face
float box(vec3 ro,vec3 rd,out vec3 n){
  vec3 c=ro-vec3(0.0,BOX.y,0.0),m=1.0/rd,k=abs(m)*BOX,t1=-m*c-k,t2=-m*c+k;
  float tN=max(max(t1.x,t1.y),t1.z),tF=min(min(t2.x,t2.y),t2.z);
  n=-sign(rd)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz);
  return (tN>tF||tF<0.0)?-1.0:tN;
}
float gPx=0.0;                                       // how far apart two rows of pixels look, up and down
float crt(){return uPC*(0.90+0.06*sin(uTime*23.0)*sin(uTime*7.3)+0.04*sin(uTime*1.7));} // an old tube is never quite steady
// the cord lying in the grass (CORD, above the shader), laid over the grass colour c; q where the eye's ray passes at the height it lies at, w how much of it a pixel covers
vec3 cord(vec3 c,vec2 p,vec2 q,float w,float midK){
  if(q.x>-0.2||q.x<-9.2||q.y<-1.3||q.y>6.4||(uPC>=1.0&&q.x<-5.0))return c;
  float dm=1e3,al=0.0,sh=1e3;vec2 off=vec2(0.0);
  for(int k=0;k<${(CORD.length-1)/3};k++){ // three pieces at a time, and only those that pass near here
    vec2 m=0.5*(CORD[3*k]+CORD[3*k+3]);if(dot(q-m,q-m)>2.0&&dot(p-m,p-m)>2.0)continue;
    for(int i=3*k;i<3*k+3;i++){vec2 a=CORD[i],b=CORD[i+1]-a;float bb=dot(b,b),h=clamp(dot(q-a,b)/bb,0.0,1.0);vec2 d=q-a-b*h;float l=length(d);
      if(l<dm){dm=l;off=d;al=(float(i)+h)/${CORD.length-1}.0;}
      vec2 e=p-a;sh=min(sh,length(e-b*clamp(dot(e,b)/bb,0.0,1.0)));}}
  if(dm>0.6&&sh>0.12)return c;
  // its plug, at the end of it: a block with two prongs
  vec2 E=CORD[${CORD.length-1}],D=normalize(E-CORD[${CORD.length-2}]),r=vec2(dot(q-E,D),dot(q-E,vec2(-D.y,D.x)));
  const float R=0.040;
  vec2 bd=abs(r-vec2(0.12,0.0))-vec2(0.13,0.10+0.12*min(r.x-0.10,0.0));float pl=max(bd.x,bd.y),pr=max(abs(r.x-0.34)-0.10,abs(abs(r.y)-0.052)-0.017);
  // with the power on it is not needed out here: only the part by the computer is left, going down into the grass
  float lies=1.0-uPC*smoothstep(0.05,0.17,al);
  // blades stand up over it here and there
  float tuft=vn(q*5.0,1920.0),bl=mix(0.30,h1(floor(vec2(0.6*q.x-0.8*q.y,0.8*q.x+0.6*q.y)*62.5)),midK),cov=1.0-smoothstep(0.60,0.85,tuft)*0.75-step(0.86,bl)*0.7;
  cov=max(clamp(cov,0.0,1.0),0.85*(1.0-smoothstep(0.35,0.70,length(r))))*lies;
  float k=max(1.0-smoothstep(R-w,R+w,dm),1.0-smoothstep(-w,w,pl))*cov,km=(1.0-smoothstep(-w,w,pr))*cov;
  c*=1.0-0.45*lies*(1.0-smoothstep(R*0.8,R*2.6,sh));
  vec2 u=off/R;vec3 n=normalize(vec3(u.x,sqrt(max(1.0-dot(u,u),0.05)),u.y));if(pl<w)n=vec3(0.0,1.0,0.0);
  vec3 cc=vec3(0.86,0.80,0.68)*(0.50+0.75*max(dot(n,SUN),0.0));if(pl<w)cc*=0.95-0.35*step(0.5,fract(r.x*20.0))*step(r.x,0.10);
  c=mix(c,vec3(0.62,0.62,0.58),km);return mix(c,cc,k);
}
// The grass. Far off it is only colour, moved over by wind and cloud shadow; close by it is cut into blades:
// a dozen level sheets between the roots and the tips, each showing the cross-sections of the blades that reach that high.
vec3 field(vec3 ro,vec3 rd,float t,float seen){
  vec2 p=ro.xz+rd.xz*t;
  float w=vn(p/16.0+uTime*vec2(0.10,0.04),24.0)*0.6+vn(p/4.0+uTime*vec2(0.33,0.13),96.0)*0.4;   // wind going over
  float m=vn(p/64.0,6.0)*0.55+vn(p/16.0+3.7,24.0)*0.45;                                           // broad lighter and darker ground
  float nearK=1.0-smoothstep(3.5,10.0,t),midK=1.0-smoothstep(20.0,80.0,t);
  float tf=midK>0.0?mix(0.5,vn(p,384.0)*0.55+vn(p*4.0,1536.0)*0.45,midK):0.5;                                  // tufts
  float tone=0.34+0.26*m+0.24*(w-0.5),lum=0.76+0.48*tf;
  vec3 c=mix(G1,G2,tone)*lum;
  if(nearK>0.001){
    vec3 nc=mix(G0,G1,0.80)*lum;
    vec2 lean=vec2(0.83,0.56)*(0.15+0.95*w)*GH;
    for(int k=0;k<12;k++){
      float h=1.0-float(k)/12.0,tl=(GH*h-ro.y)/rd.y;
      // the blades stand on a grid turned 3-4-5 against the field, each a little off its spot, so no rows show
      vec2 g=ro.xz+rd.xz*tl-lean*h*h,q=vec2(0.6*g.x-0.8*g.y,0.8*g.x+0.6*g.y)*62.5,id=floor(q),r=h2(mod(id,4800.0)),r2=h2(mod(id,4800.0)+71.3);
      float bh=0.40+0.60*r.x;if(h>bh)continue;
      vec2 f=fract(q)-0.5-(r2-0.5)*0.55;float a=r.y*6.2832,ca=cos(a),sa=sin(a);vec2 e=vec2(ca*f.x+sa*f.y,(ca*f.y-sa*f.x)*2.2);
      float rad=0.44*(1.0-h/bh)+0.07;
      if(dot(e,e)<rad*rad){
        vec3 tip=mix(G1,G2,tone+0.34*(r.x-0.35));tip=mix(tip,vec3(0.47,0.53,0.16),step(0.92,r.y)*0.5); // now and then a yellowing one
        nc=mix(mix(G0,G1,0.8),tip,smoothstep(0.0,0.7,h/bh))*(0.80+0.30*h)*lum;break;}
    }
    c=mix(c,nc,nearK);
  }
  if(seen>0.0&&t<60.0)c=cord(c,p,ro.xz+rd.xz*(0.11-ro.y)/rd.y,min(0.7*t*gPx/max(-rd.y,0.02),0.2)+0.004,nearK);
  // the screen throws a long shadow forward over the grass, and lights what is right in front of it
  float ts=-p.y/SUN.z;vec2 sp=vec2(p.x+SUN.x*ts,SUN.y*ts);
  float pen=0.05+0.04*ts,sh=ts>0.0?1.0-smoothstep(-pen,pen,max(abs(sp.x)-BOX.x,sp.y-2.0*BOX.y)):0.0;
  c*=mix(vec3(1.0),vec3(0.46,0.55,0.68),sh*seen);
  float glow=p.y>BOX.z?exp(-(p.y-BOX.z)/6.5)*(1.0-smoothstep(BOX.x-1.0,BOX.x+7.0,abs(p.x))):0.0;
  c=mix(c,c*1.5+vec3(0.05,0.06,0.05),0.5*glow*seen);
  c*=1.0-0.45*seen*(1.0-smoothstep(0.0,0.5,max(abs(p.x)-BOX.x,abs(p.y)-BOX.z)));                  // and it is dark right against its foot
  // the computer's light: a pool of it on the grass before its screen, and what gets past the two edges of the white one, seen from the front
  vec3 pcl=vec3(0.0);if(uPC>0.0){vec2 d=p-vec2(0.0,-2.3);float a=max(abs(p.x)-BOX.x,0.0),g=step(p.y,-BOX.z)*exp(-length(d*vec2(0.8,1.0))/1.5)*0.55;
    float e=smoothstep(0.30+0.30*a,-0.20,p.y)*smoothstep(-1.2,0.2,abs(p.x)-BOX.x)*exp(-a/2.4)*exp(min(p.y,0.0)/7.0)*smoothstep(-1.0,3.0,ro.z);
    pcl=CRT*(0.10+dot(c,vec3(0.3,0.6,0.1))*1.6)*(g+1.7*e)*crt()*seen;} // (laid on at the end, so that the red sky does not turn it red)
  // cloud shadows drift across
  float cl=vn(p/96.0+uTime*vec2(0.012,0.004),4.0)*0.6+vn(p/32.0+uTime*vec2(0.03,0.01),12.0)*0.4;
  c*=mix(1.0,0.80,smoothstep(0.48,0.66,cl));
#if RUIN
  {float gl=dot(c,vec3(0.3,0.6,0.1));
    vec3 dead=deadc(c);
    dead+=vec3(0.30,0.02,0.01)*gl*max(dot(normalize(vec3(p.x,0.0,p.y)-vec3(ro.x,0.0,ro.z)+1e-4),normalize(vec3(CD.x,0.0,CD.z))),0.0)*(0.3+0.7*exp(-t*0.01));
    // round the wreck: burnt black, the furrow it dug, and the light of its fire on what still stands
    vec2 d=p-WR.xz,g=vec2(dot(d,WX2),dot(d,WZ2));float nz=vn(p*1.3+5.0,512.0);
    float burn=clamp(exp(-dot(d,d)/11.0)*1.5*(0.55+0.9*nz),0.0,1.0);
    float fw=0.95*(1.0-clamp(g.y,0.0,16.0)/19.0),fur=smoothstep(fw+0.45,fw*0.35,abs(g.x+0.35*sin(g.y*0.6)+0.5*(nz-0.5)))*step(-1.0,g.y)*(1.0-smoothstep(10.0,16.0,g.y));
    burn=max(burn,fur*0.8);
    dead=mix(dead,vec3(0.030,0.014,0.012)*(0.5+nz),burn*seen);
    dead=mix(dead,vec3(0.075,0.040,0.030)*(0.45+1.1*vn(p*7.0,2048.0)),fur*seen);
    vec2 fd=p-F1.xz;dead+=vec3(1.0,0.40,0.10)*(gl+0.05)*2.4*flick()*seen/(1.0+dot(fd,fd)*0.30);
    // the screen's surge goes out over the grass, past you
    if(uFl>0.0)dead+=vec3(1.0,0.95,0.90)*(gl*1.5+0.012)*uFl*seen*smoothstep(-0.5,1.5,p.y)*exp(-max(p.y,0.0)/45.0)*(1.0-smoothstep(BOX.x,BOX.x+16.0,abs(p.x)-0.35*max(p.y,0.0)));
    c=dead+pcl*0.6;}
  return mix(c,vec3(0.42,0.06,0.035),0.55*(1.0-exp(-t*0.0045)));
#else
  c+=pcl;return mix(c,HAZE,0.55*(1.0-exp(-t*0.0045)));
#endif
}
void main(){
  vec3 rd=normalize(vDir),ro=uEye;
  float seen=1.0-smoothstep(110.0,176.0,length(ro.xz));      // the screen and everything it does to the grass is gone into the haze long before the field repeats
  // ground, with the horizon drawn as a clean line
  float e=fwidth(rd.y)+1e-6;gPx=e;float gk=clamp(0.5-rd.y/e,0.0,1.0),tg=1e9;
  // the screen, where it stands before everything else: neither the sky nor the grass behind it is worked out there
  vec3 n;float tb=box(ro,rd,n);
  bool hid=tb>0.0&&tb<=120.0&&seen>=1.0&&tb<(gk>0.0?min(-ro.y/min(rd.y,-2e-5),6e4):1e9);
  vec3 col=hid||gk>=1.0?vec3(0.0):sky(rd);
  if(uGSky>0.0)col=mix(col,vec3(0.50,0.51,0.53)*(0.80+0.30*clamp(rd.y,0.0,1.0)),uGSky); // the sky with no texture on it
  if(gk>0.0){tg=min(-ro.y/min(rd.y,-2e-5),6e4);vec3 fc=hid?vec3(0.0):field(ro,rd,tg,seen);
    if(tg<uGBox*(0.7+0.6*h1(floor((ro.xz+rd.xz*tg)*0.25)))){vec2 gp=ro.xz+rd.xz*tg,gq=abs(fract(gp)-0.5),gw=fwidth(gp)*1.2;
      float ln=max(smoothstep(0.5-0.02-gw.x,0.5-0.02,gq.x),smoothstep(0.5-0.02-gw.y,0.5-0.02,gq.y));
      fc=mix(vec3(0.52)*(1.0-0.30*ln),vec3(0.62,0.63,0.65),1.0-exp(-tg*0.012));}
    col=mix(col,fc,gk);}
  if(rd.y>=0.0)tg=1e9;
  // the computer's light in the air just past the edges of the screen, low down, as seen from the front
  if(uPC>0.0&&ro.z>BOX.z&&rd.z<0.0&&!hid){float ts=(-BOX.z-ro.z)/rd.z;vec2 h=(ro+rd*ts).xy;float a=abs(h.x)-BOX.x;
    if(a>0.0&&h.y>0.0)col=mix(col,CRT*(0.55+0.45*max(max(col.r,col.g),col.b)),0.80*crt()*seen*exp(-a/0.9)*exp(-h.y/3.2)*smoothstep(0.0,0.12,h.y)*smoothstep(0.2,2.5,ro.z));}
  // the screen. What is on it is looked up out here, where every pixel does it, so the picture is filtered cleanly.
  float tp=(BOX.z-ro.z)/rd.z;vec3 fp=ro+rd*tp;
  vec3 shown=texture(uScr,vec2((fp.x+BOX.x)/(2.0*BOX.x),1.0-fp.y/(2.0*BOX.y))).rgb;
  float alpha=1.0;
  if(tb>0.0&&tb<tg&&seen>0.0){
    vec3 q=ro+rd*tb,sc;float em=0.0;
    if(n.z>0.5){sc=shown*(1.0+min(uFl,0.0));em=1.0;}
    else sc=vec3(0.85,0.87,0.91)*(0.60+0.52*max(dot(n,SUN),0.0));
    // grass stands up against its foot
    float s=abs(n.z)>0.5?q.x:q.z,fr=0.035+0.10*h1(vec2(floor(s*70.0),3.0))+0.05*h1(vec2(floor(s*23.0),9.0));
    bool gbx=tb<uGBox;
    if(gbx){if(n.z>0.5&&uGMag>0.0){vec2 mq=floor(vec2(q.x,q.y)*1.5);sc=mod(mq.x+mq.y,2.0)<0.5?vec3(1.0,0.0,1.0):vec3(0.0);em=0.0;}else if(n.z<=0.5)sc=vec3(0.56)*(0.60+0.52*max(dot(n,SUN),0.0));}
    else if(q.y<fr){sc=mix(G1,G2,0.25+0.5*h1(vec2(floor(s*70.0),5.0)))*(0.45+0.55*q.y/fr)*(n.z>0.5?0.62:1.0);em=0.0;
#if RUIN
      sc=deadc(sc);
#endif
    }
#if RUIN
    if(em<0.5&&!gbx&&q.y>=fr)sc*=vec3(0.80,0.40,0.36);     // its sides and back, under the red sky
#endif
    float k=seen*(1.0-smoothstep(120.0,180.0,tb));
    col=mix(col,sc,k);alpha=mix(1.0,0.75,em*k);              // alpha 0.75 is what the engine lets glow
  }
#if RUIN
  ruin(ro,rd,min(tg,(tb>0.0&&tb<tg&&seen>0.0)?tb:1e9),seen,col,alpha);
#endif
  o=vec4(finalize(col),alpha);
}`;
const hubProg=()=>HB.prog||(HB.prog=compileStart(VS_SKY,FS_HUB)); // handed to the driver the first time it is wanted; js/engine.js waits for it
function hubInit(){
  hubProg();
  if(HUB_RUIN){const st=document.createElement('style');st.textContent='#hubpc{filter:brightness(.62) sepia(.55) saturate(1.9) hue-rotate(-22deg)}';document.head.appendChild(st);}
  HB.cv=document.createElement('canvas');HB.cv.width=2048;HB.cv.height=1152; // sharp enough to read standing right under it
  HB.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,HB.tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  HB.dirty=true;
  // the pixel type may still be on its way: paint again once it is here
  try{if(document.fonts&&document.fonts.load)document.fonts.load('112px "VT323"').then(()=>{HB.dirty=true;}).catch(()=>{});}catch(e){}
}
// What the screen shows: white, three lines of black pixel type. The line under the aim is shown in reverse, like a cursor on an old screen
// (the same way the answers to the questions are); the line you chose blinks before you go.
function hubPaint(){
  const c=HB.cv,g=c.getContext('2d'),W=c.width,H=c.height;
  g.fillStyle='#fff';g.fillRect(0,0,W,H);
  // as large as the longest line allows, whichever face the browser ends up with
  const face='px "VT323","Courier New",ui-monospace,monospace';g.font='100'+face;
  const wide=Math.max(...HUB_ROWS.map(r=>g.measureText(r.label).width))||1;
  g.font=Math.round(Math.min(H*0.27*ROW_H/0.2,100*(ROW_U1-ROW_U0-0.08)*W/wide))+face;g.textAlign='center';g.textBaseline='middle';
  HUB_ROWS.forEach((r,i)=>{if(r.off)return;
    const on=HB.pick>=0?(HB.pick===i&&HB.blink===0):HB.hover===i,y=r.y*H;
    if(on){g.fillStyle='#000';g.fillRect(ROW_U0*W,y-ROW_H*H/2,(ROW_U1-ROW_U0)*W,ROW_H*H);}
    g.fillStyle=r.dead?'#b4b4b4':on?'#fff':'#000';g.fillText(r.label,W/2,y+H*0.008);});
  // little arrows: more lines above / below (wheel to see them)
  const mo=hubRows.more||[];g.fillStyle='#000';
  for(const k of [0,1])if(mo[k]){const y=k?H*0.955:H*0.045,s=H*0.025*(k?1:-1);g.beginPath();g.moveTo(W/2-s*1.6,y-s/2);g.lineTo(W/2+s*1.6,y-s/2);g.lineTo(W/2,y+s/2);g.closePath();g.fill();}
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,HB.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  HB.dirty=false;
}
/* ---------- aiming at the screen ---------- */
// pt: where on the page the pointer or finger is, or nothing for the centre of the view
function hubRay(pt){
  const C=cameraHub();if(!pt)return {o:C.eye,d:C.F};
  const r=cross(C.F,C.U),b=canvas.getBoundingClientRect(),nx=((pt.x-b.left)/(b.width||1)*2-1)*HB.tf*HB.asp,ny=(1-(pt.y-b.top)/(b.height||1)*2)*HB.tf;
  return {o:C.eye,d:[C.F[0]+r[0]*nx+C.U[0]*ny,C.F[1]+r[1]*nx+C.U[1]*ny,C.F[2]+r[2]*nx+C.U[2]*ny]};
}
// which line of the screen that ray lands on, or -1
function hubRow(pt){
  const q=hubRay(pt),o=q.o,d=q.d;if(o[2]<=ST||d[2]>-1e-4)return -1;
  const t=(ST-o[2])/d[2],x=o[0]+d[0]*t,y=o[1]+d[1]*t,u=(x+SW)/(2*SW),v=1-y/SH;
  if(t>120||u<ROW_U0||u>ROW_U1)return -1;
  for(let i=0;i<HUB_ROWS.length;i++)if(!HUB_ROWS[i].off&&!HUB_ROWS[i].dead&&Math.abs(v-HUB_ROWS[i].y)<=ROW_H/2)return i;
  return -1;
}
// is that ray on the screen at all (for the wheel)
function hubOnScreen(pt){
  const q=hubRay(pt),o=q.o,d=q.d;if(o[2]<=ST||d[2]>-1e-4)return false;
  const t=(ST-o[2])/d[2],u=(o[0]+d[0]*t+SW)/(2*SW),v=1-(o[1]+d[1]*t)/SH;
  return t<=120&&u>=0&&u<=1&&v>=0&&v<=1;
}
function hubClick(pt){
  if(G.mode!=='hub'||HB.menu||HB.pick>=0||HB.title>=0||G.fade>0.5)return;
  const i=hubRow(pt);if(i<0)return;
  HB.pick=i;HB.pt=0;HB.gone=false;HB.blink=0;HB.dirty=true;keys.clear();G.jb=0;
  Snd.tone(660,0.09,'square',0.035,0,true);Snd.tone(990,0.16,'square',0.03,0.08,true);
}
/* ---------- wind ---------- */
function windOn(){
  const c=Snd.ctx;if(!c||HB.wind)return;
  try{
    const n=c.sampleRate*3,buf=c.createBuffer(1,n,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),l=c.createOscillator(),lf=c.createGain(),lg=c.createGain();
    s.buffer=buf;s.loop=true;f.type='bandpass';f.frequency.value=380;f.Q.value=0.6;g.gain.value=0;
    l.frequency.value=0.09;lf.gain.value=170;lg.gain.value=0.018;l.connect(lf);lf.connect(f.frequency);l.connect(lg);lg.connect(g.gain);
    s.connect(f);f.connect(g);g.connect(Snd.master);s.start();l.start();g.gain.setTargetAtTime(0.045,c.currentTime,1.8);
    HB.wind={s,l,g};
  }catch(e){HB.wind=null;}
}
function windOff(){fireOff();const w=HB.wind;if(!w||!Snd.ctx)return;const t=Snd.ctx.currentTime;HB.wind=null;
  try{w.g.gain.cancelScheduledValues(t);w.g.gain.setTargetAtTime(0,t,0.25);w.s.stop(t+1.6);w.l.stop(t+1.6);}catch(e){}}
// the wreck burning (after Earthfall): a low roar with cracks in it, louder the nearer you stand
function fireOn(){
  const c=Snd.ctx;if(!c||HB.fire||!HUB_RUIN)return;
  try{
    const n=c.sampleRate*4,buf=c.createBuffer(1,n,c.sampleRate),d=buf.getChannelData(0);let e=0;
    for(let i=0;i<n;i++){if(Math.random()<0.0007)e=0.5+Math.random()*0.5;e*=0.992;d[i]=(Math.random()*2-1)*(0.10+e);}
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=buf;s.loop=true;f.type='bandpass';f.frequency.value=900;f.Q.value=0.4;g.gain.value=0;
    s.connect(f);f.connect(g);g.connect(Snd.master);s.start();HB.fire={s,g};
  }catch(e){HB.fire=null;}
}
function fireOff(){const w=HB.fire;if(!w||!Snd.ctx)return;const t=Snd.ctx.currentTime;HB.fire=null;
  try{w.g.gain.cancelScheduledValues(t);w.g.gain.setTargetAtTime(0,t,0.25);w.s.stop(t+1.6);}catch(e){}}
function fireNear(){const w=HB.fire;if(!w||!Snd.ctx)return;const dx=HB.x-WRK.x,dz=HB.z-WRK.z;
  try{w.g.gain.setTargetAtTime(0.10/(1+(dx*dx+dz*dz)/36),Snd.ctx.currentTime,0.25);}catch(e){}}
/* ---------- the name of the game ---------- */
// Not part of the scene: lettering laid straight onto the screen the first time the field is reached, there for a few seconds, then gone.
// It is shown the way an old computer came up: black screen, the name in the middle, a little bar under it with three blocks going round,
// and then the desktop, which here is the field. Except that this one does not finish. The blocks stop. Nothing moves. Then the picture is
// dragged a little way and leaves itself behind, the way a window did when the machine had hung; then nothing; then daylight.
// The lettering is not a typeface: every letter is a few strokes and arcs given here (centre lines, on a grid ten units high), drawn with a round pen.
const TTL_TOP='SHADER COMPILATION',TTL_BIG='FAILED';
const TTL_IN=0.6,TTL_FAIL=4.0,TTL_DRAG=4.4,TTL_CUT=5.05,TTL_DAY=5.7,TTL_END=6.1; // seconds: it starts to show, the bar stops, the picture smears, black, the black lifts, gone
const TQ=Math.PI/2;
// each letter: w its width, p its strokes; a stroke is M x y, L x y, or E cx cy rx ry from to anticlockwise (an arc of an ellipse)
const TTL_GLYPH={
  S:{w:5,p:[[['E',2.5,2.5,2.5,2.5,-0.55,TQ,1],['E',2.5,7.5,2.5,2.5,-TQ,Math.PI-0.55,0]]]},
  H:{w:6,p:[[['M',0,0],['L',0,10]],[['M',6,0],['L',6,10]],[['M',0,5],['L',6,5]]]},
  A:{w:6.4,p:[[['M',0,10],['L',3.2,0],['L',6.4,10]],[['M',1.12,6.5],['L',5.28,6.5]]]},
  D:{w:6,p:[[['M',0,10],['L',0,0],['L',1.4,0],['E',1.4,5,4.6,5,-TQ,TQ,0],['L',0,10]]]},
  E:{w:5.4,p:[[['M',5.4,0],['L',0,0],['L',0,10],['L',5.4,10]],[['M',0,5],['L',4.4,5]]]},
  R:{w:5.8,p:[[['M',0,10],['L',0,0],['L',3.1,0],['E',3.1,2.65,2.65,2.65,-TQ,TQ,0],['L',0,5.3]],[['M',2.9,5.3],['L',5.8,10]]]},
  C:{w:5.6,p:[[['E',3.4,5,3.4,5,-0.9,0.9,1]]]},
  O:{w:6.8,p:[[['E',3.4,5,3.4,5,0,Math.PI*2,0]]]},
  M:{w:8,p:[[['M',0,10],['L',0,0],['L',4,7],['L',8,0],['L',8,10]]]},
  P:{w:5.6,p:[[['M',0,10],['L',0,0],['L',2.9,0],['E',2.9,2.8,2.7,2.8,-TQ,TQ,0],['L',0,5.6]]]},
  I:{w:0,p:[[['M',0,0],['L',0,10]]]},
  L:{w:5,p:[[['M',0,0],['L',0,10],['L',5,10]]]},
  T:{w:6.4,p:[[['M',0,0],['L',6.4,0]],[['M',3.2,0],['L',3.2,10]]]},
  N:{w:6,p:[[['M',0,10],['L',0,0],['L',6,10],['L',6,0]]]},
  F:{w:5.2,p:[[['M',5.2,0],['L',0,0],['L',0,10]],[['M',0,5],['L',4.2,5]]]}
};
const TT={cv:null,img:null,key:'',k:-1,seen:false,bar:null};
// how wide a line is in letter units: tr between letters, sp for a space
const ttlWide=(str,tr,sp)=>[...str].reduce((a,ch)=>a+(ch===' '?sp-tr:TTL_GLYPH[ch].w+tr),-tr);
// one line of lettering: left edge x, top of the letters y, scale s (pixels per unit), pen width pen (pixels)
function ttlLine(c2,str,x,y,s,tr,sp,pen){
  c2.lineWidth=pen/s;c2.lineJoin='round';c2.lineCap='round';
  for(const ch of str){if(ch===' '){x+=(sp-tr)*s;continue;}const g=TTL_GLYPH[ch];
    c2.save();c2.translate(x,y);c2.scale(s,s);
    for(const st of g.p){c2.beginPath();for(const q of st){if(q[0]==='M')c2.moveTo(q[1],q[2]);else if(q[0]==='L')c2.lineTo(q[1],q[2]);else c2.ellipse(q[1],q[2],q[3],q[4],0,q[5],q[6],!!q[7]);}c2.stroke();}
    c2.restore();x+=(g.w+tr)*s;}
}
// The lettering, built once for the size of the window: the whole name small and widely spaced, and under it, set to the same width, the one word that matters.
function ttlBuild(W,H){
  const Wt=Math.max(120,Math.round(Math.min(W*0.46,H*0.80))),pad=Math.ceil(Wt*0.08);
  const w1=ttlWide(TTL_TOP,3.6,9),w2=ttlWide(TTL_BIG,2.9,0),s1=Wt/w1,s2=Wt/w2,y2=10*s1+Wt*0.085,Ht=Math.ceil(y2+10*s2);
  const ink=document.createElement('canvas');ink.width=Wt+2*pad;ink.height=Ht+2*pad;
  let c2=ink.getContext('2d');c2.strokeStyle='#fff';
  ttlLine(c2,TTL_TOP,pad,pad,s1,3.6,9,Math.max(1.2,1.22*s1));ttlLine(c2,TTL_BIG,pad,pad+y2,s2,2.9,0,1.75*s2);
  // white going a little blue toward the foot of each line, like something lit from above
  c2.globalCompositeOperation='source-in';const gr=c2.createLinearGradient(0,pad,0,pad+Ht);
  gr.addColorStop(0,'#ffffff');gr.addColorStop(10*s1/Ht,'#dfe7f6');gr.addColorStop(y2/Ht,'#ffffff');gr.addColorStop(1,'#c3d0ea');c2.fillStyle=gr;c2.fillRect(0,0,ink.width,ink.height);
  // and a soft light round it
  const img=document.createElement('canvas');img.width=ink.width;img.height=ink.height;c2=img.getContext('2d');
  c2.shadowColor='rgba(120,160,255,0.55)';c2.shadowBlur=Wt*0.03;c2.drawImage(ink,0,0);c2.shadowBlur=0;c2.drawImage(ink,0,0);
  TT.img=img;TT.bar={w:Math.round(Wt*0.34),h:Math.max(8,Math.round(Wt*0.030)),gap:Math.round(Wt*0.105)};
}
// the lettering and the bar under it, as one picture, at (ox,oy) off the middle; bt is where the three blocks have got to
function ttlPicture(c2,W,H,ox,oy,bt){
  const im=TT.img,b=TT.bar,top=Math.round((H-(im.height+b.gap+b.h))/2)+oy;
  c2.drawImage(im,Math.round((W-im.width)/2)+ox,top);
  const x=Math.round((W-b.w)/2)+ox+0.5,y=top+im.height+b.gap-Math.round(im.height*0.06)+0.5,r=b.h*0.3,u=Math.max(1,Math.round(b.h/9));
  const box=()=>{c2.beginPath();c2.moveTo(x+r,y);c2.arcTo(x+b.w,y,x+b.w,y+b.h,r);c2.arcTo(x+b.w,y+b.h,x,y+b.h,r);c2.arcTo(x,y+b.h,x,y,r);c2.arcTo(x,y,x+b.w,y,r);c2.closePath();};
  c2.save();box();c2.fillStyle='#000';c2.fill();c2.lineWidth=u;c2.strokeStyle='rgba(178,190,214,0.9)';c2.stroke();box();c2.clip();
  const bw=Math.round(b.h*0.62),bh=b.h-4*u,step=bw+u*2,span=b.w+3*step,bx=x-3*step+(bt*0.43%1)*span;
  const g=c2.createLinearGradient(0,y+2*u,0,y+2*u+bh);g.addColorStop(0,'#c9dcff');g.addColorStop(0.45,'#5b8cf2');g.addColorStop(1,'#2a56c4');c2.fillStyle=g;
  for(let i=0;i<3;i++)c2.fillRect(Math.round(bx+i*step),y+2*u-0.5,bw,bh);
  c2.restore();
}
function ttlDraw(t){
  if(!TT.cv){document.body.insertAdjacentHTML('beforeend','<canvas id="ttl" aria-label="Shader Compilation Failed"></canvas>');TT.cv=$('ttl');}
  const cv=TT.cv,dpr=Math.min(window.devicePixelRatio||1,2),W=Math.max(2,Math.round(window.innerWidth*dpr)),H=Math.max(2,Math.round(window.innerHeight*dpr));
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;TT.k=-1;}
  if(TT.key!==W+'x'+H){TT.key=W+'x'+H;ttlBuild(W,H);}
  cv.hidden=false;cv.style.opacity=t<TTL_DAY?'1':String(clamp(1-(t-TTL_DAY)/(TTL_END-TTL_DAY),0,1));
  const c2=cv.getContext('2d'),drag=reducedMotion?TTL_CUT:TTL_DRAG;
  if(t>=drag&&t<TTL_CUT){
    // dragged, and never wiped: each place it has been stays on the glass
    const k=Math.floor((t-drag)*34),rnd=mulberry32(4117);let ox=0,oy=0;
    for(let i=0;i<=k;i++){ox+=(0.0055+0.004*rnd())*W*(i>11?-0.45:1);oy+=(0.0022+0.0055*rnd())*W*(i>17?-0.8:1);if(i>TT.k)ttlPicture(c2,W,H,Math.round(ox),Math.round(oy),TTL_FAIL);}
    TT.k=k;return;}
  TT.k=-1;c2.globalAlpha=1;c2.fillStyle='#000';c2.fillRect(0,0,W,H);if(t>=TTL_CUT)return; // black, then black with nothing on it
  const a=clamp((t-TTL_IN)/1.3,0,1);c2.globalAlpha=a*a*(3-2*a);ttlPicture(c2,W,H,0,0,Math.min(t,TTL_FAIL));c2.globalAlpha=1;
}
function ttlOff(){HB.title=-1;if(TT.cv)TT.cv.hidden=true;}
// only the first time this save gets here: kept in the save (SCF_SAVE titleSeen), written once the name has been shown right through.
// (It used to be kept per tab, and the main menu, whose background is this hall, used it up before a new game ever got here.)
function ttlFirst(){return !SCF_SAVE.get('titleSeen');}
/* ---------- level select unlocked ---------- */
// The first time this save is out in the field (after the name of the game, with the daylight up), the first time the player turns
// and looks at the white screen, a line comes up the way an old desktop told you something: a little yellow balloon. Once per save (SCF_SAVE lsHint).
const LS={el:null,t:0};
function lsShow(){
  if(!LS.el){
    const st=document.createElement('style');st.textContent=
      "#lsun{position:fixed;left:50%;bottom:18%;transform:translate(-50%,8px);display:flex;align-items:center;gap:10px;padding:9px 16px 9px 11px;"+
      "background:#ffffe1;color:#000;border:1px solid #000;border-radius:7px;box-shadow:2px 3px 0 rgba(0,0,0,.28);"+
      "font:15px/1.2 Tahoma,Verdana,'Segoe UI',sans-serif;white-space:nowrap;pointer-events:none;z-index:9;opacity:0;transition:opacity .35s,transform .35s}"+
      "#lsun.on{opacity:1;transform:translate(-50%,0)}"+
      "#lsun i{flex:none;width:18px;height:18px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#9cc4ff,#1d5fd6 70%);color:#fff;"+
      "font:bold italic 13px/18px Georgia,serif;text-align:center;box-shadow:inset 0 0 0 1px #0b3f9e}";
    document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend','<div id="lsun" role="status"><i>i</i><span>Level selection option unlocked</span></div>');LS.el=$('lsun');}
  void LS.el.offsetWidth;LS.el.classList.add('on');LS.t=4.5;
  Snd.tone(784,0.12,'sine',0.03,0,true);Snd.tone(1175,0.22,'sine',0.026,0.1,true);
}
function lsOff(){LS.t=0;if(LS.el)LS.el.classList.remove('on');}
function lsWatch(dt){
  if(LS.t>0){LS.t-=dt;if(LS.t<=0)lsOff();}
  if(HB.menu||HB.title>=0||HB.pick>=0||G.fade>0.25||SCF_SAVE.get('lsHint'))return;
  // looking at the screen: the middle of the view within about 28 degrees of the middle of the screen, and the screen not lost in the haze
  const C=cameraHub(),dx=-C.eye[0],dy=SH*0.5-C.eye[1],dz=-C.eye[2],d=Math.hypot(dx,dy,dz)||1;
  if(d<110&&(C.F[0]*dx+C.F[1]*dy+C.F[2]*dz)/d>0.88){SCF_SAVE.set('lsHint',true);lsShow();}
}
/* ---------- arriving, being there, leaving ---------- */
function enterHub(){
  SCF_SAVE.set('scene','hub');SCF_SAVE.set('hubSeen',true);hubRows(); // the G book's Level select button opens from now on
  if(!HB.cv)hubInit();
  G.mode='hub';G.climb=false;flip=null;xing=null;keys.clear();say('');
  Qs.i=-1;$('q').hidden=true;canvas.style.cursor='';HB.cur='';
  G.fade=1;G.flashA=0;G.shock=0;G.pix=0;G.dark=0;G.hold=0;G.fovAdd=0;G.hint=0;G.fall=0;G.plunge=false;G.print=1;G.tCrouch=false;G.jb=0;
  P.g=1;P.vx=P.vz=P.av=0;P.small=!!SCF_SAVE.get('small');P.size=P.small?0.28:1;P.cr=0;P.yaw=0;P.pitch=0; // facing out over the grass: the screen is behind you
  HB.x=0;HB.z=HUB_Z;HB.y=0;HB.vy=0;HB.hover=-1;HB.pick=-1;HB.pt=0;HB.gone=false;HB.blink=0;HB.step=0;HB.dirty=true;
  HB.pcOn=SCF_SAVE.get('pcPower')?1:0;
  HB.title=ttlFirst()?0:-1; // the first time here, the name of the game comes before the field does
}
function updateHub(dt){
  // no bells, no chord: only the wind
  if(Snd.ctx&&!HB.wind&&!HB.gone&&HB.title<0){Snd.mute=true;const t=Snd.ctx.currentTime;Snd.droneOff();if(Snd.pad)Snd.pad.gain.setTargetAtTime(0,t,0.05);Snd.master.gain.setTargetAtTime(0.9,t,0.4);windOn();fireOn();}
  fireNear();
  if(HB.menu){P.yaw-=dt*0.022;P.pitch=0.05;return;} // the main menu: no walking, the view turns slowly over the grass (js/menu.js)
  if(WK.t>=0&&WK.t<WK_FREE){P.vx=P.vz=P.av=0;return;} // waking on the grass (hub.html#wake): lying there, then getting up, before you can walk
  const busy=HB.pick>=0; // a line has been chosen: you stand where you are until it takes you
  if(window.SCF_WATCH)SCF_WATCH.pos(()=>[HB.x,HB.y,HB.z],a=>{HB.x=a[0];HB.y=Math.max(0,a[1]);HB.z=a[2];}); // the pocket watch's rewind (js/watch.js): where you stand, through SCF_FLYIN below
  {const I=!busy&&window.SCF_FLYIN&&SCF_FLYIN(4.6);if(I){ // Admin settings: Noclip / Free fly: through the screen and the computer, never under the grass
    const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(P.pitch),sp=Math.sin(P.pitch);let x=fx*cp*I.f-fz*I.s,z=fz*cp*I.f+fx*I.s,y=sp*I.f+I.u;
    const l=Math.hypot(x,y,z);if(l>1){x/=l;y/=l;z/=l;}const d=I.sp*Math.min(dt,0.1);
    HB.x=wd(HB.x+x*d,HP);HB.z=wd(HB.z+z*d,HP);HB.y=Math.max(0,HB.y+y*d);HB.vy=HB.y>0?1e-6:0;P.vx=P.vz=P.av=P.cr=0;G.jb=0;
    const aim=locked?null:HB.mouse,row=hubRow(aim);if(row!==HB.hover){HB.hover=row;HB.dirty=true;}return;}}
  const crouch=!busy&&(keys.has('KeyC')||G.tCrouch);P.cr+=((crouch?1:0)-P.cr)*(1-Math.exp(-dt*14));
  let turn=busy?0:(keys.has('ArrowRight')||(!locked&&keys.has('KeyD'))?1:0)-(keys.has('ArrowLeft')||(!locked&&keys.has('KeyA'))?1:0);if(!busy&&joy.id>=0)turn+=joy.x*0.9;
  P.av+=(turn*2.4-P.av)*(1-Math.exp(-dt*24));P.yaw-=P.av*dt;
  const on=HB.y===0&&HB.vy===0,v0=busy?[0,0]:wish(),k=1-Math.exp(-dt*(on?20:4));P.vx+=(v0[0]-P.vx)*k;P.vz+=(v0[1]-P.vz)*k;
  let nx=HB.x+P.vx*dt,nz=HB.z+P.vz*dt;
  // the screen is solid
  const bx=SW+0.3,bz=ST+0.3;
  if(Math.abs(nx)<bx&&Math.abs(nz)<bz){if(Math.abs(HB.x)>=bx){nx=Math.sign(HB.x)*bx;P.vx=0;}else{nz=(HB.z<0?-1:1)*bz;P.vz=0;}}
  if(typeof pcCollide==='function')[nx,nz]=pcCollide(HB.x,HB.z,nx,nz); // and so is the old computer behind it (js/hubpc.js)
  if(HUB_RUIN){const dx=nx-WRK.x,dz=nz-WRK.z,d=Math.hypot(dx,dz);if(d<WRK.r&&d>1e-4){nx=WRK.x+dx/d*WRK.r;nz=WRK.z+dz/d*WRK.r;}} // and the pod's wreck (after Earthfall)
  const moved=Math.hypot(nx-HB.x,nz-HB.z);
  HB.x=wd(nx,HP);HB.z=wd(nz,HP); // no edge: only ever the nearest screen
  if(!on){HB.vy-=GRAV*dt;HB.y+=HB.vy*dt;if(HB.y<=0){if(HB.vy<-2.5)Snd.noise(0.12,300,0.9,0.07);HB.y=0;HB.vy=0;}}
  if(G.jb>0){G.jb-=dt;if(HB.y===0&&HB.vy===0&&P.cr<0.5&&!busy){HB.vy=Math.sqrt(2*GRAV*JUMP_H);HB.y=1e-4;G.jb=0;}}
  if(on){HB.step+=moved;if(HB.step>0.78){HB.step=0;}} // feet in grass
  // what the aim is on
  const aim=locked?null:HB.mouse,row=busy?-1:hubRow(aim);
  if(row!==HB.hover){HB.hover=row;HB.dirty=true;}
  G.hint+=((row>=0&&locked?1:0)-G.hint)*Math.min(1,dt*8);
  const cur=locked?'':row>=0?'pointer':'default';if(cur!==HB.cur){HB.cur=cur;canvas.style.cursor=cur;} // with the pointer free you can simply point at a line
}
function hubGo(i){
  if(WK.obj){WK.obj=false;if(window.SCF_OBJ)SCF_OBJ(null);} // (the box of the waking stays in the hall)
  windOff();ttlOff();lsOff();canvas.style.cursor='';HB.cur='';G.hint=0;
  const go=HUB_ROWS[i].go;
  // ask the place to put you back where you last were in it (js/resume.js; noted only when you left it)
  const ticket=(to)=>{try{sessionStorage.setItem('scfResume',JSON.stringify({k:go,to,t:Date.now()}));}catch(e){}};
  if(go==='pool'||go==='river'||go==='mirror')ticket('playroom.html');else if(go==='moon')ticket('moonstation.html');
  // the CINEMA line takes you straight into the projection booth (user 2026-12-13; js/store.js), not to where you were: every other way in is unchanged
  if(go==='cinema'){try{sessionStorage.setItem('scfBooth',String(Date.now()));}catch(e){}}
  if(go==='pool'){(window.scfGo?scfGo('playroom.html'):(location.href='playroom.html'));return;} // the playroom and its pool are a page of their own
  if(go==='moon'){(window.scfGo?scfGo('moonstation.html'):(location.href='moonstation.html'));return;} // the Moon's station, a page of its own
  if(go==='cinema'){(window.scfGo?scfGo('playroom.html#cinema'):(location.href='playroom.html#cinema'));return;} // the cinema's hall, just inside its top exit door (by the projection booth's door): through the river hall's white door on the playroom's page
  if(go==='river'){(window.scfGo?scfGo('playroom.html#river'):(location.href='playroom.html#river'));return;} // the river hall up the shaft over the size gun is built into the playroom's page
  if(go==='mirror'){(window.scfGo?scfGo('playroom.html#mirror'):(location.href='playroom.html#mirror'));return;} // the PS2 reflection behind the glass at the end of the playroom's low pink tube, built into the playroom's page
  // the rest are on this same page, and going to one counts as arriving there (js/resume.js): the hall is noted, then that place is looked up.
  // (The store puts you back itself, in js/store.js: it is told this is such an arrival and takes its own note.)
  let back=null;if(window.SCF_RESUME){SCF_RESUME.note();SCF_RESUME.arrive(go);if(go!=='store')back=SCF_RESUME.take([go]);}
  hubIn(go,back&&back.rec);
}
// into the first chamber's page from the hall; rec: where you last were in that place (js/resume.js), or nothing for its usual start
function hubIn(go,rec){
  // both of the others are in the first chamber, on this same page
  Snd.mute=false;if(Snd.ctx){Snd.master.gain.setTargetAtTime(0.9,Snd.ctx.currentTime,0.5);Snd.pad.gain.setTargetAtTime(0.05,Snd.ctx.currentTime,0.5);}
  G.shock=0;G.fovAdd=0;G.fall=0;G.told=false;loadLevel(0);G.fade=1;G.mode='play';
  if(go==='room'&&rec)resumeRoom(rec);
  if(go==='ladder'){if(!(rec&&resumeLadder(rec)))toLadder(LADDER_MID);} // (the pool below is built once you are deep in its water: diveFx, js/level1.js)
  if(go==='bounce'||go==='store'){toLadder(LADDER_MID);hubWarp(go,rec);}
}
// The bounce house and the store are reached through the inverted pool (js/poolflip.js, which loads them both). Wait behind the white
// until the pool and that place are built, then go down into the pool and straight through its ENTER hole (window.__poolWarpTo).
function hubWarp(go,rec){
  const ready=()=>window.__poolReady&&(go==='bounce'?(window.__bounceReady||window.__bounceFailed):(window.__storeReady||window.__storeFailed));
  const hold=()=>{
    if(G.mode!=='play')return;                        // gone somewhere else meanwhile
    if(!ready()){G.fade=1;requestAnimationFrame(hold);return;}
    window.__poolWarpTo=go;poolHandOver();
    if(rec&&go==='bounce'&&window.__bouncePut)window.__bouncePut(rec); // and on from its crawl tube to where you last were in it
  };
  poolPreload();hold();
  if(window.SCF_LOADING&&!ready())SCF_LOADING.wait(()=>(ready()&&G.mode==='pool')||(G.mode!=='play'&&G.mode!=='pool'),{fadeIn:0});
}
// level1.html#store-exit: out of the store's back corridor on a page without the pool (js/store.js, reached from the river hall through the
// cinema). Down the ladder into the inverted pool, and out of the store's tunnel into it, walking away from the store.
function storeExitWarp(){
  G.shock=0;G.fovAdd=0;G.fall=0;G.told=false;loadLevel(0);G.fade=1;G.mode='play';toLadder(LADDER_MID);
  const ready=()=>window.__poolReady&&(window.__storeReady||window.__storeFailed); // the pool and the store behind its hole (the pool loads it next)
  const hold=()=>{if(G.mode!=='play')return;if(!ready()){G.fade=1;requestAnimationFrame(hold);return;}window.__poolWarpOut='store';poolHandOver();};
  poolPreload();hold(); // the pool is no longer loaded by getting on the ladder (level1.js), so load it here, or this waits for ever on a white screen
  if(window.SCF_LOADING)SCF_LOADING.need(()=>(ready()&&G.mode==='pool')||(G.mode!=='play'&&G.mode!=='pool'));
}
/* ---------- back where you left off (js/resume.js) ---------- */
// These pages hold several places: the hall, the checkered rooms, the ladder, the bounce house (through the inverted pool), the store, the stair void.
// Where you are is noted only as you leave (the G book's Level select, a line on the white screen, closing or reloading the tab), and a line on
// the screen, Continue or a reload puts you back there. Not noted (the last good note stands) on the main menu, under the hall's title, backing
// through a window, through the red door, in the void's long fall or its questions. Mid-roll over a staircase, the spot before the roll is noted;
// in the air, the ground under you; in the inverted pool, which has no line of its own, the ladder just above its water.
const RS_KEYS=['hub','room','ladder','bounce','store','stairs'],rsNum=v=>typeof v==='number'&&isFinite(v);
function resumeWhere(){
  const m=G.mode;
  if(m==='hub')return HB.menu||HB.title>=0?null:{key:'hub',x:HB.x,y:0,z:HB.z,yaw:P.yaw,pitch:P.pitch};
  if(m==='void'){if(Qs.i>=0||G.plunge||!VD)return null;let y=V.y;if(!V.on){const g=vGround(V.x,V.z,V.y);if(!(V.y-g<VH))return null;y=g;}
    return {key:'stairs',x:V.x,y,z:V.z,yaw:P.yaw,pitch:P.pitch};}
  if(m==='pool'){
    if(window.__bounce&&window.__bounce.on&&window.__bounceWhere)return window.__bounceWhere();
    if(window.__store&&window.__store.on)return typeof window.__storeNote==='function'?window.__storeNote():null; // the store's own (js/store.js)
    const M=G.M;return M?{key:'ladder',x:M.cx,y:WAT_Y+0.5,z:M.cz,yaw:Math.atan2(M.lx,M.lz),pitch:0.3,cu:WAT_Y+0.5,li:G.li,seed:G.seed}:null;}
  if(m!=='play'||!lvl||xing)return null;
  if(G.climb)return G.M?{key:'ladder',x:G.M.cx,y:G.cu,z:G.M.cz,yaw:P.yaw,pitch:P.pitch,cu:G.cu,li:G.li,seed:G.seed}:null;
  const f=flip,M=G.plucked?G.M:null,bits=(a,on)=>a.reduce((s,o,i)=>on(o)?s+2**i:s,0);
  return {key:'room',x:f?f.x0:P.x,y:0,z:f?f.z0:P.z,yaw:P.yaw,pitch:P.pitch,li:G.li,seed:G.seed,g:P.g,w:P.w,small:P.small?1:0,
    orbs:bits(G.orbs,o=>o.got),md:bits(G.mdoors,d=>d.opened),door:G.doorOpen?1:0,told:G.told?1:0,lc:M?M.c:-1,lw:M?M.w:0,lnx:M?M.nx:0,lnz:M?M.nz:0};
}
if(window.SCF_RESUME)SCF_RESUME.provide(resumeWhere);
function rsMaze(r){const li=rsNum(r.li)&&r.li>=0&&r.li<1000?Math.floor(r.li):G.li,seed=rsNum(r.seed)?r.seed:G.seed;if(li!==G.li||seed!==G.seed)loadLevel(li,seed);}
// the hall: anywhere on the grass, never inside the screen
function resumeHub(r){
  if(!rsNum(r.x)||!rsNum(r.z))return false;
  HB.x=wd(r.x,HP);HB.z=wd(r.z,HP);HB.y=0;HB.vy=0;if(Math.abs(HB.x)<SW+0.3&&Math.abs(HB.z)<ST+0.3)HB.z=HUB_Z;
  P.yaw=rsNum(r.yaw)?r.yaw:0;P.pitch=rsNum(r.pitch)?clamp(r.pitch,-1.46,1.46):0;return true;
}
// a checkered room: the same chamber with what had been done in it (planets, little doors, the red door, the moon and its ladder), your size,
// which way up and which side of the glass. A spot off the map or over a hole in what you stand on: the chamber's start instead.
function resumeRoom(r){
  if(!rsNum(r.x)||!rsNum(r.z))return false;
  rsMaze(r);
  const bit=(m,i)=>rsNum(m)&&Math.floor(m/2**i)%2===1;
  G.orbs.forEach((o,i)=>{if(bit(r.orbs,i)&&!o.got){o.got=true;o.t=1;o.slot=G.got++;}});
  G.mdoors.forEach((d,i)=>{if(bit(r.md,i)){d.opened=true;d.open=1;}});
  if(r.door){G.doorOpen=true;G.door=1;}G.told=!!r.told;
  P.small=!!r.small;P.size=P.small?0.28:1;SCF_SAVE.set('small',P.small);if(window.SizeGun&&SizeGun.refresh)SizeGun.refresh();
  const x0=P.x,z0=P.z,yaw0=P.yaw;
  P.x=r.x;P.z=r.z;P.g=r.g<0?-1:1;P.w=r.w?1:0;P.jy=0;P.vy=0;P.vx=P.vz=P.av=0;P.cr=0;
  P.yaw=rsNum(r.yaw)?r.yaw:P.yaw;P.pitch=rsNum(r.pitch)?clamp(r.pitch,-1.46,1.46):0;
  const c=curCell();if(c<0||blockedAt(lvl,c,P.g>0?0:1,P.w)){P.x=x0;P.z=z0;P.g=1;P.w=0;P.yaw=yaw0;P.pitch=0;}
  if(rsNum(r.lc)&&r.lc>=0&&r.lc<lvl.W*lvl.H&&Math.abs(r.lnx|0)+Math.abs(r.lnz|0)===1){ // the moon had been taken: the ladder is down where it was, the ceiling open over it
    const W=lvl.W,lc=r.lc|0,nx=r.lnx|0,nz=r.lnz|0;G.M={c:lc,w:r.lw?1:0,cx:(lc%W+0.5)*CELL,cz:(((lc/W)|0)+0.5)*CELL,nx,nz,lx:-nz,lz:nx,th:Math.atan2(-nz,nx)};
    G.plucked=true;G.pk=-1;G.hit=true;G.crack=1;G.opening=true;G.open=1;G.hold=1;}
  G.cool=0.6;bakeLight();return true;
}
// the ladder (and the black stair it turns into): the same height on it, kept out of the deep water and short of the stair's end
function resumeLadder(r){
  if(!rsNum(r.cu))return false;
  rsMaze(r);toLadder(clamp(r.cu,WAT_Y+0.5,rocketGone()?LH:UEND-1.5)); // (the stair is gone once the rocket has flown: no further than the landing)
  if(rsNum(r.yaw))P.yaw=r.yaw;if(rsNum(r.pitch))P.pitch=clamp(r.pitch,-1.46,1.46);return true;
}
// the stair void: only onto something to stand on, with nothing in the way
function resumeVoid(r){
  if(!rsNum(r.x)||!rsNum(r.y)||!rsNum(r.z)||!VD)return false;
  const x=r.x-VPX*Math.floor(r.x/VPX),z=r.z-VPZ*Math.floor(r.z/VPZ),y=r.y-VPY*Math.floor(r.y/VPY),g=vGround(x,z,y+0.3);
  if(!(Math.abs(g-y)<0.5)||vBlocked(x,z,g))return false;
  V.x=x;V.z=z;V.y=g;V.vy=0;V.on=true;V.air=0;P.yaw=rsNum(r.yaw)?r.yaw:P.yaw;P.pitch=rsNum(r.pitch)?clamp(r.pitch,-1.46,1.46):0;return true;
}
// at start-up (js/main.js), when this is an arrival that asks for it (Continue, Load Game, a reload): whichever of these places was noted last
function resumeBoot(){
  if(!window.SCF_RESUME||HB.menu)return;
  const got=SCF_RESUME.take(RS_KEYS);if(!got)return;const k=got.key,r=got.rec;
  if(k==='hub'){if(G.mode!=='hub')enterHub();resumeHub(r);}
  else if(k==='stairs'){if(rocketGone()){if(G.mode!=='hub')enterHub();}else{if(G.mode!=='void')enterVoid();resumeVoid(r);}} // the grey stairs are gone once the rocket has flown: the field instead
  else if(k==='room'&&G.mode==='play')resumeRoom(r);
  else{if(k==='store')SCF_RESUME.arrive('store');hubIn(k,k==='store'?null:r);} // (the store takes its own note, js/store.js, only when told it is an arrival there)
}
function tickHub(dt){
  if(WK.t>=0)wakeTick(dt);
  if(HB.fl>=0){HB.fl+=dt;if(HB.fl>3)HB.fl=-1;}
  if(HB.pcOn<1&&SCF_SAVE.get('pcPower'))HB.pcOn=Math.min(1,HB.pcOn+dt/1.6); // the computer has just been given power (js/hubpc.js): its light comes up
  if(HB.title>=0&&!(window.SCF_LOADING&&SCF_LOADING.active)){HB.title+=dt;if(HB.title>=TTL_END){ttlOff();SCF_SAVE.set('titleSeen',true);}else ttlDraw(HB.title);}
  if(HB.title>=0)G.fade=1; // daylight waits behind the black until the name has been and gone
  else if(HB.pick<0){if(G.fade>0)G.fade=Math.max(0,G.fade-dt/2.6);} // out of the white, the way eyes take a moment in daylight
  else{HB.pt+=dt;
    const b=HB.pt<0.5?Math.floor(HB.pt*12)%2:0;if(b!==HB.blink){HB.blink=b;HB.dirty=true;}
    if(HB.pt>0.5)G.fade=Math.min(1,G.fade+dt/1.1); // and back into it
    if(G.fade>=1&&!HB.gone){HB.gone=true;hubGo(HB.pick);if(G.mode!=='hub')return true;}}
  updateHub(dt);lsWatch(dt);return true;
}
/* ---------- what the engine asks of this scene ---------- */
function cameraHub(){const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(P.pitch),sp=Math.sin(P.pitch);
  if(WK.t>=0)return wakeCam();
  return {eye:[HB.x,HB.y+eyeH(),HB.z],F:[fx*cp,sp,fz*cp],U:[-fx*sp,cp,-fz*sp],g:1};}
/* ---------- waking on the grass ---------- */
// Only when the page is opened as hub.html#wake (the end of js/earthfall.js: the pod is hit, black). Out of the black the eyes open, shut
// and open again: you are lying on your back in the grass, looking up at the sky, head a little to one side. Then you get up, and it is
// the hall as always. Opened any other way, none of this runs (WK.t stays -1).
const WK={t:location.hash==='#wake'?0:-1,lid:null,obj:false},WK_UP=4.2,WK_LEN=3.2,WK_FREE=6.4;
if(WK.t>=0){WK.lid=document.createElement('div');WK.lid.style.cssText='position:fixed;inset:0;background:#000;z-index:9;pointer-events:none';document.body.appendChild(WK.lid);}
function wakeTick(dt){
  if(G.mode!=='hub'||HB.menu){wakeEnd();return;}
  if(HB.title>=0||(window.SCF_LOADING&&SCF_LOADING.active))return; // the eyes stay shut until the hall is there (and, the first time, until the name has been and gone)
  if(WK.t===0){try{history.replaceState(null,'',location.pathname);}catch(e){}P.yaw=0.30;}
  G.fade=0;WK.t+=dt;const t=WK.t,st=(a,b)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};
  if(WK.lid)WK.lid.style.opacity=String(t<2.0?1-0.78*st(0.6,2.0):t<2.5?0.22+0.72*st(2.0,2.5):0.94*(1-st(2.5,3.7)));
  if(t>=WK_UP+WK_LEN){wakeEnd();wakeCall();}
}
// On your feet, with the wreck in front of you and the white screen behind: the screen falters twice and surges, once, and its light goes out
// over the red grass past you. And the box on the left says what is still to be done (the lines of js/levelobj.js, which has them only once the
// Spire has turned you away: rootBlocked).
function wakeCall(){
  HB.fl=0;Snd.noise(0.05,2400,2,0.05);Snd.tone(118,0.34,'square',0.014);Snd.tone(660,0.09,'square',0.035,0.46,true);Snd.tone(990,0.16,'square',0.03,0.54,true);
  wakeObj();
}
function wakeObj(){
  const B=window.SCF_BREACH,O=window.SCF_OBJ;if(!B||!O||SCF_SAVE.get('rootBlocked'))return;
  if(B.canUpload()){if(WK.obj)O.done();WK.obj=false;return;}
  const left=[];if(!B.has('pool'))left.push('The pool hall is still dry.');if(!B.has('sat'))left.push('Something above the moon is still broadcasting.');if(!B.has('hub'))left.push('There is still a top to the stairs.');
  WK.obj=true;O('Break another hook in the stamp',left.join(' '));
}
window.addEventListener('scf-breach',()=>{if(WK.obj)wakeObj();});
// how the screen stands in that flicker (uFl)
function wakeFlash(){
  const t=HB.fl;if(t<0)return 0;if(reducedMotion)return 0.6*Math.sin(Math.PI*clamp(t/2.4,0,1));
  if(t<0.10||(t>0.24&&t<0.42))return -0.62;return t<0.42?0:Math.min(1,(t-0.42)/0.06)*Math.exp(-Math.max(0,t-0.75)/0.5);
}
function wakeEnd(){WK.t=-1;if(WK.lid){WK.lid.remove();WK.lid=null;}}
function wakeCam(){
  const u=clamp((WK.t-WK_UP)/WK_LEN,0,1),k=u*u*(3-2*u),pt=clamp(P.pitch+(0.85+0.015*Math.sin(WK.t*1.3))*(1-k),-1.5,1.5),rl=0.42*(1-k);
  const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),cp=Math.cos(pt),sp=Math.sin(pt),F=[fx*cp,sp,fz*cp],U0=[-fx*sp,cp,-fz*sp],R=cross(F,U0),c=Math.cos(rl),s=Math.sin(rl);
  return {eye:[HB.x,HB.y+0.24+(eyeH()-0.24)*k,HB.z],F,U:[U0[0]*c+R[0]*s,U0[1]*c+R[1]*s,U0[2]*c+R[2]*s],g:1};}
// The whole scene, left in FB.s2 for the engine to develop.
function sceneHub(C,VP,fovy,asp,time){
  if(HB.dirty)hubPaint();
  const m=HB.prog,tf=Math.tan(fovy/2),Rt=cross(C.F,C.U);HB.tf=tf;HB.asp=asp;
  gl.bindFramebuffer(gl.FRAMEBUFFER,FB.s2.fb);gl.viewport(0,0,FB.lw,FB.lh);gl.disable(gl.DEPTH_TEST);gl.useProgram(m.p);
  gl.uniform3f(m.u.uR,Rt[0]*tf*asp,Rt[1]*tf*asp,Rt[2]*tf*asp);gl.uniform3f(m.u.uU,C.U[0]*tf,C.U[1]*tf,C.U[2]*tf);gl.uniform3fv(m.u.uF,C.F);
  gl.uniform3fv(m.u.uEye,C.eye);gl.uniform1f(m.u.uTime,time%4096);bindTex(0,HB.tex,m.u.uScr);
  gl.uniform1f(m.u.uPC,HB.pcOn);gl.uniform1f(m.u.uFl,wakeFlash());
  {const gb=window.SCF_GB;if(m.u.uGBox){gl.uniform1f(m.u.uGBox,gb?gb.r:0);gl.uniform1f(m.u.uGMag,gb?gb.mag:0);gl.uniform1f(m.u.uGSky,gb?gb.sky:0);}} // js/glitch.js
  gl.bindVertexArray(vaoSky);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(vao);
}
/* ---------- choosing ---------- */
// Pointer captured: the click lands where the dot in the middle of the view is. Pointer free: it lands where the pointer is. A finger: where it taps.
canvas.addEventListener('mousedown',e=>{if(e.button!==0||G.mode!=='hub')return;if(locked)hubClick(null);else HB.down={x:e.clientX,y:e.clientY};});
window.addEventListener('mouseup',e=>{const d=HB.down;HB.down=null;if(d&&G.mode==='hub'&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)hubClick({x:d.x,y:d.y});});
canvas.addEventListener('mousemove',e=>{HB.mouse={x:e.clientX,y:e.clientY};});
canvas.addEventListener('mouseleave',()=>{HB.mouse=null;});
canvas.addEventListener('touchstart',e=>{const q=e.changedTouches[0];HB.tap={id:q.identifier,x:q.clientX,y:q.clientY,t:performance.now()};},{passive:true});
canvas.addEventListener('touchend',e=>{const a=HB.tap;HB.tap=null;if(!a||G.mode!=='hub')return;
  for(const q of e.changedTouches)if(q.identifier===a.id&&performance.now()-a.t<320&&Math.hypot(q.clientX-a.x,q.clientY-a.y)<12)hubClick({x:q.clientX,y:q.clientY});},{passive:true});
// the wheel, aimed at the screen, scrolls its lines (caught first, so it does not also switch what is in your hand)
let hubWheelT=0;
window.addEventListener('wheel',e=>{
  if(G.mode!=='hub'||HB.menu||HB.pick>=0||HB.title>=0||(window.SCF_G&&SCF_G.isOpen())||HUB_ROWS.length<=HUB_VIS||Math.abs(e.deltaY)<1)return;
  if(!hubOnScreen(locked?null:HB.mouse))return;
  e.stopPropagation();const now=performance.now();if(now-hubWheelT<120)return;hubWheelT=now;
  const t0=hubRows.top||0;hubRows.top=t0+(e.deltaY>0?1:-1);hubRows();if(hubRows.top!==t0){HB.hover=-1;Snd.tone(520,0.04,'square',0.02,0,true);}
},{capture:true,passive:true});
window.addEventListener('keydown',e=>{if(G.mode!=='hub'||e.repeat||e.ctrlKey||e.metaKey)return;if(e.code==='KeyE'||e.code==='Enter')hubClick(locked?null:HB.mouse);});
