// Every GLSL program in the game, as strings. engine.js compiles them.
// FS_MAIN is the one material shader for both scenes: vMat picks checker, cream, wood, olive, painted sky (14/16), the black stair (8-11), concrete (12/13).
'use strict';
const GLSL_COMMON=`
precision highp float;
uniform float uTime;uniform float uSink;
uniform vec3 uSkyH;uniform vec3 uSkyZ;uniform vec3 uCloud;uniform vec3 uGrass;uniform float uWorld;uniform float uMoon;uniform float uCrack;
const float TILE=0.5;
// uNoUnroll is never set, so it is always 0. Loops end at N+uNoUnroll: a bound the Direct3D shader compiler (Chrome/Edge on Windows)
// cannot see through, so it keeps each loop as a loop instead of copying its body out hundreds of times. Without this the sky shader
// took minutes to compile on Windows, the GPU process was killed, and the game said the browser had no WebGL2.
uniform int uNoUnroll;
const float BAYER[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
// 15-bit colour with ordered dither, quantised in sqrt space so the dark end keeps more steps
uniform float uLin; // 1 = write linear light, untouched (the mirror image in the floor is drawn this way, to be developed with the rest)
uniform float uReal; // 1 = the realistic look of the checkerboard rooms (level1.js sets it, and puts it back to 0 when it is done)
vec3 filmic(vec3 x){x=max(x,0.0);return clamp(x*(2.51*x+0.03)/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
vec3 finalize(vec3 c){ivec2 i=ivec2(gl_FragCoord.xy)&3;float b=(BAYER[i.y*4+i.x]+0.5)/16.0;
  if(uLin>0.5)return c;
  if(uReal>0.5)return filmic(c)+(b-0.5)/255.0;
  vec3 q=floor(sqrt(clamp(c,0.0,1.0))*31.0+b)/31.0;return q*q;}
const vec3 INK=vec3(0.055,0.06,0.11);
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float h31(vec3 p3){p3=fract(p3*.1031);p3+=dot(p3,p3.zyx+31.32);return fract((p3.x+p3.y)*p3.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<4+uNoUnroll;i++){s+=a*n2(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
// The mist under the ladder. Seen from above the roof there is no building and no ground: only this, thickest straight down. uSink is how far it has risen (0 none, 1 everything).
float mistK(vec3 d){return smoothstep(0.07,-0.30,d.y);} // how much of a line of sight is in it: none above the horizon
vec3 mistAt(vec3 d){
  float dy=max(-d.y,0.03);vec2 p=d.xz/dy; // where the line of sight would meet a level sheet below
  float n=fbm2(p*0.30+uTime*vec2(0.011,0.007))*0.62+fbm2(p*0.85-uTime*vec2(0.016,0.004))*0.38;
  float deep=smoothstep(0.05,0.95,-d.y);
  vec3 c=mix(vec3(0.33,0.31,0.35),vec3(0.17,0.165,0.19),deep*deep*(1.6-0.6*deep)); // paler where it catches the night's light, dimmer the further down you look
  return c*(1.0+0.55*(n-0.5)*smoothstep(0.03,0.28,-d.y)*(1.0-0.8*deep)); // it rolls near the horizon and has no features at all at the bottom
}
// The water under the deep ladder (level 1): a level sheet at uWat.x, coming up out of the mist as you go down (uWat.y 0..1).
// It is the inverted pool's water, seen from the side you are not meant to see it from.
uniform vec4 uWat;uniform vec3 uWc;
vec3 waterSurf(vec2 p,vec3 d){
  float n=fbm2(p*1.3+uTime*vec2(0.09,0.05))*0.6+fbm2(p*3.4-uTime*vec2(0.07,0.12))*0.4;
  float th=pow(1.0-abs(fbm2(p*2.2+n*1.5+uTime*0.06)*2.0-1.0),9.0); // bright threads, like light at the bottom of a pool
  vec3 c=mix(vec3(0.03,0.24,0.25),vec3(0.10,0.50,0.46),smoothstep(0.3,0.7,n));
  c+=vec3(0.55,0.95,0.85)*th*0.45;
  return c+vec3(0.10,0.16,0.15)*pow(1.0-clamp(-d.y,0.0,1.0),4.0);
}
vec3 waterIn(vec3 d){ // what is seen from inside it: dark below, the surface pale overhead
  return mix(vec3(0.025,0.16,0.17),vec3(0.12,0.48,0.45),smoothstep(-0.5,0.8,d.y))+vec3(0.45,0.85,0.75)*smoothstep(0.80,0.97,d.y)*0.35;
}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<4+uNoUnroll;i++){s+=a*n3(p);p=p*2.03+vec3(17.1,9.2,5.3);a*=.5;}return s;}

vec3 planetTex(vec3 n,float seed){
  vec3 p=n*1.9+seed*13.7;
  float w=fbm3(p*1.3);
  float f1=fbm3(p+vec3(0.,w*1.6,0.));
  float f2=fbm3(p*3.7+f1*2.5+7.);
  vec3 col=mix(vec3(0.40,0.11,0.08),vec3(0.71,0.25,0.15),smoothstep(0.30,0.62,f1));
  col=mix(col,vec3(0.89,0.51,0.34),smoothstep(0.50,0.74,f2)*0.7);
  col=mix(col,vec3(0.22,0.06,0.07),smoothstep(0.42,0.24,f2)*0.55);
  return col;
}
// ---- the realistic sky: a deep starfield with a faint galactic band, and planets lit from one side with an atmosphere at the limb ----
vec3 starLayer(vec3 d,float sc,float dens,float aa,float bright){
  vec3 p=d*sc;vec3 id=floor(p);vec3 f=fract(p)-0.5;float h=h31(id);
  vec3 o=vec3(h31(id+11.7),h31(id+25.3),h31(id+39.1))-0.5;float r=length(f-o*0.7);
  float sz=mix(0.025,0.07,h31(id+3.3)*h31(id+8.1));float w=min(aa*sc,0.08)+0.006;
  float s=(1.0-smoothstep(sz-w,sz+w,r))*step(1.0-dens,h)*sz*14.0;
  s*=0.85+0.15*sin(uTime*1.3+h*71.0);
  vec3 tint=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.86,0.70),h31(id+5.5));
  return tint*s*bright;}
vec3 spaceReal(vec3 d,float aa,vec3 off){
  vec3 dd=normalize(d+off*0.01);
  float band=exp(-pow(dot(dd,normalize(vec3(0.35,0.25,-0.9))),2.0)*9.0);  // the galactic band
  float neb=fbm3(dd*3.1+off)*0.7+fbm3(dd*7.3+off+4.0)*0.3;
  vec3 col=vec3(0.004,0.005,0.010)+vec3(0.020,0.022,0.034)*band*smoothstep(0.35,0.8,neb)+vec3(0.012,0.006,0.010)*smoothstep(0.55,0.9,neb)*band;
  col-=vec3(0.010)*band*smoothstep(0.55,0.75,fbm3(dd*11.0+off));          // dark dust lanes
  col=max(col,vec3(0.0));
  col+=starLayer(dd,90.0,0.30,aa,0.55)+starLayer(dd,170.0,0.40,aa,0.35)*(0.5+band)+starLayer(dd,38.0,0.12,aa,1.2);
  return col;}
vec3 planetTexR(vec3 n,float seed){
  float ty=mod(floor(seed),3.0);
  vec3 p=n*2.1+seed*13.7;
  if(ty==1.0){ // a gas giant: bands torn into eddies
    float w=fbm3(p*1.6)*0.6;float b=n.y*7.0+w*2.5+fbm3(p*4.0)*0.6;
    vec3 c=mix(vec3(0.62,0.48,0.36),vec3(0.86,0.74,0.58),0.5+0.5*sin(b));
    c=mix(c,vec3(0.45,0.30,0.22),smoothstep(0.55,0.95,sin(b*0.37+1.3))*0.6);
    return c*(0.85+0.3*fbm3(p*9.0));}
  // rock: highlands and maria, craters
  float w=fbm3(p*1.3);float f1=fbm3(p+vec3(0.,w*1.6,0.));float f2=fbm3(p*4.1+f1*2.0+7.);
  vec3 col=mix(vec3(0.30,0.10,0.07),vec3(0.62,0.26,0.16),smoothstep(0.30,0.65,f1));
  col=mix(col,vec3(0.78,0.52,0.38),smoothstep(0.55,0.8,f2)*0.55);
  if(ty==2.0)col=mix(vec3(0.55,0.58,0.62),vec3(0.85,0.86,0.88),smoothstep(0.3,0.7,f1))*(0.8+0.3*f2);
  vec3 q=n*7.0+seed;vec3 id=floor(q),fq=fract(q);float cr=0.0;
  for(int k=-1;k<=1+uNoUnroll;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(float(i),float(j),float(k));vec3 c=id+g;vec3 o=vec3(h31(c),h31(c+3.1),h31(c+7.7));
    float rr=0.12+0.25*h31(c+9.9),dd=length(fq-g-o)/rr;if(h31(c+1.7)>0.55)cr+=smoothstep(1.0,0.75,dd)*(smoothstep(0.55,0.95,dd)-0.6*smoothstep(0.8,0.0,dd));}
  return col*(1.0+0.35*cr);}
vec4 planetDiscR(vec3 d,vec3 pd,float ang,float seed,float aa){
  float c=dot(d,pd);if(c<cos(ang*1.12))return vec4(0.);
  vec3 t1=normalize(cross(pd,vec3(0.21,0.94,0.27)));vec3 t2=cross(pd,t1);
  vec2 q=vec2(dot(d,t1),dot(d,t2))/sin(ang);float r=length(q);if(r>1.10)return vec4(0.);
  vec3 L=normalize(vec3(-0.55,0.45,0.70));
  float w=aa/sin(ang)+0.003;
  if(r>1.0){float atm=exp(-(r-1.0)*28.0)*smoothstep(-0.2,0.6,dot(normalize(q),normalize(L.xy)));return vec4(vec3(0.55,0.65,1.0)*atm*0.5,atm*0.6);}
  float z=sqrt(max(0.,1.-r*r));vec3 n=vec3(q,z);
  vec3 col=planetTexR(n,seed);
  float lit=dot(n,L);float di=smoothstep(-0.08,0.35,lit)*(0.25+0.75*clamp(lit,0.0,1.0));
  col*=di*1.25+0.012;
  col+=vec3(0.45,0.55,0.9)*pow(1.0-z,3.0)*smoothstep(-0.3,0.5,lit)*0.45;     // the limb glows where the light grazes the air
  return vec4(col,1.-smoothstep(1.-w,1.+w,r));
}
vec3 spaceCol(vec3 d,float aa,vec3 off){
  if(uReal>0.5)return spaceReal(d,aa,off);
  vec3 col=mix(vec3(0.026,0.032,0.092),vec3(0.062,0.068,0.185),fbm3(d*2.3+3.+off));
  vec3 p=d*40.0+off;vec3 id=floor(p);vec3 f=fract(p)-0.5;float h=h31(id);
  vec3 o=vec3(h31(id+11.7),h31(id+25.3),h31(id+39.1))-0.5;
  float r=length(f-o*0.5);float sz=mix(0.05,0.115,h31(id+3.3));float w=min(aa*40.0,0.05)+0.004;
  float s=(1.0-smoothstep(sz-w,sz+w,r))*step(0.62,h);
  s*=0.78+0.22*sin(uTime*1.9+h*61.0);
  return mix(col,vec3(0.97,0.96,0.90),s);
}
vec4 planetDisc(vec3 d,vec3 pd,float ang,float seed,float aa){
  if(uReal>0.5)return planetDiscR(d,pd,ang,seed,aa);
  float c=dot(d,pd);if(c<cos(ang*1.06))return vec4(0.);
  vec3 t1=normalize(cross(pd,vec3(0.21,0.94,0.27)));vec3 t2=cross(pd,t1);
  vec2 q=vec2(dot(d,t1),dot(d,t2))/sin(ang);float r=length(q);if(r>1.03)return vec4(0.);
  float z=sqrt(max(0.,1.-r*r));vec3 n=vec3(q,z);
  vec3 col=planetTex(n,seed);
  float lit=clamp(dot(n,normalize(vec3(-0.55,0.45,0.70))),0.,1.);
  col*=0.40+0.80*lit;
  col=mix(col,vec3(0.09,0.03,0.05),smoothstep(0.90,1.0,r)*0.75);
  float w=aa/sin(ang)+0.003;
  return vec4(col,1.-smoothstep(1.-w,1.+w,r));
}
// The planets, in drawing order (later ones cover earlier ones): direction, angular radius, seed.
// 0-7 hang outside this world; 8-11 outside the far one (8 and 9 seen in the mirrored sky, 8 is the moon you can take in both).
vec3 skyPlanet(int i,out float ang,out float seed){
  if(i==0){ang=0.14;seed=1.0;return vec3(0.06,1.0,0.085);}      // the moon you can take: almost overhead, so it shows down a deep skylight
  if(i==1){ang=0.105;seed=2.0;return vec3(-0.50,0.72,-0.42);}
  if(i==2){ang=0.06;seed=3.0;return vec3(0.05,0.90,-0.62);}
  if(i==3){ang=0.27;seed=4.0;return vec3(0.95,0.10,0.30);}       // enormous ones low on every side, so that a window is usually full of one
  if(i==4){ang=0.20;seed=7.0;return vec3(-0.80,0.16,-0.60);}
  if(i==5){ang=0.32;seed=8.0;return vec3(-0.28,0.07,0.96);}
  if(i==6){ang=0.17;seed=9.0;return vec3(0.30,0.14,-0.95);}
  if(i==7){ang=0.44;seed=11.0;return vec3(0.20,-0.86,-0.40);}    // and one under the floor
  if(i==8){ang=0.14;seed=1.0;return vec3(0.06,1.0,0.085);}
  if(i==9){ang=0.105;seed=2.0;return vec3(-0.50,0.72,-0.42);}
  if(i==10){ang=0.46;seed=5.0;return vec3(-0.30,-0.80,0.52);}
  ang=0.15;seed=6.0;return vec3(0.90,0.12,-0.42);}
vec3 skyBase(vec3 d,float aa){
  // What is really outside is night, in every direction, above and below. The only daylight anywhere is paint on a wall.
  // On the far side of the windows: nothing but night in every direction, and the sky above is mirrored below.
  bool far=uWorld>0.5;
  vec3 sp=spaceCol(d,aa,far?vec3(4.0):vec3(0.));
  if(far)sp+=vec3(0.10,0.02,0.05)*smoothstep(0.35,0.0,abs(d.y))*(0.6+0.4*fbm2(d.xz*2.0));
  vec3 m=vec3(d.x,abs(d.y),d.z);
  int i0=far?8:0,i1=far?12:8;
  // one planetDisc in a loop the compiler keeps as a loop (see uNoUnroll), not twelve copies of it
  for(int i=0;i<12+uNoUnroll;i++){if(i<i0)continue;if(i>=i1)break;
    float ang,seed;vec3 pd=normalize(skyPlanet(i,ang,seed));
    vec4 pl=planetDisc((i==8||i==9)?m:d,pd,ang,seed,aa);
    sp=mix(sp,pl.rgb,pl.a*((i==0||i==8)?uMoon:1.0));}
  return sp;
}
`;
const GLSL_SKY=`
// The sky breaks like a pane of glass, outward from where the moon was torn off: shards slip out of place, some go dark, some fall out.
vec3 skyCol(vec3 d,float aa){
  // skyBase is called once, either way: the compiler copies a function out at every call, and this one is large
  vec3 dd=d;float ax=aa,a=0.0,hh=0.0,e=1.0;
  if(uCrack>0.0){
    vec3 p=d*5.0,ip=floor(p),fp=fract(p),bid=vec3(0.0);float d1=9.0,d2=9.0;
    for(int k=-1;k<=1+uNoUnroll;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(float(i),float(j),float(k));
      vec3 o=vec3(h31(ip+g+3.1),h31(ip+g+17.7),h31(ip+g+41.3));float dl=length(g+o-fp);
      if(dl<d1){d2=d1;d1=dl;bid=ip+g;}else if(dl<d2)d2=dl;}
    e=d2-d1;hh=h31(bid+7.0);
    float reach=acos(clamp(dot(d,vec3(0.0597,0.9946,0.0845)),-1.0,1.0))/3.14159;
    a=clamp((uCrack*1.35-reach)/0.10,0.0,1.0);
    vec3 off=(vec3(h31(bid+1.3),h31(bid+2.7),h31(bid+5.1))-0.5)*0.34*a*(1.0+0.2*sin(uTime*0.7+hh*30.0));
    dd=normalize(d+off);ax=aa+0.002;}
  vec3 col=skyBase(dd,ax);
  if(uCrack>0.0){
    col*=1.0-0.6*a*hh;
    col=mix(col,vec3(0.0),a*step(0.74,hh)*smoothstep(0.5,1.0,a));
    float ln=1.0-smoothstep(0.0,0.03+aa*5.0,e);
    col=mix(col,mix(vec3(1.0,0.32,0.2),vec3(0.0),smoothstep(0.35,1.0,a)),ln*smoothstep(0.0,0.15,a));}
  return col;
}
`;
const VS_MAIN=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNrm;layout(location=2) in vec2 aUV;layout(location=3) in vec4 aEdge;layout(location=4) in float aMat;
uniform mat4 uVP;uniform mat4 uModel;
out vec3 vPos;out vec3 vNrm;out vec3 vObj;out vec2 vUV;out vec4 vEdge;flat out int vMat;
invariant gl_Position;
void main(){vec4 w=uModel*vec4(aPos,1.0);vPos=w.xyz;vObj=aPos;vNrm=mat3(uModel)*aNrm;vUV=aUV;vEdge=aEdge;vMat=int(aMat+0.5);gl_Position=uVP*w;}`;
// Only how far away things are, drawn before the checkerboard rooms themselves (level1.js): the costly material shader then runs once a pixel, for what
// is really seen there, not for every wall behind it. Glass (4) and the painted words (17) have holes in them and are left out.
const VS_DEPTH=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=4) in float aMat;
uniform mat4 uVP;uniform mat4 uModel;
invariant gl_Position;
void main(){vec4 w=uModel*vec4(aPos,1.0);gl_Position=uVP*w;int m=int(aMat+0.5);if(m==4||m==17)gl_Position=vec4(2.0,2.0,2.0,1.0);}`;
const FS_DEPTH=`#version 300 es
precision mediump float;
void main(){}`;
const FS_MAIN=`#version 300 es
`+GLSL_COMMON+`
in vec3 vPos;in vec3 vNrm;in vec3 vObj;in vec2 vUV;in vec4 vEdge;flat in int vMat;
uniform vec3 uCam;uniform float uG;uniform float uSeed;
uniform int uPass;uniform sampler2D uPrev;uniform highp sampler2D uPrevD;uniform vec2 uRes;
uniform sampler2D uLight;uniform vec2 uMaze;uniform vec3 uAmb;uniform vec3 uFog;uniform vec3 uOut;uniform vec3 uFwd;uniform float uHold;uniform float uNoFog;uniform float uBright;uniform float uWH;uniform vec4 uOpC;uniform float uOpK;uniform float uInk;uniform vec4 uCut;uniform sampler2D uWrit;
out vec4 o;
float checkerF(vec2 p,vec2 w){w=max(w,vec2(0.002));
  vec2 i=2.0*(abs(fract((p-0.5*w)*0.5)-0.5)-abs(fract((p+0.5*w)*0.5)-0.5))/w;return 0.5-0.5*i.x*i.y;}
vec3 matChecker(vec2 uv,vec2 fw){
  vec2 p=uv/TILE;vec2 w=fw/TILE;
  float lod=clamp(1.0-max(w.x,w.y)*2.2,0.0,1.0);
  vec2 q=p+((vec2(n2(p*1.1+11.0),n2(p*1.1+47.0))-0.5)*0.05+(vec2(n2(p*9.0+3.0),n2(p*9.0+71.0))-0.5)*0.014)*lod;
  float c=checkerF(q,w*1.25+0.014);
  vec2 id=floor(q);float tr=h21(id);
  float br=fbm2(vec2(q.x*2.2,q.y*8.0)+tr*31.0);
  float bl=fbm2(q*2.7+5.0);
  vec3 white=vec3(0.955,0.935,0.868)*(0.905+0.11*br*lod+0.03*(tr-0.5));
  white=mix(white,vec3(0.80,0.80,0.76),smoothstep(0.52,0.85,bl)*0.22*lod);
  vec3 black=vec3(0.050,0.058,0.125)+vec3(0.030,0.036,0.070)*smoothstep(0.42,0.80,br)*lod+0.010*(tr-0.5);
  white=mix(white,vec3(0.66,0.13,0.10)*(0.80+0.25*br*lod+0.05*(tr-0.5)),uWorld);
  black=mix(black,black.bgr*vec3(0.8,0.45,0.5),uWorld);
  return mix(black,white,c);
}
vec3 matCream(vec2 uv,vec3 n){
  float br=fbm2(vec2(uv.x*5.0,uv.y*17.0));
  vec3 c=abs(n.y)>0.5?vec3(0.925,0.895,0.770):(abs(n.x)>0.5?vec3(0.66,0.64,0.49):vec3(0.80,0.775,0.63));
  return c*(0.91+0.13*br);
}
vec3 matWood(vec2 uv,vec2 fw){
  float lod=clamp(1.0-max(fw.x,fw.y)*26.0,0.0,1.0);
  float g=fbm2(vec2(uv.x*2.5,uv.y*26.0));float k=fbm2(uv*3.0+9.0);
  float l=sin(uv.y*70.0+g*9.0+k*7.0)*lod;
  vec3 col=mix(vec3(0.50,0.17,0.11),vec3(0.73,0.31,0.20),smoothstep(-0.7,0.5,l));
  col=mix(col,vec3(0.87,0.53,0.38),smoothstep(0.55,1.0,l)*smoothstep(0.35,0.7,g)*0.8);
  col=mix(col,vec3(0.30,0.09,0.07),smoothstep(-0.75,-1.0,l)*0.6);
  return col;
}
vec3 matOlive(vec2 uv,vec2 fw){
  vec2 p=uv*2.1;vec2 wv=vec2(fbm2(p*1.2+3.0),fbm2(p*1.2+8.0));
  float v=fbm2(p+wv*1.3)*10.0;float l=abs(fract(v)-0.5);
  float w=max(fw.x,fw.y)*30.0+0.012;
  float line=1.0-smoothstep(0.045,0.045+w,l);
  vec3 base=vec3(0.565,0.545,0.335)*(0.92+0.14*fbm2(uv*7.0));
  return mix(base,vec3(0.29,0.28,0.15),line*0.85*clamp(1.25-w*2.2,0.25,1.0));
}
float sdBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.0))+min(max(d.x,d.y),0.0);}
vec3 matDoor(vec2 uv,vec2 fw){
  vec3 col=matWood(vec2(uv.y*0.55,uv.x*0.5)+3.0,fw.yx*0.55);
  float d=min(sdBox(uv-vec2(0.5,0.50),vec2(0.33,0.34)),sdBox(uv-vec2(0.5,1.47),vec2(0.33,0.37)));
  float w=max(fw.x,fw.y)*1.2+0.004;
  float line=1.0-smoothstep(0.014,0.014+w,abs(d));
  col*=d<0.0?0.90:1.04;
  return mix(col,vec3(0.22,0.06,0.05),line*0.8);
}

// ================= the realistic checkerboard rooms (uReal) =================
// polished marble tiles with grout, veined marble, varnished wood, brass; light: the baked pools as soft indirect light, contact shadow
// where walls meet floor and ceiling (uAO: one texel per cell, a wall on each side in r g b a), shafts of starlight falling through the
// openings in the roof (uSun: where the roof is open, 8 texels a cell) with dust lit up in them, and a true mirror image in the floor (uRefl).
uniform highp sampler2D uAO;uniform sampler2D uSun;uniform sampler2D uRefl;uniform float uReflOn;uniform vec2 uClip;uniform vec3 uSunCol;uniform float uCheap;
uniform float uPool; // 1 = the red room while its moon is still in the sky: moonPool
uniform float uGBox;uniform float uGMag;uniform float uGSeed; // story glitch (js/glitch.js): grey-box out to this many metres, the share of it in missing-texture magenta
const vec3 SUNL=vec3(0.0995,0.9926,0.0697);
float veins(vec2 p,float sc,float sharp){
  vec2 q=p*sc;vec2 wv=vec2(fbm2(q*0.55+3.1),fbm2(q*0.55+7.7));
  float f=fbm2(q*1.1+wv*2.4);float wd=0.9/sharp;
  return (1.0-smoothstep(0.0,wd,abs(f-0.5)))*(0.55+0.45*smoothstep(0.3,0.7,wv.x));}
// polished marble: 0 white (calacatta), 1 black (marquina, a little blue), red variants on the far side. One set of noise serves both.
vec3 marble(vec2 p,float black,float lod,float tileSeed){
  vec2 q=p+tileSeed*vec2(7.31,3.17);
  float cl=n2(q*1.6)*0.6+n2(q*5.0)*0.4;
  float v=veins(q,1.0,22.0)*lod,vf=(1.0-smoothstep(0.0,0.025,abs(n2(q*3.3+cl*3.0+v)-0.5)))*lod*0.8;
  vec3 wm=vec3(0.86,0.855,0.83)*(0.93+0.09*cl);
  wm=mix(wm,vec3(0.50,0.50,0.52),v*0.55);wm=mix(wm,vec3(0.62,0.60,0.58),vf*0.35);
  vec3 bm=vec3(0.020,0.023,0.040)*(0.8+0.5*cl);
  bm=mix(bm,vec3(0.62,0.62,0.64),vf*0.55);bm=mix(bm,vec3(0.30,0.30,0.34),v*0.30);
  vec3 rw=vec3(0.42,0.055,0.045)*(0.85+0.3*cl);rw=mix(rw,vec3(0.80,0.70,0.66),vf*0.5);rw=mix(rw,vec3(0.20,0.02,0.02),v*0.4);
  vec3 rb=vec3(0.018,0.008,0.012)*(0.8+0.5*cl);rb=mix(rb,vec3(0.55,0.22,0.20),vf*0.45);
  wm=mix(wm,rw,uWorld);bm=mix(bm,rb,uWorld);
  return mix(wm,bm,black);}
// the checker, as tiles of polished marble with a thin grout line; returns albedo, and roughness in r
vec3 realChecker(vec2 uv,vec2 fw,out float rough,out float grout,out vec2 tilt,float sq){
  vec2 p=uv/sq;vec2 w=fw/sq;float lod=clamp(1.0-max(w.x,w.y)*1.6,0.0,1.0);
  float c=checkerF(p,w*1.1+0.004);
  vec2 id=floor(p),f=fract(p);float th=h21(id+floor(sq*7.0));
  vec2 e=min(f,1.0-f)*sq;float gw=0.004,ge=max(fw.x,fw.y)*0.8+1e-4;
  grout=(1.0-smoothstep(gw,gw+ge,min(e.x,e.y)))*clamp(1.0-max(w.x,w.y)*6.0,0.0,1.0);
  vec3 col=marble(uv,1.0-c,lod,th);
  col=mix(col,vec3(0.10,0.10,0.11)*(1.0-uWorld*0.5),grout*0.85);
  tilt=(vec2(h21(id+3.3),h21(id+8.8))-0.5)*0.012;
  rough=mix(0.10,0.55,grout)+0.08*n2(uv*9.0);
  return col;}
vec3 realWood(vec2 uv,vec2 fw,out float rough){
  float lod=clamp(1.0-max(fw.x,fw.y)*26.0,0.0,1.0);
  float g=fbm2(vec2(uv.x*1.8,uv.y*22.0));float k=fbm2(uv*2.4+9.0);
  float ring=fract(uv.y*9.0+g*2.2+k*1.4);float l=smoothstep(0.0,0.6,ring)*smoothstep(1.0,0.75,ring);
  float pore=fbm2(vec2(uv.x*40.0,uv.y*300.0))*lod;
  vec3 col=mix(vec3(0.16,0.065,0.035),vec3(0.36,0.17,0.09),l*lod+0.5*(1.0-lod));
  col*=0.85+0.25*pore;rough=0.32+0.15*pore;return col;}
// how much of the open sky above a point gets down to it (the roof's openings, cast along the light)
vec2 sunUV(vec3 p){vec2 q=p.xz+SUNL.xz/SUNL.y*(uWH-p.y);return q/uMaze;}
float sunMask(vec3 p){vec2 uv=sunUV(p);if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0)return 0.0;return textureLod(uSun,uv,0.0).r;} // textureLod: no derivatives, so it may sit in a loop and a branch
vec4 wallsAt(vec2 xz){vec2 cid=floor(xz/2.0);ivec2 ts=textureSize(uAO,0);if(cid.x<0.0||cid.y<0.0||cid.x>=float(ts.x)||cid.y>=float(ts.y))return vec4(0.0);return texelFetch(uAO,ivec2(cid),0);}
float sunAt(vec3 p,vec3 n){
  float nl=dot(n,SUNL);if(nl<=0.0||p.y>uWH-0.05)return 0.0;
  float m=sunMask(p);if(m<=0.001)return 0.0;
  // a wall between the point and where its light comes in blocks it
  vec2 a=floor(p.xz/2.0),b=floor((p.xz+SUNL.xz/SUNL.y*(uWH-p.y))/2.0);
  if(a!=b){vec4 wb=wallsAt(p.xz);float bl=0.0;if(b.x>a.x)bl+=wb.g;if(b.x<a.x)bl+=wb.a;if(b.y>a.y)bl+=wb.b;if(b.y<a.y)bl+=wb.r;if(bl>0.5)return 0.0;}
  return m*nl;}
// the big moon's own light: a round orange patch straight under each whole opening in the ceiling it is seen through (level1.js: PD, where the
// moon stands; an opening hangs down to 3 m). The odd small holes of the roof have none.
float moonPool(vec3 p){
  vec2 q=p.xz+vec2(0.0600,0.0850)*(3.0-p.y),c=(floor(q*0.5)+0.5)*2.0;float r=length(q-c);if(r>0.98)return 0.0;
  vec2 u=c/uMaze,h=0.8/uMaze;float op=min(min(textureLod(uSun,u+h,0.0).r,textureLod(uSun,u-h,0.0).r),min(textureLod(uSun,u+vec2(h.x,-h.y),0.0).r,textureLod(uSun,u+vec2(-h.x,h.y),0.0).r));
  return op*(1.0-smoothstep(0.70,0.96,r))*(0.72+0.28*(1.0-r*r))*(0.82+0.30*n2(q*2.7+c));}
float aoAt(vec3 p,vec3 n){
  vec2 cp=p.xz+n.xz*0.06;vec4 wb=wallsAt(cp);vec2 f=cp-floor(cp/2.0)*2.0;
  float k=0.32,dN=max(f.y-0.07,0.0),dS=max(1.93-f.y,0.0),dW=max(f.x-0.07,0.0),dE=max(1.93-f.x,0.0);
  float ao=1.0;
  if(abs(n.y)>0.5){ao*=(1.0-0.55*wb.r*exp(-dN/k))*(1.0-0.55*wb.b*exp(-dS/k))*(1.0-0.55*wb.a*exp(-dW/k))*(1.0-0.55*wb.g*exp(-dE/k));}
  else{float y=clamp(p.y,0.0,uWH);ao*=(1.0-0.5*exp(-y/0.30))*(1.0-0.5*exp(-(uWH-y)/0.35));
    if(abs(n.x)>0.5)ao*=(1.0-0.5*wb.r*exp(-dN/k))*(1.0-0.5*wb.b*exp(-dS/k));else ao*=(1.0-0.5*wb.a*exp(-dW/k))*(1.0-0.5*wb.g*exp(-dE/k));}
  return ao;}
// dust in the shafts of light, gathered along the line of sight
float shafts(vec3 cam,vec3 V,float dist){
  float L=min(dist,26.0),j=fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime*7.0)*vec2(31.0,17.0),vec2(0.06711056,0.00583715))));
  float s=0.0;for(int i=0;i<7+uNoUnroll;i++){vec3 p=cam+V*(L*(float(i)+j)/7.0);if(p.y>0.0&&p.y<uWH)s+=sunMask(p);}
  return s/7.0*L;}
void main(){
  // second pass: only what lies beyond a window pane, seen through it
  if(uPass==1){vec2 sc=gl_FragCoord.xy/uRes;if(texture(uPrev,sc).a>0.5)discard;if(gl_FragCoord.z<=texture(uPrevD,sc).r+1e-6)discard;}
  if(uClip.y!=0.0&&(vPos.y-uClip.x)*uClip.y<0.012)discard; // the mirror image in the floor: only what stands above it
  // the shadow that walks into the window: no surface, only black, fraying at its outline; two pale eyes (uInk: opacity; 2 + opacity for the eyes).
  // It walks through a wall from one world into the other, so each world draws only the part on its own side of that wall (uCut).
  if(uInk>0.0){
    if(uCut.w!=0.0&&uCut.w*(dot(uCut.xy,vPos.xz)-uCut.z)<0.0)discard;
    bool eye=uInk>1.5;float op=eye?uInk-2.0:uInk;
    float gr=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(uTime*20.0)*vec2(5.3,7.7),vec2(0.06711056,0.00583715))));
    float rim=abs(dot(normalize(vNrm),normalize(vPos-uCam)));
    if(gr>op*(eye?1.0:smoothstep(0.0,0.45,rim)*1.3))discard;
    o=vec4(finalize(eye?vec3(1.0,0.96,0.88):vec3(0.004,0.004,0.008)),1.0);return;}
  // the roof all round comes apart checker tile by checker tile, from the middle outward; each tile stutters in and out before it is gone
  if(uOpK>0.0&&vMat<8&&vPos.y>uWH-0.13&&vPos.y<uWH+0.5){vec2 q=vPos.xz-uOpC.xy;
    if(abs(q.x)<2.93&&abs(q.y)<2.93){vec2 id=floor(q/0.5);float hh=h21(id+31.0);
      float r=hh*0.5+length((id+0.5)*0.5)/4.2*0.55,k=uOpK*1.15;
      if(r<k||(r<k+0.14&&fract(sin(floor(uTime*18.0)*12.9+hh*91.0)*437.5)>0.45))discard;}}
  vec3 n=normalize(vNrm);vec3 Vv=vPos-uCam;float dist=length(Vv);vec3 V=Vv/dist;
  // climbing out through the roof, the building goes: first it greys into the mist, then it is not there (a dissolve, grain by grain)
  bool sinks=uSink>0.0&&uNoFog<0.5&&(vMat<8||vMat>11);
  if(sinks){float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));if(ign<smoothstep(0.40,1.0,uSink))discard;}
  vec2 fw=max(abs(dFdx(vUV)),abs(dFdy(vUV)));float aa=length(fwidth(V));
  float e=min(min(vEdge.x,vEdge.y),min(vEdge.z,vEdge.w));float fe=fwidth(e);
  vec3 col;bool lit=true,glow=false;float pd=-1.0,pfd=1.0; // pd, pfd: how far outside a painted arch (16), and how fast that changes, for the realistic checker round it
  if(vMat==0)col=matChecker(vUV,fw);
  else if(vMat==1)col=matCream(vUV,n);
  else if(vMat==2)col=matWood(vUV,fw);
  else if(vMat==3)col=matOlive(vUV,fw);
  else if(vMat==4){col=uFog*1.6;lit=false;}
  else if(vMat==5&&uReal>0.5){ // a moon, or a planet hanging in a well: a small world lit from one side, its own faint glow, air at the rim
    vec3 on=normalize(vObj);bool giant=uSeed>=100.0;
    col=planetTexR(on,giant?3.0*floor(uSeed)+1.0+fract(uSeed):3.0*floor(uSeed)+fract(uSeed));
    vec3 Lp=normalize(vec3(-0.45,0.65,0.55));float l=dot(n,Lp),rim=1.0-abs(dot(n,V));
    col=col*(0.10+1.25*smoothstep(-0.15,0.7,l))+col*0.22;
    col+=(giant?vec3(0.55,0.65,0.95):vec3(1.0,0.45,0.25))*pow(rim,3.0)*(0.25+0.6*smoothstep(-0.3,0.6,l));lit=false;
  }
  else if(vMat==5){
    col=planetTex(normalize(vObj),uSeed);
    float l=clamp(dot(n,normalize(vec3(-0.45,0.65,0.55))),0.0,1.0);
    float rim=1.0-abs(dot(n,V));
    col=col*(0.95+0.9*l)+vec3(0.55,0.16,0.08)*pow(1.0-rim,2.0)*0.6;
    col=mix(col,vec3(1.0,0.45,0.25),smoothstep(0.55,1.0,rim)*0.55);lit=false;
  }
  else if(vMat==6)col=matDoor(vUV,fw);
  else if(vMat==17){vec4 wt=texture(uWrit,vUV);if(wt.a<0.4)discard;col=wt.rgb;} // the words painted on the first chamber's wall
  else if(vMat==8){col=vec3(0.0);lit=false;} // the stairwell walls: no surface at all, only black
  else if(vMat==9)col=vec3(0.50,0.47,0.46);
  else if(vMat==10){col=vec3(1.0,0.98,0.94);lit=false;} // the door of light at the very top
  else if(vMat==11)col=vec3(0.80,0.74,0.70); // the ladder
  else if(vMat==14||vMat==16){ // paint: blue sky, cloud and a strip of meadow, flat on the wall. It is brighter than the room: it gives off the day it shows.
    float y0=0.0,yT=uWH,d=-1.0;
    if(vMat==16){ // only inside the outline of an arch; the rest of the wall stays checker
      float lx=(fract(vUV.x*0.5)-0.5)*2.0;
      float hs=h21(vec2(floor(vUV.x*0.5),floor(dot(vPos.xz,abs(n.xz))*0.5+0.25))+7.7);
      float r=0.50+0.28*fract(hs*7.0);y0=hs<0.45?0.0:(hs<0.8?0.9:2.3);float ys=y0+1.3+2.4*fract(hs*13.0);yT=ys+r;
      d=vUV.y<ys?max(abs(lx)-r,y0-vUV.y):length(vec2(lx,vUV.y-ys))-r;
      float fd=fwidth(d)+1e-4;pd=d;pfd=fd;
      col=mix(vec3(0.925,0.895,0.770),matChecker(vUV,fw),smoothstep(0.06,0.06+fd,d)); // a cream surround
      col=mix(col*0.14,col,smoothstep(0.0,fd*1.5,abs(d-0.06)-0.006));
    }
    if(d<=0.0){lit=false;
      vec3 sk;
      if(uWorld>0.5){ // on the far side the same paint shows night
        vec2 p=vUV*5.0,id=floor(p),f=fract(p)-0.5;float h=h21(id+3.7);
        float rr=length(f-(vec2(h21(id+11.1),h21(id+23.3))-0.5)*0.6);
        sk=mix(mix(vec3(0.030,0.034,0.100),vec3(0.075,0.060,0.180),fbm2(vUV*0.9)),vec3(0.97,0.96,0.90),(1.0-smoothstep(0.035,0.075,rr))*step(0.5,h));
      }else if(uReal>0.5){glow=true; // trompe-l'oeil: a real summer sky over far hills and a field
        float hh=clamp((vUV.y-y0)/(yT-y0),0.0,1.0);
        vec3 zen=uSkyZ*0.85,hor=mix(uSkyH,vec3(0.95),0.15);
        sk=mix(hor,zen,pow(smoothstep(0.18,1.0,hh),0.7));
        vec2 q=vec2(vUV.x*0.45+uTime*0.006,vUV.y*0.9);
        float cd=fbm2(q*1.1+7.3)*0.62+fbm2(q*3.3+1.7)*0.28+n2(q*9.0)*0.10;
        float band=smoothstep(0.30,0.45,hh)*(1.0-smoothstep(0.88,0.99,hh));
        float cl=smoothstep(0.44,0.62,cd)*band,sh=smoothstep(0.48,0.75,fbm2(q*1.1+7.3+vec2(0.03,-0.05))*0.62+fbm2(q*3.3+1.75)*0.28);
        sk=mix(sk,mix(uCloud*1.25,uCloud*vec3(0.55,0.58,0.66),sh*0.85),cl);
        float base=y0+min(0.92,(yT-y0)*0.28);
        float hills=base+0.10+0.16*fbm2(vec2(vUV.x*0.6,3.0))+0.05*n2(vec2(vUV.x*3.0,1.0));
        sk=mix(sk,mix(vec3(0.36,0.45,0.55),hor,0.45),1.0-smoothstep(hills-0.006,hills+0.006,vUV.y)); // far hills, blue with distance
        float ridge=base+0.03+0.05*fbm2(vec2(vUV.x*1.7,9.0));
        vec3 fld=mix(vec3(0.10,0.22,0.07),vec3(0.30,0.40,0.14),fbm2(vec2(vUV.x*2.0,vUV.y*14.0)))*uGrass;
        fld=mix(fld,mix(vec3(0.40,0.48,0.40),hor,0.5),smoothstep(base-0.25,ridge,vUV.y)*0.45);
        sk=mix(sk,fld,1.0-smoothstep(ridge-0.005,ridge+0.005,vUV.y));
      }else{glow=true;
        float hh=clamp((vUV.y-y0)/(yT-y0),0.0,1.0);
        sk=mix(uSkyH,uSkyZ,smoothstep(0.15,1.0,hh));
        vec2 q=vec2(vUV.x*0.62+uTime*0.008,vUV.y*1.30);
        float cn=fbm2(q*1.25+7.3),band=smoothstep(0.20,0.34,hh)*(1.0-smoothstep(0.84,0.98,hh));
        float cl=smoothstep(0.50,0.56,cn*(0.66+0.46*band))*band;
        float nu=fbm2(q*1.25+7.3+vec2(0.0,0.24));
        sk=mix(sk,mix(mix(uSkyZ,uCloud,0.64),uCloud,smoothstep(-0.05,0.06,cn-nu)),cl);
        float gy=y0+min(0.92,(yT-y0)*0.28)+0.03*sin(vUV.x*1.7)+0.015*sin(vUV.x*4.3+1.0); // the meadow, up to where a horizon would be
        vec3 gr=mix(vec3(0.13,0.50,0.24),vec3(0.20,0.64,0.29),smoothstep(0.0,0.9,vUV.y-y0))*uGrass;
        sk=mix(sk,gr,1.0-smoothstep(gy-0.012,gy+0.012,vUV.y));
      }
      col=vMat==16?mix(sk*0.14,sk,smoothstep(0.0,0.02,-d-0.004)):sk;
    }
  }
  else if(vMat==12||vMat==13){ // the stair void: bare concrete at a scale that has nothing to do with you
    float cn=fbm2(vUV*1.7)+0.5*fbm2(vUV*8.0)+0.9*fbm2(vUV*0.11);col=vec3(0.80)*(0.62+0.2*cn);lit=false;
    if(vMat==13){ // far flights: the steps are drawn on, not built
      float q=vUV.x/0.75,fq=fwidth(q),k=clamp(1.0-fq*1.1,0.0,1.0),fr=fract(q);
      col*=1.0-k*(0.40*step(0.68,fr)+0.5*(1.0-smoothstep(0.0,0.05+fq,fr)));}
    float shd=n.y>0.5?1.0:(n.y<-0.5?0.30:(abs(n.x)>0.5?0.74:0.54));
    col*=shd*(0.55+0.5/(1.0+dist*dist*0.004));}
  else col=vec3(0.84,0.70,0.32);
  bool real=uReal>0.5;float rough=1.0,F0=0.04,metal=0.0,grout=0.0;vec2 tilt=vec2(0.0);
  if(real){
    // each material function is called from one place only: the compiler copies a function out at every call
    if(vMat==0||vMat==18||(vMat==16&&pd>0.0)){col=realChecker(vUV,fw,rough,grout,tilt,vMat==18?1.0:TILE); // 18, the great board: squares a metre wide
      if(vMat==16){float k=smoothstep(0.06,0.06+pfd,pd);col=mix(vec3(0.925,0.895,0.770),col,k);grout*=k;rough=mix(0.28,rough,k); // round a painted arch: the same marble as every other wall, and its cream surround
        col=mix(col*0.14,col,smoothstep(0.0,pfd*1.5,abs(pd-0.06)-0.006));}}
    else if(vMat==1||vMat==19||vMat==20){ // 1 ivory mouldings; 19/20 white and black marble
      bool mo=vMat==1;vec2 q=vec2(dot(vPos.xz,vec2(0.8,0.6))+vPos.y*0.45,dot(vPos.xz,vec2(-0.6,0.8))-vPos.y*0.3);
      col=marble(mo?vUV*0.8+vec2(dot(vPos.xz,vec2(0.37,0.61))):q*0.9,vMat==20?1.0:0.0,1.0,mo?7.0:(vMat==20?5.0:2.0));
      if(mo){col*=vec3(1.0,0.955,0.87);rough=0.28;}else{if(vMat==20)col=col*2.0+vec3(0.012,0.012,0.016);rough=0.14;}}
    else if(vMat==2||vMat==6){bool dr=vMat==6;
      col=realWood(dr?vec2(vUV.y*0.55,vUV.x*0.5)+3.0:vUV,dr?fw.yx*0.55:fw,rough);
      if(dr){float d=min(sdBox(vUV-vec2(0.5,0.50),vec2(0.33,0.34)),sdBox(vUV-vec2(0.5,1.47),vec2(0.33,0.37)));float ww=max(fw.x,fw.y)*1.2+0.004;
        col*=d<0.0?0.86:1.0;col*=1.0-0.55*(1.0-smoothstep(0.006,0.02+ww,abs(d)));}}
    else if(vMat==3){ // verde antico: dark green marble
      float v=veins(vUV,2.2,14.0),cl=fbm2(vUV*3.0);col=mix(vec3(0.05,0.10,0.07)*(0.8+0.5*cl),vec3(0.55,0.62,0.55),v*0.5);rough=0.18;}
    else if(vMat==7||vMat==21){col=vec3(0.83,0.62,0.33);metal=1.0;rough=0.28+0.1*fbm2(vPos.xz*20.0+vPos.y*9.0);} // brass
  }
  // "shader compilation failed": near you the surfaces lose their materials and show the bare grey model under them, as the stairwell does
  bool gb=false;
  if(uGBox>0.0&&(vMat<8||vMat>13)&&vMat!=4&&vMat!=10){
    vec3 gc=floor(vPos*0.5-n*0.05);float gh=h21(gc.xz+gc.y*17.0+uGSeed);
    if(dist<uGBox*(0.7+0.6*gh)){gb=true;lit=true;glow=false;rough=1.0;metal=0.0;F0=0.02;tilt=vec2(0.0);
      if(gh<uGMag){vec2 mq=floor(vUV*4.0);col=mod(mq.x+mq.y,2.0)<0.5?vec3(1.0,0.0,1.0):vec3(0.0);lit=false;}
      else{vec2 gq=abs(fract(vUV)-0.5);col=vec3(0.56)*(1.0-0.16*step(0.475,max(gq.x,gq.y)));}}}
  bool vd=vMat>=8&&vMat<=13;
  vec2 lp=(vPos.xz+n.xz*0.45)/uMaze;
  bool outside=lp.x<0.0||lp.y<0.0||lp.x>1.0||lp.y>1.0||vPos.y<-0.3||vPos.y>uWH+0.3;
  vec3 ml=vec3(0.0);if(uPool>0.5&&lit&&!vd&&!outside&&n.y>0.5&&vPos.y<2.9)ml=vec3(1.0,0.54,0.17)*moonPool(vPos);
  if(real&&lit&&!vd){
    vec3 Lm=outside?uOut*0.35:texture(uLight,lp).rgb*2.0;
    float ao=outside?1.0:aoAt(vPos,n);
    float up=n.y*uG;
    vec3 amb=uBright>0.5?vec3(0.50,0.495,0.48)*(0.78+0.22*up):uAmb*3.2*(0.8+0.2*up);
    float sn=outside?0.0:sunAt(vPos,n);
    float fc=pow(max(dot(V,uFwd),0.0),3.0),flash=(0.035+0.15*fc)/(1.0+dist*dist*0.24);
    vec3 hold=vec3(1.0,0.42,0.28)*uHold/(1.0+dist*dist*0.45);
    vec3 irr=(amb+Lm*(uBright>0.5?0.42:1.1))*ao+uSunCol*sn+vec3(1.0,0.96,0.88)*flash*(uBright>0.5?0.5:1.0)+hold*0.6+ml*2.6;
    vec3 nB=normalize(n+vec3(tilt.x,0.0,tilt.y));
    float NoV=clamp(dot(nB,-V),0.0,1.0),gloss=(1.0-rough)*(1.0-rough);
    vec3 F0c=mix(vec3(F0),col,metal),fr=F0c+(max(vec3(1.0-rough),F0c)-F0c)*pow(1.0-NoV,5.0);
    vec3 Rr=reflect(V,nB);
    vec3 env=(amb+Lm*0.6)*ao*0.85+uSunCol*0.12*smoothstep(0.3,1.0,Rr.y*uG); // what a surface mirrors when there is no true image to hand
    if(uReflOn>0.5&&abs(nB.y)>0.9&&abs(vPos.y-uClip.x)<0.03){
      vec2 sc=gl_FragCoord.xy/uRes+tilt*0.8;float br=rough*0.012;
      vec3 rc=texture(uRefl,sc).rgb*0.4+(texture(uRefl,sc+vec2(br,br*0.6)).rgb+texture(uRefl,sc+vec2(-br*0.6,br)).rgb+texture(uRefl,sc+vec2(br*0.5,-br)).rgb)*0.2;
      env=mix(env,rc,0.92);}
    vec3 H=normalize(SUNL-V);float sp=pow(max(dot(nB,H),0.0),mix(8.0,500.0,gloss))*sn*gloss*3.0;
    col=col*(1.0-metal)*irr*(1.0-fr*gloss)+env*fr*mix(gloss,1.0,metal)+uSunCol*sp*fr+col*metal*irr*0.25+ml*0.24; // (a little of it even off the black tiles, so that it reads as one round patch)
  }
  else if(lit){
    float fl=n.y*uG;
    float sh=abs(n.y)>0.5?mix(0.84,1.0,smoothstep(-0.6,0.6,fl)):(abs(n.x)>0.5?(n.x>0.0?0.97:0.86):(n.z>0.0?0.92:0.80));
    vec3 Lm=outside?uOut:texture(uLight,lp).rgb*2.0;
    // on-camera flash: bright up close, gone a few steps away
    float fc=pow(max(dot(V,uFwd),0.0),3.0);
    float flash=(0.055+0.21*fc)/(1.0+dist*dist*0.24);
    // the moon in your hand is a red lamp; in the stairwell it is the only light there is
    vec3 hold=vec3(1.0,0.42,0.28)*uHold/(1.0+dist*dist*0.45);
    if(vd)col*=sh*(vec3(0.004,0.004,0.006)+(vMat==11?vec3(0.20,0.16,0.17):vec3(0.0))+hold*1.6+vec3(1.0,0.96,0.88)*flash*0.7);
    else if(uBright>0.5)col*=outside?sh*vec3(0.40,0.45,0.66):mix(1.0,sh,0.55)*min(vec3(0.84)+Lm*0.30+hold*0.25,vec3(1.20)); // the painted room: lit everywhere, as flat as gouache. Outside it is night.
    else col=col*sh*(uAmb+Lm+vec3(1.0,0.96,0.88)*flash+hold*0.5+ml*0.9)+ml*0.18;
  }
  float lw=uBright>0.5?0.020:0.013; // the ink line is a little heavier in the painted room
  float w=max(lw,fe*0.9);
  float line=1.0-smoothstep(w-fe*0.5-1e-4,w+fe*0.5+1e-4,e);
  line*=clamp(lw/max(fe*0.9,1e-5),0.25,1.0);
  if(vMat!=8&&(!(real&&!vd)||gb))col=mix(col,col*0.12,line*0.85);
  if(vMat==10||uNoFog>0.5){}else if(vMat==12||vMat==13)col=mix(vec3(0.085),col,exp(-dist*0.0075));
  else if(vd){float dk=exp(-dist*0.05);
    // the ladder below you does not end: it goes on down into the mist for as far as you can see
    float dn=vMat==11?uSink*clamp((uCam.y-vPos.y)*0.6,0.0,1.0):0.0;
    col=mix(col*dk,mix(col*(0.5+0.5*dk),mistAt(V),1.0-exp(-dist*0.030)),dn);}
  else if(real){
    if(outside)col=mix(col,uWorld>0.5?uSkyH*0.4:vec3(0.003,0.004,0.010),(1.0-exp(-dist*0.03))*0.9);
    else if(uBright>0.5)col=mix(col,vec3(0.40,0.41,0.44),(1.0-exp(-dist*0.010))*0.45);
    else col=mix(col,uFog*1.3,1.0-exp(-dist*0.06));
    if(uLin<0.5&&uPass==0&&!outside)col+=uSunCol*shafts(uCam,V,dist)*(uBright>0.5?0.016:0.028);}
  else if(outside)col=mix(col,uWorld>0.5?uSkyH:vec3(0.035,0.040,0.110),(1.0-exp(-dist*0.028))*0.9);
  else if(uBright>0.5)col=mix(col,vec3(0.90,0.92,0.97),(1.0-exp(-dist*0.022))*0.36); // only a breath of air between you and the far wall
  else col=mix(col,uFog,1.0-exp(-dist*0.085));
  if(sinks)col=mix(col,mistAt(V),smoothstep(0.0,0.62,uSink)*mix(0.35,1.0,mistK(V)));
  if(uWat.y>0.0){
    if(uCam.y>uWat.x){if(vPos.y<uWat.x){float t=dist*(uCam.y-uWat.x)/max(uCam.y-vPos.y,1e-3);vec3 ws=waterSurf(uCam.xz+V.xz*t,V);
      col=mix(col,mix(col*vec3(0.30,0.75,0.72),ws,0.55),clamp(0.45+(uWat.x-vPos.y)*0.8,0.0,1.0)*uWat.y);}}
    else col=mix(col*vec3(0.35,0.80,0.78),waterIn(V),(1.0-exp(-dist*0.30))*uWat.y);}
  o=vec4(finalize(col),(uPass==0&&vMat==4)?0.0:(glow&&uSink<0.2?0.75:1.0)); // alpha: 0 = glass to see through, 0.75 = a surface that gives off daylight
}`;
const VS_SKY=`#version 300 es
uniform vec3 uR;uniform vec3 uU;uniform vec3 uF;out vec3 vDir;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.0-1.0;vDir=uF+uR*p.x+uU*p.y;gl_Position=vec4(p,1.0,1.0);}`;
const FS_SKY=`#version 300 es
`+GLSL_COMMON+GLSL_SKY+`
in vec3 vDir;out vec4 o;uniform int uPass;uniform sampler2D uPrev;uniform vec2 uRes;
void main(){if(uPass==1&&texture(uPrev,gl_FragCoord.xy/uRes).a>0.5)discard;vec3 d=normalize(vDir);float aa=length(fwidth(d));
  vec3 c=skyCol(d,aa);if(uSink>0.0)c=mix(c,mistAt(d),smoothstep(0.0,0.45,uSink)*mistK(d)); // below the horizon, the mist
  if(uWat.y>0.0){ // and under the mist, the water
    if(uWc.y>uWat.x){if(d.y<-0.002){float t=(uWc.y-uWat.x)/(-d.y);c=mix(c,waterSurf(uWc.xz+d.xz*t,d),uWat.y*exp(-t*0.010)*smoothstep(0.0,0.08,-d.y));}}
    else c=mix(c,waterIn(d),uWat.y);}
  o=vec4(finalize(c),1.0);}`;

