// node bake.mjs <url> <outdir> <size> [t]
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT='/home/user/bake/source', NM='/home/user/t/node_modules', PORT=8150;
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end('404');return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(PORT);
const [url,outdir,size,tt]=process.argv.slice(2); const N=+size||256;
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx=await br.newContext({viewport:{width:320,height:320}});
await ctx.route('**/*',(route)=>{const u=route.request().url(); let m=/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\/(.*)$/.exec(u); if(m)return route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(path.join(NM,'three',m[1]))}); if(!u.startsWith('http://localhost:'+PORT))return route.fulfill({status:200,contentType:'text/css',body:''}); return route.continue();});
const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('PAGEERROR',String(e).slice(0,300)));
await pg.goto('http://localhost:'+PORT+'/'+url,{waitUntil:'load'}); await pg.waitForTimeout(25000);
await pg.evaluate(([N,tt])=>{ const B=__bake,T=B.THREE; window.__satLive=true; __moon.skipFade();
  B.renderer.setPixelRatio(1); B.renderer.setSize(N,N,false); B.composer.setPixelRatio(1); B.composer.setSize(N,N);
  B.camera.fov=90; B.camera.aspect=1; B.camera.updateProjectionMatrix(); B.grade.enabled=false;
  if(tt>=0){ B.uTime.value=tt; } B.megaFrame(B.uTime.value);
  const relay=B.megas[0].g; relay.updateMatrixWorld(true); window.__bp=relay.getWorldPosition(new T.Vector3()); window.__bq=relay.getWorldQuaternion(new T.Quaternion()); relay.visible=false;
  const cc=new T.CubeCamera(1,10,new T.WebGLCubeRenderTarget(4)); cc.coordinateSystem=T.WebGLCoordinateSystem; cc.updateCoordinateSystem(); window.__cc=cc; },[N,tt===undefined?-1:+tt]);
fs.mkdirSync(outdir,{recursive:true});
const names=['px','nx','py','ny','pz','nz'];
for(let i=0;i<6;i++){ const d=await pg.evaluate((i)=>{ const B=__bake; B.camera.position.copy(__bp); B.camera.quaternion.copy(__bq).multiply(__cc.children[i].quaternion); B.camera.updateMatrixWorld(true); B.uCam.value.copy(B.camera.position); B.composer.render(); return B.canvas.toDataURL('image/jpeg',0.9); },i);
  fs.writeFileSync(path.join(outdir,'relay_'+names[i]+'.jpg'),Buffer.from(d.split(',')[1],'base64')); console.log('face',names[i]); }
await br.close(); srv.close();
