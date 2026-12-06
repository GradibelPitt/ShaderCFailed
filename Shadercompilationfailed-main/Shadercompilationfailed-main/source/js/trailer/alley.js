// The alley. A fight the game does not have yet, made from nothing for the trailer: a back alley at night in the rain, the dreamer against six
// men with red visors, and everything he can do: change places with one of them, go small under their fire, go huge, and stop the world
// and walk through it with his own afterimages strung out behind him.
// Two halves: the choreography, worked out here in JavaScript for any moment tau of the scene (who stands where, in what pose; which
// rounds are in the air; what has stopped), and one fragment shader that draws that moment: walls, wet ground, neon, rain, the figures
// (a few capsules each), the rounds and the afterimages. No models, no pictures.
//   0.0  the gunfight            1.6  he changes places with one of them, who takes the round meant for him
//   2.5  small, under a burst    3.4  huge, and one kick                4.3  three more come
//   5.0  the world stops: he goes through them (struck at 5.70, 6.41, 7.11)         7.81  it starts again
const HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform float uT, uFov, uRoll, uStop, uRain;
uniform vec3 uEye, uAt;
uniform vec4 uH, uHP;          // him: x, z, facing, size | stride, aim, kick, lean
uniform vec4 uE[3], uEP[3];    // them: x, z, facing, size (0: not here) | stride, aim, knocked, lifted
uniform vec4 uG[8];            // his afterimages: x, z, facing, stride (x < -90: none)
uniform vec4 uB[10];           // rounds in the air: x, y, z, direction along the alley (0: none)
uniform vec4 uM[4];            // flashes: x, y, z, strength
uniform vec4 uRing;            // the ring that runs out along the ground when the world stops: x, z, radius, strength
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.5,s=0.0;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=0.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0);return length(pa-ba*h)-r;}
float smin(float a,float b,float k){float h=clamp(0.5+0.5*(b-a)/k,0.0,1.0);return mix(b,a,h)-k*h*(1.0-h);}
const float WZ=2.3;
// a figure in its own space: x the way it faces, y up, feet at the origin, 1.78 tall
float man(vec3 q,float ph,float aim,float kick,float lean){
  float bd=length(q-vec3(0.0,0.9,0.0))-1.45; if(bd>0.5) return bd;
  float s=sin(ph),c=cos(ph);
  vec3 hip=vec3(0.0,0.95,0.0),chest=vec3(0.05+0.16*lean,1.42,0.0),head=vec3(0.08+0.26*lean,1.67,0.0);
  float d=cap(q,hip,chest,0.15); d=smin(d,length(q-head)-0.118,0.04);
  for(int i=0;i<2;i++){ float sd=i==0?1.0:-1.0;
    float a=s*0.8*sd; if(i==0) a=mix(a,1.55,kick); float b=a-(0.18+0.75*max(0.0,c*sd))*(i==0?1.0-kick:1.0);
    vec3 h0=hip+vec3(0.0,-0.03,0.1*sd),kn=h0+vec3(sin(a),-cos(a),0.0)*0.46,ft=kn+vec3(sin(b),-cos(b),0.0)*0.47;
    d=smin(d,min(cap(q,h0,kn,0.085),cap(q,kn,ft,0.07)),0.04); d=min(d,cap(q,ft,ft+vec3(0.14,-0.01,0.0),0.05));
    float aa=-s*0.7*sd; vec3 sh=chest+vec3(0.0,-0.02,0.2*sd);
    vec3 d1=vec3(sin(aa),-cos(aa),0.0),d2=vec3(sin(aa+0.7),-cos(aa+0.7),0.0);
    if(i==0){ d1=normalize(mix(d1,vec3(1.0,0.06,-0.18),aim)); d2=normalize(mix(d2,vec3(1.0,0.08,-0.1),aim)); }
    else { d1=normalize(mix(d1,vec3(0.75,-0.5,-0.3),aim*0.8)); d2=normalize(mix(d2,vec3(0.9,0.5,-0.45),aim*0.8)); }
    vec3 el=sh+d1*0.3,hd=el+d2*0.29; d=smin(d,min(cap(q,sh,el,0.062),cap(q,el,hd,0.052)),0.03);
    if(i==0&&aim>0.5) d=min(d,cap(q,hd+vec3(0.0,0.04,0.0),hd+vec3(0.2,0.05,0.0),0.03));
  }
  return d; }