const VS_QUAD=`#version 300 es
out vec2 vUV;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUV=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}`;
const FS_MERGE=`#version 300 es
precision highp float;in vec2 vUV;uniform sampler2D uA;out vec4 o;
void main(){vec4 a=texture(uA,vUV);if(a.a<0.5)discard;o=a;}`;
const FS_BRIGHT=`#version 300 es
precision highp float;in vec2 vUV;uniform sampler2D uA;uniform vec2 uPx;uniform float uPrint;uniform float uReal;out vec4 o;
void main(){vec4 s=(texture(uA,vUV+uPx*vec2(-1.,-1.))+texture(uA,vUV+uPx*vec2(1.,-1.))+texture(uA,vUV+uPx*vec2(-1.,1.))+texture(uA,vUV+uPx*vec2(1.,1.)))*0.25;
  vec3 c=s.rgb;float l=max(c.r,max(c.g,c.b));
  // darkroom look: every highlight halates. Painted room: only what is sky (alpha 0.75) gives off light.
  o=vec4(mix(c*smoothstep(0.42,0.92,l)+c*0.07,c*(1.0-smoothstep(0.78,0.97,s.a)),uPrint),1.0);
  if(uReal>0.5)o=vec4(c*smoothstep(0.78,1.0,l)*(1.0+0.6*(1.0-smoothstep(0.78,0.97,s.a))),1.0);}`;
