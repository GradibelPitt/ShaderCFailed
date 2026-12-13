// Three places the game does not have yet, imagined for the trailer and drawn the way the game draws everything: by a shader, with no
// models and no pictures. They are concepts (the trailer says so on screen), kept close to what the game already plans or tells:
//   MARS    "Other planets get stations of their own later" (js/moonstation.js): the same kind of hall, under a red planet
//   ORION   the ship his friend flew in 1979 and never came back in, still out there, turning
//   WARD    the hospital the dreamer is really lying in: a corridor at night, and the checkerboard coming up through its floor
// Each is one fragment shader: uRes, uT (seconds into the shot), uK (a number the director moves on the beat).
const HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform float uT, uK;
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=0.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 ray(vec3 ro,vec3 ta,float zoom,float roll){vec2 uv=(v*2.0-1.0)*vec2(uRes.x/uRes.y,1.0);uv*=rot(roll);vec3 f=normalize(ta-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);return normalize(f*zoom+r*uv.x+u*uv.y);}
vec3 stars(vec3 d){vec3 p=d*190.0,i=floor(p);float n=h3(i);vec3 c=vec3(0.0);if(n>0.985){vec3 f=fract(p)-0.5;c=vec3(smoothstep(0.42,0.0,length(f)))*(0.5+3.0*fract(n*71.0))*mix(vec3(1.0,0.82,0.7),vec3(0.75,0.86,1.0),fract(n*13.0));}return c;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
`;

const MARS = HEAD + `
// a hall of leaning frames meeting far overhead, one after another into the dust; the floor wet; the planet at the open end
float ribs(vec3 p){ float zc=mod(p.z,60.0)-30.0; float ax=abs(p.x); float lean=(ax-(170.0-p.y*0.2))*0.98; float d=max(abs(lean)-7.0,abs(zc)-4.0); return max(d,p.y-520.0); }
float map(vec3 p){ return min(p.y, ribs(p)); }
vec3 sky(vec3 d){
  vec3 c=stars(d)*0.6; vec3 pc=normalize(vec3(0.03,0.34,-1.0)); float ang=acos(clamp(dot(d,pc),-1.0,1.0)), R=0.40;
  vec3 X=normalize(cross(pc,vec3(0,1,0))),Y=cross(X,pc); vec2 q=vec2(dot(d,X),dot(d,Y))/sin(R);
  if(ang<R){ float z=sqrt(max(0.0,1.0-dot(q,q))); vec3 n=vec3(q,z); vec3 L=normalize(vec3(-0.55,0.45,0.7)); float dif=clamp(dot(n,L),0.0,1.0);
    vec2 s=vec2(atan(n.x,n.z),asin(n.y)); float t=fbm(s*3.2+3.0), t2=fbm(s*9.0+11.0);
    vec3 alb=mix(vec3(0.62,0.24,0.10),vec3(0.86,0.50,0.26),t); alb=mix(alb,vec3(0.28,0.10,0.06),smoothstep(0.52,0.75,t2)*0.7); alb=mix(alb,vec3(0.95,0.92,0.9),smoothstep(0.86,0.95,abs(n.y)+0.05*t));
    c=alb*(pow(dif,0.8)*0.95+0.012); c+=vec3(1.0,0.5,0.28)*pow(1.0-z,3.0)*(0.25+0.9*dif); }
  c+=vec3(1.0,0.42,0.2)*0.22*exp(-max(ang-R,0.0)*18.0);
  c+=vec3(0.30,0.11,0.05)*exp(-abs(d.y)*7.0)*0.3;   // dust low on the horizon
  return c; }
vec3 shade(vec3 p,vec3 rd,float t){
  if(ribs(p)<0.5){ vec2 e=vec2(0.3,0); vec3 n=normalize(vec3(ribs(p+e.xyy)-ribs(p-e.xyy),ribs(p+e.yxy)-ribs(p-e.yxy),ribs(p+e.yyx)-ribs(p-e.yyx)));
    vec3 L=normalize(vec3(-0.25,0.3,-1.0)); float dif=clamp(dot(n,L),0.0,1.0), rim=pow(1.0-clamp(dot(n,-rd),0.0,1.0),3.0);
    float pan=step(0.06,fract(p.y/23.0))*0.6+0.4; vec3 c=vec3(0.012,0.014,0.018)*pan+vec3(1.0,0.42,0.18)*(dif*0.10+rim*0.07);
    float lamp=smoothstep(1.4,0.0,abs(mod(p.y,58.0)-29.0))*step(3.6,abs(mod(p.z,60.0)-30.0)); float bl=step(0.2,sin(uT*5.6+floor(p.z/60.0)*1.7));
    c+=vec3(1.0,0.07,0.03)*lamp*(0.4+3.0*bl); return c; }
  return vec3(0.0); }
void main(){
  float z=-uT*230.0; vec3 ro=vec3(sin(uT*0.7)*14.0, 5.0+uT*2.5, z), ta=vec3(0.0, 95.0+uT*14.0, z-400.0); vec3 rd=ray(ro,ta,0.95,0.07*sin(uT*0.9+0.5));
  float t=0.0; bool hit=false; for(int i=0;i<110;i++){ float d=map(ro+rd*t); if(d<0.04*(1.0+t*0.01)){hit=true;break;} t+=d*0.92; if(t>5200.0)break; }
  vec3 fogc=vec3(0.16,0.058,0.028), col;
  if(!hit) col=sky(rd);
  else { vec3 p=ro+rd*t;
    if(p.y<0.2){ vec3 r=reflect(rd,vec3(0,1,0)); r.xz+=0.012*(vn(p.xz*0.6)-0.5); r=normalize(r); float tr=0.5; bool h2b=false; vec3 rp=p+vec3(0,0.05,0);
      for(int i=0;i<60;i++){ float d=ribs(rp+r*tr); if(d<0.1){h2b=true;break;} tr+=d; if(tr>4000.0)break; }
      vec3 rc=h2b?mix(shade(rp+r*tr,r,tr),fogc,1.0-exp(-tr*0.00022)):sky(r);
      float tile=smoothstep(0.0,0.06,abs(fract(p.x/24.0)-0.5)-0.47)+smoothstep(0.0,0.06,abs(fract(p.z/24.0)-0.5)-0.47); float fr=0.25+0.75*pow(1.0-abs(rd.y),4.0);
      col=vec3(0.012,0.012,0.015)+rc*fr*(0.75+0.25*vn(p.xz*0.08))-0.012*tile; }
    else col=shade(p,rd,t);
    col=mix(col,fogc,1.0-exp(-t*0.00022)); }
  col+=fogc*0.05*h2(v*uRes+uT);
  o=vec4(pow(aces(col*1.25),vec3(0.4545)),1.0);
}`;

const ORION = HEAD + `
// a dead ship turning slowly over the night side of a world, one panel gone, one small light still trying
float cylX(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.yz),p.x))-vec2(r,h);return min(max(d.x,d.y),0.0)+length(max(d,0.0));}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0);}
vec3 tumble(vec3 p){ p.xz*=rot(uT*0.16+0.7); p.xy*=rot(0.32+uT*0.09); return p; }
float ship(vec3 p,out float m){
  m=1.0; float d=cylX(p-vec3(1.6,0,0),1.1,2.2)-0.05;
  d=min(d,length((p-vec3(3.8,0,0))*vec3(0.55,1.0,1.0))-1.12);
  float sm=cylX(p+vec3(2.3,0,0),1.42,1.55)-0.04; if(sm<d){d=sm;m=2.0;}
  float bell=max(length(p.yz)-(0.35+(-p.x-3.8)*0.62),abs(p.x+4.55)-0.75); bell=max(bell,-(length(p.yz)-(0.25+(-p.x-3.8)*0.62))); if(bell<d){d=bell;m=3.0;}
  float boom=max(length(p.xy+vec2(2.3,0.0))-0.07,abs(p.z)-6.2); if(boom<d){d=boom;m=3.0;}
  float pa=box(p-vec3(-2.3,0,4.3),vec3(1.25,0.03,2.3)); vec3 q=p-vec3(-2.3,0,-3.4); q.yz*=rot(0.55); float pb=box(q,vec3(1.25,0.03,1.05)); float pn=min(pa,pb); if(pn<d){d=pn;m=4.0;}
  vec3 dp=p-vec3(0.9,1.75,0.0); float dish=max(abs(length(dp-vec3(0,0.75,0))-0.95)-0.02,dp.y-0.28); dish=min(dish,max(length(dp.xz)-0.05,abs(dp.y+0.3)-0.5)); if(dish<d){d=dish;m=3.0;}
  return d; }