vec3 toFig(vec3 p,vec4 a){ vec3 q=p-vec3(a.x,0.0,a.y); float c=cos(a.z),s=sin(a.z); q=vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c); return q/max(a.w,0.01); }
float hero(vec3 p){ return man(toFig(p,uH),uHP.x,uHP.y,uHP.z,uHP.w)*uH.w; }
float foe(vec3 p,int i){ vec4 a=uE[i],b=uEP[i]; if(a.w<0.01) return 1e3; vec3 q=toFig(p,a); q.y-=b.w; q.xy=rot(-b.z*1.45)*q.xy; return man(q,b.x,b.y,0.0,-0.3*b.z)*a.w; }
float town(vec3 p){
  float d=min(p.y,WZ-abs(p.z));
  d=min(d,length(vec2(mod(p.x+1.0,4.4)-2.2,abs(p.z)-(WZ-0.03)))-0.06);                    // downpipes
  vec3 q=vec3(mod(p.x+3.0,7.0)-3.5,p.y-3.1,abs(p.z)-(WZ-0.2)); d=min(d,max(max(abs(q.x)-0.42,abs(q.y)-0.26),abs(q.z)-0.22)); // boxes humming on the walls
  d=min(d,max(max(abs(p.x+6.4)-0.95,abs(p.y-0.55)-0.55),abs(p.z+1.72)-0.48));               // a skip
  d=min(d,max(abs(p.y-4.6)-0.05,WZ-0.5-abs(p.z)));                                          // a ledge
  return d; }
float map(vec3 p,out float m){ float d=town(p); m=0.0; float h=hero(p); if(h<d){d=h;m=1.0;} for(int i=0;i<3;i++){ float f=foe(p,i); if(f<d){d=f;m=2.0+float(i);} } return d; }
float mapd(vec3 p){ float m; return map(p,m); }
// the signs: where, which wall, what colour
const int NL=5;
vec3 LP(int i){ return i==0?vec3(1.6,2.7,-WZ):i==1?vec3(7.4,2.3,WZ):i==2?vec3(-4.6,2.9,WZ):i==3?vec3(12.6,2.6,-WZ):vec3(17.5,2.4,WZ); }
vec3 LC(int i){ return i==0?vec3(1.0,0.08,0.55):i==1?vec3(0.05,0.85,1.0):i==2?vec3(1.0,0.55,0.12):i==3?vec3(0.9,0.06,0.2):vec3(0.25,0.4,1.0); }
vec3 lightAt(vec3 p,vec3 n){ vec3 s=vec3(0.012,0.016,0.03)*(0.5+0.5*n.y);
  for(int i=0;i<NL;i++){ vec3 lp=LP(i); lp.z*=0.93; vec3 d=lp-p; float r2=dot(d,d); s+=LC(i)*max(dot(n,d*inversesqrt(r2)),0.0)*5.5/(1.0+r2*0.9); }
  for(int i=0;i<4;i++){ if(uM[i].w<0.01) continue; vec3 d=uM[i].xyz-p; float r2=dot(d,d); s+=vec3(1.0,0.8,0.55)*uM[i].w*max(dot(n,d*inversesqrt(r2)),0.0)*4.0/(1.0+r2*1.6); }
  return s; }