// Kuwahara filter: each pixel takes the mean of whichever neighbouring quadrant is calmest. Edges stay hard, everything
// between them settles into flat patches of colour, the way gouache lies on paper.
const FS_KUW=`#version 300 es
precision highp float;in vec2 vUV;uniform sampler2D uA;uniform vec2 uPx;uniform float uAmt;out vec4 o;
void main(){vec4 c0=texture(uA,vUV);vec3 m0=vec3(0.),m1=vec3(0.),m2=vec3(0.),m3=vec3(0.),q0=vec3(0.),q1=vec3(0.),q2=vec3(0.),q3=vec3(0.);
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec3 c=texture(uA,vUV+vec2(float(i),float(j))*uPx).rgb,cc=c*c;
    if(i<=0&&j<=0){m0+=c;q0+=cc;}if(i>=0&&j<=0){m1+=c;q1+=cc;}if(i<=0&&j>=0){m2+=c;q2+=cc;}if(i>=0&&j>=0){m3+=c;q3+=cc;}}
  m0/=9.;m1/=9.;m2/=9.;m3/=9.;
  vec3 v0=abs(q0/9.-m0*m0),v1=abs(q1/9.-m1*m1),v2=abs(q2/9.-m2*m2),v3=abs(q3/9.-m3*m3);
  float a=v0.r+v0.g+v0.b,b=v1.r+v1.g+v1.b,c=v2.r+v2.g+v2.b,d=v3.r+v3.g+v3.b;
  vec3 r=m0;float best=a;if(b<best){best=b;r=m1;}if(c<best){best=c;r=m2;}if(d<best){r=m3;}
  o=vec4(mix(c0.rgb,r,uAmt),c0.a);}`;