float mapS(vec3 p){ float m; return ship(tumble(p),m); }
vec3 back(vec3 rd,vec3 L){
  vec3 c=stars(rd); c+=vec3(1.0,0.95,0.85)*pow(max(dot(rd,L),0.0),900.0)*30.0+vec3(1.0,0.7,0.45)*pow(max(dot(rd,L),0.0),40.0)*0.25;
  // the world below: night, and a thin line of air where the sun is about to come round
  vec3 pc=vec3(0.0,-640.0,-60.0); float R=600.0; vec3 oc=-pc; float b=dot(oc,rd), cc=dot(oc,oc)-R*R, hh=b*b-cc;
  float lim=sqrt(max(dot(oc,oc)-b*b,0.0))-R;   // how far this ray passes above the ground
  if(hh>0.0&&b<0.0){ vec3 n=normalize(oc+rd*(-b-sqrt(hh))); float day=clamp(dot(n,L)*3.0+0.25,0.0,1.0); float cl=fbm(n.xz*9.0+n.y*4.0);
    c=mix(vec3(0.004,0.006,0.012),vec3(0.10,0.22,0.42)*(0.4+0.9*cl),day); c+=vec3(0.25,0.5,1.0)*pow(1.0-max(dot(n,-rd),0.0),4.0)*(0.08+0.8*day); }
  else if(b<0.0) c+=vec3(0.22,0.5,1.0)*exp(-max(lim,0.0)*0.16)*(0.25+1.6*pow(max(dot(rd,L),0.0),3.0))+vec3(1.0,0.5,0.25)*exp(-max(lim,0.0)*0.6)*pow(max(dot(rd,L),0.0),6.0)*1.5;
  return c; }