vec3 shade(vec3 p,vec3 rd,float m){
  vec2 e=vec2(0.004,0.0); vec3 n=normalize(vec3(mapd(p+e.xyy)-mapd(p-e.xyy),mapd(p+e.yxy)-mapd(p-e.yxy),mapd(p+e.yyx)-mapd(p-e.yyx)));
  vec3 alb,em=vec3(0.0); float rim=pow(1.0-max(dot(n,-rd),0.0),3.0);
  if(m<0.5){
    if(abs(p.z)>WZ-0.02){ vec2 b=vec2(p.x*2.6+step(1.0,mod(p.y*6.0,2.0))*0.5,p.y*6.0); float mor=step(0.07,fract(b.x))*step(0.1,fract(b.y)); alb=mix(vec3(0.025),vec3(0.085,0.05,0.042)*(0.6+0.8*h2(floor(b))),mor)*(0.55+0.45*smoothstep(0.0,1.4,p.y));
      float sz=sign(p.z); vec2 w=vec2(mod(p.x+1.5+sz,3.4)-1.7,mod(p.y-1.0,3.0)-1.9); float win=step(abs(w.x),0.5)*step(abs(w.y),0.62)*step(1.6,p.y); float lit=step(0.72,h2(vec2(floor((p.x+1.5+sz)/3.4),floor((p.y-1.0)/3.0)+sz*7.0)));
      alb=mix(alb,vec3(0.012),win); em+=win*lit*vec3(0.9,0.62,0.28)*0.55*step(0.04,abs(w.x))*(0.6+0.4*h2(floor(w*9.0)));
      for(int i=0;i<NL;i++){ vec3 lp=LP(i); if(sign(lp.z)!=sz) continue; vec2 q=p.xy-lp.xy; float box=abs(max(abs(q.x)-0.75,abs(q.y)-0.3)); em+=LC(i)*(smoothstep(0.045,0.0,box)*3.2+smoothstep(0.5,0.0,box)*0.25); float bar=max(abs(q.x)-0.5,abs(abs(q.y)-0.1)-0.018); em+=LC(i).zxy*smoothstep(0.02,0.0,bar)*1.6; }
    } else alb=vec3(0.06,0.062,0.07);
  } else if(m<1.5){ alb=vec3(0.035,0.04,0.05); vec3 q=toFig(p,uH); em+=vec3(0.1,0.9,1.0)*smoothstep(0.035,0.0,abs(q.y-1.69))*step(0.02,q.x)*2.5; em+=vec3(0.1,0.8,1.0)*rim*(0.25+1.2*uStop); }
  else { int i=int(m-1.5); alb=vec3(0.03,0.028,0.03); vec3 q=toFig(p,uE[i]); q.y-=uEP[i].w; q.xy=rot(-uEP[i].z*1.45)*q.xy; em+=vec3(1.0,0.06,0.03)*smoothstep(0.03,0.0,abs(q.y-1.69))*step(0.03,q.x)*3.0; }
  return alb*lightAt(p,n)*(1.0+2.0*rim)+em; }
// what hangs in the air: the signs' glow in the wet, the rounds, the flashes
vec3 air(vec3 ro,vec3 rd,float tmax){
  vec3 c=vec3(0.0);
  for(int i=0;i<NL;i++){ vec3 lp=LP(i); float t=clamp(dot(lp-ro,rd),0.0,tmax); float d=length(ro+rd*t-lp); c+=LC(i)*0.05/(0.06+d*d); }
  for(int i=0;i<10;i++){ vec4 b=uB[i]; if(b.w==0.0) continue; float len=mix(1.5,0.05,uStop); vec3 a=b.xyz,e=b.xyz-vec3(b.w*len,0.0,0.0);
    vec3 ba=e-a; float best=1e3,tb=0.0; for(int k=0;k<5;k++){ vec3 q=a+ba*(float(k)/4.0); float t=clamp(dot(q-ro,rd),0.0,tmax+0.3); float d=length(ro+rd*t-q); if(d<best){best=d;tb=t;} }
    vec3 col=b.w>0.0?vec3(0.4,0.95,1.0):vec3(1.0,0.62,0.25); if(tb<tmax+0.2) c+=col*(0.00045/(0.00008+best*best))*(1.0+uStop*0.8)+col*uStop*smoothstep(0.012,0.0,abs(best-0.09-0.02*sin(uT*9.0+float(i))))*0.22; }
  for(int i=0;i<4;i++){ vec4 f=uM[i]; if(f.w<0.01) continue; float t=clamp(dot(f.xyz-ro,rd),0.0,tmax+0.3); float d=length(ro+rd*t-f.xyz); c+=vec3(1.0,0.85,0.6)*f.w*0.011/(0.003+d*d); }
  return c; }
