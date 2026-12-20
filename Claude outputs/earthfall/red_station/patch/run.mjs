// node run.mjs <url> <out.png|-> [waitMs]   env: SAVE='{"earthfall":true}' EVAL='js' WAIT2=ms EVAL2='js' W H
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs'; import path from 'path';
const ROOT=process.env.ROOT||'/home/user/w2/source', NM='/home/user/t/node_modules', PORT=+(process.env.PORT||8140);
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end('404');return;}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(PORT);
const W=+(process.env.W||640),H=+(process.env.H||360);
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const ctx=await br.newContext({viewport:{width:W,height:H},locale:process.env.LOCALE||'en-US'});
await ctx.route('**/*',(route)=>{const u=route.request().url();
  let m=/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\/(.*)$/.exec(u); if(m){return route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(path.join(NM,'three',m[1]))});}
  m=/cdn\.jsdelivr\.net\/npm\/three-mesh-bvh@0\.7\/(.*)$/.exec(u); if(m){return route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(path.join(NM,'three-mesh-bvh',m[1]))});}
  if(!u.startsWith('http://localhost:'+PORT))return route.fulfill({status:200,contentType:'text/css',body:''});
  return route.continue();});
if(process.env.SAVE){ const data=JSON.parse(process.env.SAVE); await ctx.addInitScript((d)=>{ if(!localStorage.getItem('scf.saves.v2')){ const base={scene:'moon',li:0,small:false,moons:0,skyMoons:0,grate:false,gun:false,allLevels:false}; localStorage.setItem('scf.saves.v2',JSON.stringify({v:2,next:2,current:1,migrated:true,slots:[{id:1,created:Date.now(),updated:Date.now(),data:Object.assign(base,d)}]})); } },data); }
const [url,out,wait]=process.argv.slice(2); const pg=await ctx.newPage(); const logs=[];
pg.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&!/GPU stall|GL Driver Message/.test(m.text())))logs.push(m.type()+': '+m.text().slice(0,900)+' @'+(m.location().url||'').split('/').pop());}); pg.on('pageerror',e=>logs.push('PAGEERROR: '+String(e.stack||e).slice(0,900)));
pg.on('requestfailed',r=>logs.push('REQFAIL '+r.url())); pg.on('response',r=>{ if(r.status()>=400) logs.push('HTTP '+r.status()+' '+r.url()); });
pg.on('framenavigated',f=>{ if(f===pg.mainFrame()) console.log('NAV',f.url()); });
await pg.goto('http://localhost:'+PORT+'/'+url,{waitUntil:'load'});
await pg.waitForTimeout(+(wait||25000));
let n=0;
for(const k of ['EVAL','EVAL2','EVAL3','EVAL4','EVAL5','EVAL6']){ if(!process.env[k]) continue; try{ console.log(k, JSON.stringify(await pg.evaluate(process.env[k]))); }catch(e){console.log(k+'ERR',String(e).slice(0,400));}
  await pg.waitForTimeout(+(process.env.WAIT2||3000)); if(out&&out!=='-'&&process.env.SHOTS){ n++; await pg.screenshot({path:out.replace(/\.png$/,'_'+n+'.png')}); } }
if(out&&out!=='-'&&!process.env.SHOTS) await pg.screenshot({path:out});
console.log('==',url,'->',out||'-'); const L=logs.filter(l=>!/HTTP 404|REQFAIL|Failed to load resource/.test(l)); console.log('404s:',[...new Set(logs.filter(l=>/HTTP 404/.test(l)).map(l=>l.split('/').slice(3).join('/')))].join(' ')); console.log(L.join('\n')||'(no console errors or warnings from code)'); await br.close(); srv.close();