void main(){
  float a=0.9+uT*0.14; vec3 ro=vec3(sin(a)*(15.5-uT*0.9),2.2+uT*0.3,cos(a)*(15.5-uT*0.9)); vec3 rd=ray(ro,vec3(0.2,0.0,0.0),2.05,-0.12+0.02*uT);
  vec3 L=normalize(vec3(-0.95,0.12,-0.18));
  float t=6.0; bool hit=false; for(int i=0;i<90;i++){ float d=mapS(ro+rd*t); if(d<0.004){hit=true;break;} t+=d*0.9; if(t>40.0)break; }
  vec3 col=back(rd,L);
  if(hit){ vec3 p=ro+rd*t; vec2 e=vec2(0.01,0); vec3 n=normalize(vec3(mapS(p+e.xyy)-mapS(p-e.xyy),mapS(p+e.yxy)-mapS(p-e.yxy),mapS(p+e.yyx)-mapS(p-e.yyx)));
    vec3 q=tumble(p); float m; ship(q,m);
    float sh=1.0, ts=0.05; for(int i=0;i<28;i++){ float d=mapS(p+n*0.02+L*ts); if(d<0.003){sh=0.0;break;} sh=min(sh,10.0*d/ts); ts+=clamp(d,0.03,0.6); if(ts>14.0)break; }
    float dif=clamp(dot(n,L),0.0,1.0)*sh; vec3 alb=vec3(0.78,0.77,0.74);
    float th=atan(q.y,q.z); float lines=min(smoothstep(0.0,0.03,abs(fract(q.x*0.9)-0.5)),smoothstep(0.0,0.05,abs(fract(th*1.9)-0.5))); alb*=0.55+0.45*lines;
    float burn=fbm(vec2(q.x*0.7,th*1.3)+4.0); alb*=mix(1.0,0.25,smoothstep(0.5,0.75,burn));
    if(m>1.5&&m<2.5){ alb=mix(alb*0.6,vec3(0.62,0.12,0.07),step(0.82,fract(q.x*0.31+0.37))); }
    if(m>2.5&&m<3.5) alb=vec3(0.16,0.16,0.18);
    if(m>3.5){ vec2 g=fract(q.xz*vec2(3.2,3.2)); alb=vec3(0.02,0.035,0.11)*(0.6+0.4*step(0.08,g.x)*step(0.08,g.y)); }
    float win=smoothstep(0.16,0.12,length(vec2(fract(q.x*0.8+0.2)-0.5,(th-1.2)*0.7)))*step(0.5,q.x)*step(m,1.5); alb=mix(alb,vec3(0.01),win);
    vec3 H=normalize(L-rd); float sp=pow(max(dot(n,H),0.0),m>3.5?90.0:24.0)*sh*(m>3.5?1.6:0.25);
    col=alb*(dif*2.6*vec3(1.0,0.96,0.9)+vec3(0.07,0.14,0.30)*(0.35+0.65*clamp(-n.y,0.0,1.0)))+sp*vec3(1.0,0.95,0.9);
    float led=smoothstep(0.16,0.0,length(q-vec3(3.0,1.12,0.0))); col+=vec3(1.0,0.12,0.05)*led*5.0*step(0.86,fract(uT*0.9+0.1)); }
  // ice and flakes of paint drifting by, close to the lens
  vec2 uv=v*vec2(uRes.x/uRes.y,1.0); for(int i=0;i<26;i++){ float fi=float(i); vec2 c=vec2(h1(fi)*1.9,h1(fi+40.0))+vec2(0.02+0.05*h1(fi+7.0),0.012)*uT*(0.5+h1(fi+3.0)); c=fract(c*vec2(0.5,1.0))*vec2(2.0,1.0); float s=0.0012+0.003*h1(fi+9.0);
    col+=vec3(0.9,0.95,1.0)*smoothstep(s,0.0,length(uv-c))*(0.25+0.75*abs(sin(uT*(1.0+3.0*h1(fi+5.0))+fi)))*0.8; }
  o=vec4(pow(aces(col),vec3(0.4545)),1.0);
}`;

const WARD = HEAD + `
// the corridor outside his room, at night. The lights go out from the far end, one by one (uK: how many are out), and the floor is turning into the other place.
const float HW=1.5, HC=2.8, SP=4.0, ZEND=-58.0;
float lightOn(float i){ float far=floor(-ZEND/SP)-0.0; float out_=step(far-uK, i); float fl=step(0.12,h1(i*7.3+floor(uT*17.0)))*0.5+0.5; float bad=step(0.83,h1(i*3.7)); return (1.0-out_)*mix(1.0,fl,bad); }
vec3 lit(vec3 p){ float s=0.0; float i0=floor(-p.z/SP); for(int k=-2;k<=2;k++){ float i=i0+float(k); if(i<0.0)continue; vec3 lp=vec3(0.0,HC-0.05,-(i+0.5)*SP); vec3 d=lp-p; float r2=dot(d,d); s+=lightOn(i)*1.5/(1.0+r2*1.3)*max(0.2,abs(normalize(d).y)); } return vec3(0.92,1.0,0.94)*s; }
void main(){
  vec3 ro=vec3(0.12*sin(uT*1.3),1.42+0.02*sin(uT*2.6),-uT*1.7), ta=vec3(0.0,1.3,ro.z-6.0); vec3 rd=ray(ro,ta,1.25,0.035*sin(uT*0.8+1.0));
  float tx=(sign(rd.x)*HW-ro.x)/rd.x, ty=rd.y>0.0?(HC-ro.y)/rd.y:-ro.y/rd.y, tz=(ZEND-ro.z)/rd.z; float t=min(tx,min(ty,tz)); vec3 p=ro+rd*t; vec3 col;
  float zi=floor(-p.z/SP), zc=fract(-p.z/SP);
  if(t==tz){ // the end wall: a window, the moon in it, and somebody standing there
    vec2 q=p.xy-vec2(0.0,1.5); vec3 w=vec3(0.02,0.03,0.035); float win=step(abs(q.x),0.62)*step(abs(q.y-0.1),0.85);
    vec3 night=vec3(0.03,0.05,0.10)+vec3(0.9,0.95,1.0)*smoothstep(0.26,0.22,length(q-vec2(0.22,0.42)))+vec3(0.2,0.3,0.5)*exp(-length(q-vec2(0.22,0.42))*3.0);
    float bars=step(0.02,abs(q.x))*step(0.02,abs(q.y-0.1)); col=mix(w,night*bars,win);
    float fig=min(length(q-vec2(-0.05,0.02))-0.115, max(abs(q.x+0.05)-(0.17+0.05*(-q.y)),abs(q.y+0.75)-0.68)); col=mix(col,vec3(0.0),smoothstep(0.012,0.0,fig)); }
  else if(t==ty&&rd.y>0.0){ // the ceiling and its panels
    float pan=step(abs(p.x),0.34)*step(abs(zc-0.5),0.16); col=mix(vec3(0.5,0.5,0.46)*lit(p-vec3(0,0.3,0))*0.25, vec3(0.95,1.0,0.96)*3.0*lightOn(zi), pan);
    col*=0.75+0.25*step(0.02,abs(fract(p.x/0.6)-0.5))*step(0.02,abs(fract(p.z/0.6)-0.5)); }
  else if(t==ty){ // the floor: linoleum here, the checkerboard further on
    float k=smoothstep(4.0,11.0,t)+0.0; vec2 g=floor(p.xz/0.5); float ch=mod(g.x+g.y,2.0); vec3 lino=vec3(0.50,0.54,0.50)*(0.9+0.1*vn(p.xz*7.0)); vec3 chk=mix(vec3(0.05,0.07,0.22),vec3(0.9,0.9,0.86),ch);
    float edge=vn(p.xz*1.3+3.0); vec3 alb=mix(lino,chk,smoothstep(0.35,0.65,k+0.5*(edge-0.5)*step(0.01,k)*step(k,0.99)));
    col=alb*lit(p)*0.42;
    vec3 r=reflect(rd,vec3(0,1,0)); float tr=(HC-p.y)/r.y; vec3 rp=p+r*tr; float ri=floor(-rp.z/SP), rz=fract(-rp.z/SP); float pan=smoothstep(0.5,0.3,abs(rp.x))*smoothstep(0.26,0.12,abs(rz-0.5))*step(abs(rp.x),HW);
    col+=vec3(0.9,1.0,0.94)*pan*lightOn(ri)*(0.35+0.5*pow(1.0-abs(rd.y),3.0)); }
  else { // the walls: green to the rail, cream above; a door every four metres, the two sides out of step
    float side=sign(p.x); float zd=fract((-p.z+(side>0.0?2.0:0.0))/SP)-0.5; float door=step(abs(zd)*SP,0.52)*step(p.y,2.08);
    vec3 alb=p.y<1.05?vec3(0.20,0.36,0.30):vec3(0.62,0.62,0.54); alb=mix(alb,vec3(0.16,0.13,0.10),step(abs(p.y-1.05),0.035));
    vec3 dc=vec3(0.36,0.42,0.44); float wn=step(abs(zd)*SP,0.16)*step(abs(p.y-1.55),0.2); dc=mix(dc,vec3(0.02,0.03,0.04)+vec3(0.22,0.03,0.02)*step(0.9,h1(floor((-p.z+(side>0.0?2.0:0.0))/SP)+side*5.0)),wn);
    dc*=0.7+0.3*step(0.03,abs(abs(zd)*SP-0.5)); alb=mix(alb,dc,door);
    col=alb*lit(p)*0.4; }
  col*=exp(-t*0.03)*vec3(0.82,1.0,0.9); col+=vec3(0.004,0.008,0.007)*(1.0-exp(-t*0.05));
  col+=(h2(v*uRes+uT*60.0)-0.5)*0.02;
  o=vec4(pow(aces(col*1.25),vec3(0.4545)),1.0);
}`;

export function buildFuture(fx) { return { mars: fx.program(MARS), orion: fx.program(ORION), ward: fx.program(WARD) }; }