vec3 hue(float k){ return clamp(abs(fract(k+vec3(0.0,0.667,0.333))*6.0-3.0)-1.0,0.0,1.0); }
void main(){
  vec2 uv=(v*2.0-1.0)*vec2(uRes.x/uRes.y,1.0); uv*=rot(uRoll); vec3 f=normalize(uAt-uEye),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f); vec3 ro=uEye,rd=normalize(f/tan(radians(uFov)*0.5)+r*uv.x+u*uv.y);
  float t=0.02,m=0.0; bool hit=false; for(int i=0;i<84;i++){ float d=map(ro+rd*t,m); if(d<0.0016*(1.0+t)){hit=true;break;} t+=d*0.92; if(t>70.0)break; }
  vec3 fog=vec3(0.012,0.018,0.035), col=fog;
  if(hit){ vec3 p=ro+rd*t; col=shade(p,rd,m);
    if(m<0.5&&p.y<0.01){ // the ground: wet, standing water in the hollows
      float pud=smoothstep(0.42,0.6,fbm(p.xz*0.9+3.0)); vec2 rp=p.xz*5.0; float rt=uRain*2.2; vec3 n=normalize(vec3((vn(rp+rt)-0.5)*0.09*(1.0-0.8*pud),1.0,(vn(rp*1.3-rt)-0.5)*0.09*(1.0-0.8*pud)));
      vec3 rr=reflect(rd,n); float tr=0.03,mr=0.0; bool hr=false; vec3 p2=p+vec3(0.0,0.01,0.0); for(int i=0;i<34;i++){ float d=map(p2+rr*tr,mr); if(d<0.004*(1.0+tr)){hr=true;break;} tr+=d; if(tr>40.0)break; }
      vec3 rc=hr?shade(p2+rr*tr,rr,mr):fog; rc+=air(p2,rr,hr?tr:40.0)*0.8; rc=mix(rc,fog,1.0-exp(-tr*0.03));
      float fr=mix(0.22,0.8,pud)*(0.35+0.65*pow(1.0-max(dot(-rd,n),0.0),3.0)); col=col*(1.0-0.5*pud)+rc*fr;
      float rg=abs(length(p.xz-uRing.xy)-uRing.z); col+=vec3(0.3,0.95,1.0)*uRing.w*(smoothstep(0.35,0.0,rg)*1.6+smoothstep(2.5,0.0,rg)*0.15); }
    col=mix(col,fog,1.0-exp(-t*0.035)); }
  float tm=hit?t:70.0; col+=air(ro,rd,tm);
  // the stopped world goes cold; he does not
  float l=dot(col,vec3(0.3,0.59,0.11)); col=mix(col,l*vec3(0.5,0.92,1.12)*1.15,0.55*uStop*(m>0.5&&m<1.5&&hit?0.0:1.0));
  // his afterimages: where he was a moment ago, each a different colour
  for(int i=7;i>=0;i--){ vec4 g=uG[i]; if(g.x<-90.0) continue; vec2 dxz=vec2(g.x,g.y)-ro.xz; float tk=dot(dxz,rd.xz)/max(dot(rd.xz,rd.xz),1e-4); if(tk<0.05||tk>tm) continue;
    vec3 q=toFig(ro+rd*tk,vec4(g.x,g.y,g.z,uH.w)); float d=man(q,g.w,0.0,0.0,0.75)*uH.w; float k=float(i)/8.0; vec3 hc=mix(hue(0.5+0.42*k),vec3(1.0),0.12);
    col+=hc*(smoothstep(0.02,-0.02,d)*0.55+exp(-max(d,0.0)*26.0)*0.3)*(1.0-0.75*k); }
  // rain: falling as streaks; stopped, every drop hangs where it was
  for(int i=0;i<16;i++){ float ti=0.5+float(i)*0.62+0.4*h1(float(i)+floor(v.x*40.0)*0.0); if(ti>tm) break; vec3 p=ro+rd*ti; if(abs(p.z)>WZ||p.y<0.0) continue;
    vec2 cell=floor(p.xz*7.0); float hh=h2(cell); vec2 off=(vec2(hh,fract(hh*37.7))-0.5)*0.6; float dx=length((fract(p.xz*7.0)-0.5-off)/7.0);
    float y=mod(p.y+uRain*(9.0+5.0*hh)+hh*17.0,2.6); float len=mix(0.02,0.34,1.0-uStop); float w=smoothstep(0.007+0.006*uStop,0.0,dx)*smoothstep(len,0.0,y)*smoothstep(0.0,0.01,y);
    vec3 lc=vec3(0.25,0.3,0.4); for(int k=0;k<NL;k++){ vec3 d=LP(k)-p; lc+=LC(k)*1.6/(1.0+dot(d,d)); } col+=lc*w*(0.5+1.1*uStop); }
  col*=1.0-0.35*dot(v-0.5,v-0.5)*2.0;
  o=vec4(pow(aces(col*1.5),vec3(0.4545)),1.0);
}`;

/* ---------------- the choreography ---------------- */
const cl = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export const STOP0 = 5.0, STOP1 = 7.81, HITS3 = [5.70, 6.41, 7.11];
const world = (t) => (t < STOP0 ? t : t < STOP1 ? STOP0 : t - (STOP1 - STOP0));   // the world's own clock: it stands still while he does not
// him: where he is, which way he faces, how big, what he is doing
export function heroAt(t) {
  let x = -3, z = 0.12 * Math.sin(t * 2.2), face = 0, size = 1, stride = 0, aim = 1, kick = 0, lean = 0;
  if (t >= 1.6 && t < 2.4) { x = 4; z = 0.8; face = Math.atan2(-1.5, -1.5); }
  if (t >= 2.4) { x = 4; z = 0.8; face = 0; size = mix(1, 0.3, sm(2.5, 2.62, t)); aim = 1 - sm(2.45, 2.6, t); }
  if (t >= 3.0) { const k = sm(3.0, 3.4, t); x = mix(4, 4.75, k); z = mix(0.8, 0.15, k); stride = t * 20; lean = 0.6 * (1 - sm(3.3, 3.45, t)); aim = 0; size = mix(0.3, 2.4, sm(3.38, 3.6, t)); kick = sm(3.56, 3.68, t) * (1 - sm(3.74, 3.95, t)); if (t > 3.45) stride = 0; }
  if (t >= 3.95) { x = 4.75; z = 0.15; size = mix(2.4, 1, sm(3.98, 4.22, t)); aim = sm(4.2, 4.35, t); stride = 0; lean = 0; kick = 0; }
  if (t >= STOP0) { // through the stopped world: out to each of them in turn, a blow, and on
    const P = [[4.75, 0.15, STOP0], [10.5, -0.45, HITS3[0]], [12.0, 0.5, HITS3[1]], [13.5, -0.12, HITS3[2]], [16.0, 0, 7.62]]; let i = 0; while (i < P.length - 2 && t >= P[i + 1][2]) i++;
    const a = P[i], b = P[Math.min(i + 1, P.length - 1)], k = cl((t - a[2]) / (b[2] - a[2]), 0, 1), e = 1 - Math.pow(1 - k, 2.2);
    x = mix(a[0], b[0], e); z = mix(a[1], b[1], e); face = Math.atan2(b[1] - a[1], b[0] - a[0]) * (1 - e); aim = 0; lean = 0.9 * (1 - e * e); stride = t * 23 * (t < 7.62 ? 1 : 0);
    kick = 0; for (const h of HITS3) kick = Math.max(kick, sm(h - 0.1, h - 0.01, t) * (1 - sm(h + 0.03, h + 0.16, t)));
    if (t >= 7.62) { x = 16; z = 0; face = 0; lean = 0; stride = 0; }
  }
  return { x, z, face, size, stride, aim, kick, lean };
}
// them: three at a time (the three slots are the first three until 4.0, then the three who come after)
function foesAt(t) {
  const w = world(t), E = [];
  if (t < 4.0) {
    const sw = t >= 1.6;   // he has changed places with the second of them
    const k1 = sm(1.75, 2.2, t), k0 = sm(2.14, 2.6, t), k2 = sm(3.66, 4.0, t);
    E.push({ x: 2.5 - 1.2 * k0, z: -0.7, face: sw ? Math.atan2(1.5, 1.5) : Math.PI, size: 1, stride: 0, aim: 1 - k0, knock: k0, lift: 0.25 * Math.sin(k0 * Math.PI) });
    E.push({ x: sw ? -3 - 1.3 * k1 : 4, z: sw ? 0 : 0.8, face: sw ? 0 : Math.PI, size: 1, stride: 0, aim: 1 - k1, knock: sw ? k1 : 0, lift: 0.2 * Math.sin(k1 * Math.PI) });
    E.push({ x: 5.5 + 5.5 * k2, z: 0, face: Math.PI, size: 1, stride: 0, aim: 1 - k2, knock: k2, lift: 1.5 * Math.sin(k2 * Math.PI) });
  } else {
    const home = [[11, -0.6], [12.5, 0.6], [14, 0]], k = 1 - sm(4.0, 4.8, w), dn = sm(STOP1, STOP1 + 0.4, t);
    for (let i = 0; i < 3; i++) { const struck = t >= HITS3[i] ? 0.13 + 0.87 * dn : 0;
      E.push({ x: home[i][0] + 4.5 * k + 2.6 * (struck > 0.13 ? dn : 0), z: home[i][1], face: Math.PI, size: 1, stride: k > 0.01 ? w * 15 : 0, aim: (1 - k) * (1 - dn), knock: struck, lift: 0.7 * Math.sin(dn * Math.PI) }); }
  }
  return E;
}
// every round fired: when (on the world's clock), from where, which way along the alley
const ROUNDS = [];
for (const ts of [0.15, 0.45, 0.75, 1.05, 1.35]) ROUNDS.push([ts, -2.35, 1.36, 0.05, 1]);
for (const ts of [2.0, 2.1]) ROUNDS.push([ts, 3.5, 1.36, 0.35, -1]);
for (const ts of [0.3, 0.7, 1.1, 1.5]) ROUNDS.push([ts, 1.85, 1.36, -0.6, -1]);
for (const ts of [0.5, 0.9, 1.3, 2.45, 2.58, 2.71, 2.84, 2.97]) ROUNDS.push([ts, 4.85, 1.36, 0.25, -1]);
[[11, -0.6], [12.5, 0.6], [14, 0]].forEach((h, i) => { for (let n = 0; n < 5; n++) ROUNDS.push([4.42 + n * 0.13 + i * 0.04, h[0] - 0.65, 1.22 + 0.11 * ((n * 3 + i) % 4), h[1] + 0.3 * (((n + i) % 3) - 1), -1]); });
const SPEED = 26;
export function alleyUniforms(t, cam) {
  const w = world(t), H = heroAt(t), E = foesAt(t);
  const uE = new Float32Array(12), uEP = new Float32Array(12); E.forEach((e, i) => { uE.set([e.x, e.z, e.face, e.size], i * 4); uEP.set([e.stride, e.aim, e.knock, e.lift], i * 4); });
  const uG = new Float32Array(32).fill(-99);
  if (t > STOP0 && t < STOP1 + 0.5) for (let k = 0; k < 8; k++) { const tk = t - (k + 1) * 0.06; if (tk < STOP0) break; const g = heroAt(tk); if (Math.hypot(g.x - H.x, g.z - H.z) < 0.12) continue; uG.set([g.x, g.z, g.face, g.stride], k * 4); }
  if (t >= 1.6 && t < 1.95) { uG.set([-3, 0, 0, 0], 0); if (t < 1.8) uG.set([-3.05, 0.05, 0, 0.4], 4); }   // changing places leaves one behind for a moment
  const uB = new Float32Array(40), uM = new Float32Array(16); let nb = 0, nm = 0;
  for (const [ts, x0, y, z, dir] of ROUNDS) { const age = w - ts; if (age < 0) continue;
    if (age < 0.07 && nm < 4 && !(t > STOP0 + 0.05 && t < STOP1)) { uM.set([x0 + dir * 0.15, y, z, 1 - age / 0.07], nm * 4); nm++; }
    const x = x0 + dir * SPEED * age; if (age > 0.9 || x < -12 || x > 24 || nb >= 10) continue; uB.set([x, y, z, dir], nb * 4); nb++; }
  for (let i = 0; i < 3; i++) { const d = t - HITS3[i]; if (d >= 0 && d < 0.14 && nm < 4) { const e = E[i]; uM.set([e.x - 0.25, 1.25, e.z, 1.3 * (1 - d / 0.14)], nm * 4); nm++; } }
  { const d = t - 3.68; if (d >= 0 && d < 0.14 && nm < 4) { uM.set([5.4, 1.5, 0.1, 1.6 * (1 - d / 0.14)], nm * 4); nm++; } }
  const stop = sm(STOP0, STOP0 + 0.12, t) * (1 - sm(STOP1, STOP1 + 0.14, t)), rd = t - STOP0;
  return { uT: t, uEye: cam.e, uAt: cam.a, uFov: cam.f || 60, uRoll: cam.r || 0, uStop: stop, uRain: w,
    uH: [H.x, H.z, H.face, H.size], uHP: [H.stride, H.aim, H.kick, H.lean], 'uE[0]': uE, 'uEP[0]': uEP, 'uG[0]': uG, 'uB[0]': uB, 'uM[0]': uM,
    uRing: rd >= 0 && rd < 1.1 ? [4.75, 0.15, rd * 15, 1 - rd / 1.1] : (t >= 1.6 && t < 1.9 ? [4, 0.8, (t - 1.6) * 9, 1 - (t - 1.6) / 0.3] : [0, 0, 0, 0]) };
}
export function buildAlley(fx) { return fx.program(HEAD); }