const FS_BLUR=`#version 300 es
precision highp float;in vec2 vUV;uniform sampler2D uA;uniform vec2 uDir;out vec4 o;
void main(){vec3 c=texture(uA,vUV).rgb*0.227;
  c+=(texture(uA,vUV+uDir).rgb+texture(uA,vUV-uDir).rgb)*0.1946;
  c+=(texture(uA,vUV+uDir*2.).rgb+texture(uA,vUV-uDir*2.).rgb)*0.1216;
  c+=(texture(uA,vUV+uDir*3.).rgb+texture(uA,vUV-uDir*3.).rgb)*0.054;
  c+=(texture(uA,vUV+uDir*4.).rgb+texture(uA,vUV-uDir*4.).rgb)*0.0162;
  o=vec4(c,1.0);}`;
// the "developed photo": light soft focus, halation, lifted violet blacks, vignette, fine sensor noise.
// Comfort: almost no lens warp, a steady centre dot, quieter grain and scanlines so turning doesn't swim.
const FS_POST=`#version 300 es
precision highp float;in vec2 vUV;
uniform sampler2D uScene;uniform sampler2D uBloom;uniform vec2 uLow;uniform float uTime;uniform float uFade;uniform vec3 uTint;uniform float uHint;
uniform float uShock;uniform vec3 uFlash;uniform float uFlashA;uniform float uDark;uniform float uPix;uniform float uMono;uniform float uPrint;uniform float uFall;uniform float uSea;uniform float uDrown;uniform float uReal;
out vec4 o;
float h21(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
// FXAA (after Lottes): the realistic rooms are drawn sharp, so their edges are smoothed here instead of blurred
float lu(vec3 c){return dot(c,vec3(0.299,0.587,0.114));}
vec3 fxaa(vec2 uv){vec2 px=1.0/uLow;
  vec3 cM=texture(uScene,uv).rgb,cNW=texture(uScene,uv+vec2(-1.,-1.)*px).rgb,cNE=texture(uScene,uv+vec2(1.,-1.)*px).rgb,cSW=texture(uScene,uv+vec2(-1.,1.)*px).rgb,cSE=texture(uScene,uv+vec2(1.,1.)*px).rgb;
  float lM=lu(cM),lNW=lu(cNW),lNE=lu(cNE),lSW=lu(cSW),lSE=lu(cSE);
  float mn=min(lM,min(min(lNW,lNE),min(lSW,lSE))),mx=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
  vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));
  float red=max((lNW+lNE+lSW+lSE)*0.03125,1.0/128.0),rc=1.0/(min(abs(dir.x),abs(dir.y))+red);
  dir=clamp(dir*rc,-8.0,8.0)*px;
  vec3 a=0.5*(texture(uScene,uv+dir*(1./3.-.5)).rgb+texture(uScene,uv+dir*(2./3.-.5)).rgb);
  vec3 b=a*0.5+0.25*(texture(uScene,uv-dir*0.5).rgb+texture(uScene,uv+dir*0.5).rgb);
  float lb=lu(b);return (lb<mn||lb>mx)?a:b;}
vec3 soft(vec2 uv){if(uReal>0.5&&uPix<0.003)return fxaa(uv);vec2 px=(0.8+uPix*4.0)/uLow;vec3 c0=texture(uScene,uv).rgb;
  vec3 bl=c0*0.6+(texture(uScene,uv+px*vec2(0.9,0.4)).rgb+texture(uScene,uv+px*vec2(-0.4,0.9)).rgb+texture(uScene,uv+px*vec2(-0.9,-0.4)).rgb+texture(uScene,uv+px*vec2(0.4,-0.9)).rgb)*0.1;
  return mix(bl,c0,uPrint*0.85);}
void main(){
  vec2 cc=vUV-0.5;
  cc+=vec2(sin(uTime*93.0),cos(uTime*71.0))*0.008*uShock; // the impact shakes the frame
  float r2=dot(cc,cc);
  vec2 uv=0.5+cc*(1.0-0.012*r2);
  if(uPix>0.003){ // the deeper you go, the less of the picture is left
    vec2 g=uLow/(1.0+uPix*3.5);uv=(floor(uv*g)+0.5)/g;
    float tear=step(1.0-0.045*uPix,h21(vec2(floor(vUV.y*34.0),floor(uTime*7.0))));uv.x+=tear*0.03*sin(uTime*47.0+vUV.y*9.0);}
  vec3 col;
  if(uShock>0.01){ // colour tears apart and the picture is sucked toward the centre
    vec2 ca=cc*0.045*uShock;
    col=vec3(soft(uv+ca).r,soft(uv).g,soft(uv-ca).b);
    vec3 z=vec3(0.0);for(int i=1;i<=4;i++)z+=soft(0.5+(uv-0.5)*(1.0-0.03*float(i)*uShock));
    col=mix(col,z*0.25,0.55*uShock);
  }else col=soft(uv);
  if(uFall>0.004){ // a long fall: the picture smears
    vec2 rr=uFall*9.0/uLow;vec3 sm=col*0.20;
    for(int i=0;i<8;i++){float a=float(i)*0.7854+0.39;sm+=texture(uScene,uv+vec2(cos(a),sin(a))*rr).rgb*0.060+texture(uScene,uv+vec2(cos(a+0.3927),sin(a+0.3927))*rr*0.5).rgb*0.040;}
    col=mix(col,sm,min(1.0,uFall*2.2));}
  vec3 bl=texture(uBloom,uv).rgb;
  float lum;
  if(uReal>0.5){ // the realistic rooms: already exposed and tone-mapped when drawn; here only a soft glow, a touch of colour and a light vignette
    col+=bl*0.14;lum=dot(col,vec3(0.2126,0.7152,0.0722));col=mix(vec3(lum),col,1.06)*uTint;
    col=mix(col,vec3(dot(col,vec3(0.299,0.587,0.114))),uMono);
    col*=1.0-0.32*smoothstep(0.10,0.80,r2);
  }else{
  {float em=1.0-smoothstep(0.78,0.97,texture(uScene,uv).a);col+=bl*mix(0.85,0.55*(1.0-em),uPrint);} // in the painted room the glow falls on the walls, not back on the sky that makes it
  col=mix(col,bl*1.5,0.06*(1.0-uPrint));
  lum=dot(col,vec3(0.299,0.587,0.114));
  col=mix(vec3(lum),col,mix(1.12,1.20,uPrint));
  col=col*uTint+vec3(0.020,0.014,0.040)*(1.0-uPrint);
  col=mix(1.0-exp(-col*1.12),col*1.10/(1.0+0.10*col*col),uPrint); // the painted room is printed straight, without the darkroom
  col=mix(col,vec3(dot(col,vec3(0.299,0.587,0.114))),uMono);
  col*=1.0-0.55*(1.0-0.8*uPrint)*smoothstep(0.10,0.66,r2);}
  col*=1.0-0.5*uDark*smoothstep(0.015,0.32,r2); // higher up the stairs the edges of sight close in
  col=mix(col,vec3(dot(col,vec3(0.3,0.59,0.11))),0.45*uDark);
  col*=1.0-uFall*(0.42+0.30*smoothstep(0.02,0.40,r2)); // and goes dim, the edges first
  {float l2=dot(col,vec3(0.3,0.59,0.11));col=mix(col,vec3(l2*1.3,l2*0.09,l2*0.08),0.6*uPix);}
  float line=0.988+0.012*sin(vUV.y*uLow.y*3.14159);
  if(uReal<0.5)col*=line;
  vec2 gp=floor(gl_FragCoord.xy*0.5);float gt=fract(uTime*7.31)*191.0;
  vec3 g=vec3(h21(gp+gt),h21(gp+gt+37.0),h21(gp+gt+71.0))-0.5;g=mix(g,vec3(g.g),uMono);
  col+=mix(vec3(g.g),g,0.55)*(0.05-0.03*lum)*(1.0+3.5*uPix)*(uReal>0.5?0.18:(1.0-0.75*uPrint));
  float hd=length(cc*vec2(uLow.x/uLow.y,1.0));
  col=mix(col,mix(vec3(1.0,0.97,0.90),vec3(0.06,0.07,0.14),step(0.5,dot(col,vec3(0.3333)))),(1.0-smoothstep(0.0012,0.0024,hd))*0.4); // centre dot: light on dark, dark on light
  col+=vec3(1.0,0.93,0.80)*(1.0-smoothstep(0.0018,0.0042,abs(hd-0.013)))*uHint*0.55;
  col=mix(col,uFlash,clamp(uFlashA,0.0,1.0));
  col=mix(col,col*vec3(0.45,0.92,0.95)+vec3(0.0,0.035,0.045),uSea); // under the water
  col=mix(col,col*0.35+vec3(0.02,0.19,0.20),uDrown);                  // and deep in it: deep green water, never black (user 2026-12-16: black reads as a freeze)
  col=mix(col,vec3(1.0,0.985,0.96),uFade);
  o=vec4(col,1.0);}`;
