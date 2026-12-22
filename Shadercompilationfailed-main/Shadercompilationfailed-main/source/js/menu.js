// The main menu (index.html): what start_game.bat / start_game.command open.
// Behind it, the level-select hall's field of grass, drawn by the hall's own shader (js/hub.js), seen from far out in the field
// where the white screen and the computer behind it are lost in the haze; the view turns slowly. Over it, the game's name in the hall's own
// lettering (the same strokes, ttlBuild in js/hub.js), and three choices:
//   New Game   a new save slot (the existing ones are kept), starting in the playroom
//   Continue   the save played last, where it was left
//   Load Game  every save, to pick one (or delete one: it asks again first); and Import / Export / Export all, which read saves in from
//              a .json file (added as new saves, nothing here is replaced) and write the chosen save, or all of them, out to one
// Saves: js/save.js. On this page the engine's own writes are switched off, so opening the menu never makes or changes a save.
'use strict';
function enterMenu(){
  enterHub();
  HB.menu=true;HB.title=-1;
  HB.x=HP/2-1;HB.z=HP/2-1;P.yaw=2.4;P.pitch=0.05; // halfway between screens: the nearest is ~270 m off, far past where the haze takes it
  G.fade=1;   // out of the white into daylight, as the hall always opens
  MENU.build();
}
const MENU={
  build(){
    const st=document.createElement('style');
    st.textContent=`#gl{cursor:default}#dot,#helpk{display:none!important}
#menu{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3.2vh;color:#111;font:15px/1.35 Tahoma,'Segoe UI','Microsoft YaHei',sans-serif;user-select:none;opacity:0;transition:opacity 1.2s}
#menu.on{opacity:1}#menu.out{opacity:0;transition:opacity .6s}
#mtitle{display:block;pointer-events:none}
#menu .win{width:min(520px,92vw);border-radius:8px 8px 3px 3px;background:#ece9d8;box-shadow:0 0 0 1px #0831d9,0 18px 60px rgba(0,0,0,.45);overflow:hidden;display:flex;flex-direction:column}
#menu .bar{flex:none;height:30px;display:flex;align-items:center;gap:7px;padding:0 6px 0 9px;color:#fff;font:bold 13px Tahoma,sans-serif;text-shadow:1px 1px #0a1a6e;
  background:linear-gradient(#0997ff,#0053ee 8%,#0050ee 40%,#06f 88%,#06f 93%,#005bff 95%,#003dd7 96%,#003dd7)}
#menu .bar .ico{width:16px;height:16px;border-radius:3px;background:linear-gradient(135deg,#ff9a30,#d13a1f);box-shadow:inset 0 0 0 1px rgba(255,255,255,.5)}
#menu .bar .t{flex:1}#menu .bar .x{width:21px;height:21px;border-radius:3px;border:1px solid #fff;background:linear-gradient(#e97a62,#c4371b);display:grid;place-items:center;font:bold 13px/1 Tahoma}
#menu .body{padding:16px 18px 18px;display:flex;flex-direction:column;gap:10px;min-height:0;overflow-y:auto}
#menu button.xp{display:flex;align-items:baseline;justify-content:space-between;gap:12px;width:100%;padding:9px 14px;border:1px solid #003c74;border-radius:3px;cursor:pointer;
  background:linear-gradient(#fff,#ecebe6 86%,#d6d0c5);color:#111;font:15px Tahoma,sans-serif;text-align:left;box-shadow:inset 0 -1px #d6d0c5;outline:none}
#menu button.xp small{color:#555;font-size:13px}
#menu button.xp:hover,#menu button.xp.sel{box-shadow:inset 0 0 0 2px #f8b636,inset 0 -1px #d6d0c5}
#menu button.xp:active{background:linear-gradient(#e5e4dd,#e2e2da 14%,#f1f0eb)}
#menu button.xp:disabled{color:#a7a69c;cursor:default;box-shadow:none;border-color:#c9c7ba}#menu button.xp:disabled small{color:#b8b6aa}
#menu .info{min-height:1.3em;color:#3b4a5a;font-size:12.5px;padding:0 2px}
#menu .list{background:#fff;border:1px solid #7f9db9;max-height:min(40vh,320px);overflow:auto}#mlist .list{min-height:50px}
#menu table{width:100%;border-collapse:collapse;font-size:13px}
#menu th{position:sticky;top:0;background:linear-gradient(#fff,#ebeadb);border-bottom:1px solid #d6d2c2;text-align:left;font-weight:normal;padding:4px 8px;color:#333}
#menu td{padding:6px 8px;border-bottom:1px solid #f0efe8;white-space:nowrap}
#menu tr.row{cursor:pointer}#menu tr.row:hover td,#menu tr.row.sel td{background:#316ac5;color:#fff}
#menu .empty{padding:18px;text-align:center;color:#777}
#menu .row2{display:flex;gap:10px}#menu .row2 button.xp{justify-content:center;white-space:nowrap;padding-left:8px;padding-right:8px;gap:8px}
#menu button.xp.del{color:#9b1c10}#menu button.xp.del.hot{background:linear-gradient(#f27a63,#d63d22 86%,#b02a12);color:#fff;border-color:#7a1a0a}#menu button.xp.del.hot small{color:#ffe1d8}
#menu .conf{background:#fff7d6;border:1px solid #d9b44a;padding:10px 12px;font-size:13.5px;color:#4a3a10}#menu .conf b{color:#9b1c10}
#menu .hint{position:fixed;left:0;right:0;bottom:14px;text-align:center;color:rgba(255,255,255,.75);font-size:12px;text-shadow:0 1px 2px rgba(0,0,0,.6)}
#menu [hidden]{display:none!important}
#menu .ach{display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border-bottom:1px solid #f0efe8}#menu .ach:last-child{border-bottom:0}
#menu .ach i{flex:none;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff6b0,#f1b62e 55%,#b07a10);box-shadow:inset 0 0 0 1px rgba(255,255,255,.6),0 1px 2px rgba(0,0,0,.3)}
#menu .ach.lock i{background:radial-gradient(circle at 35% 35%,#f4f4f0,#c9c7ba 60%,#9a988c);filter:grayscale(1)}
#menu .ach b{display:block;font-size:14px}#menu .ach span{color:#555;font-size:12.5px}#menu .ach.lock b{color:#8a897f}#menu .ach.lock span{color:#a7a69c}
#menu .set{display:grid;grid-template-columns:auto 1fr 52px;align-items:center;gap:9px 12px;font-size:14px}#menu .set label{white-space:nowrap}#menu .set .v{text-align:right;color:#333;font-size:13px}
#menu .set input[type=range]{width:100%;accent-color:#316ac5}#menu .set input.ck{justify-self:start;width:16px;height:16px;margin:0;accent-color:#316ac5}
#menu .seg{grid-column:2/4;display:flex;gap:8px}#menu .seg button.xp{justify-content:center;padding:5px 10px}#menu .seg button.xp.on{background:linear-gradient(#cfe0fb,#b6cff5);border-color:#003c74;font-weight:700}
#menu .keys{max-height:min(34vh,290px);min-height:70px}#menu .krow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:4px 10px;border-bottom:1px solid #f0efe8;font-size:13.5px}#menu .krow:last-child{border-bottom:0}
#menu .krow button.xp{width:auto;min-width:86px;justify-content:center;padding:4px 10px;font:bold 13px Tahoma,sans-serif}#menu .krow.wait button.xp{background:#fff7d6;border-color:#d9b44a;animation:mkb .8s steps(2) infinite}@keyframes mkb{50%{color:transparent}}
#menu .sech{font-size:12.5px;color:#3b4a5a;margin-top:4px}
#menu .achsel{display:flex;align-items:center;gap:8px}#menu .achsel .xp{width:auto;flex:none;padding:5px 12px}#menu .achsel .who{flex:1;text-align:center;font-size:13px;color:#333}`;
    document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend',`<div id="menu">
  <canvas id="mtitle" aria-label="SHADER COMPILATION FAILED"></canvas>
  <div class="win" role="dialog" aria-label="Main menu">
    <div class="bar"><span class="ico"></span><span class="t" id="mwt">C:\\SCF\\start.exe</span><span class="x">×</span></div>
    <div class="body" id="mmain">
      <button class="xp" id="mNew">New Game<small id="mDiff"></small></button>
      <button class="xp" id="mCont">Continue</button>
      <button class="xp" id="mLoad">Load Game</button>
      <button class="xp" id="mAch">Achievements</button>
      <button class="xp" id="mSet">Settings</button>
      <div class="info" id="minfo"></div>
    </div>
    <div class="body" id="machv" hidden>
      <div class="achsel"><button class="xp" id="maPrev">&lt;</button><span class="who" id="maWho"></span><button class="xp" id="maNext">&gt;</button></div>
      <div class="list" id="malist"></div>
      <div class="row2"><button class="xp" id="maBack">Back</button></div>
    </div>
    <div class="body" id="mset" hidden>
      <div class="set">
        <label>Language</label><div class="seg" id="msLang"><button class="xp" data-l="en">English</button><button class="xp" data-l="zh">中文</button></div>
        <label>Difficulty</label><div class="seg" id="msDiff"><button class="xp" data-d="normal">Normal</button><button class="xp" data-d="story">Story</button></div>
        <label for="msS">Mouse sensitivity</label><input type="range" id="msS" min="0.2" max="3" step="0.05"><span class="v" id="msSv"></span>
        <label for="msF">Field of view</label><input type="range" id="msF" min="60" max="130" step="1"><span class="v" id="msFv"></span>
        <label for="msV">Volume</label><input type="range" id="msV" min="0" max="1" step="0.01"><span class="v" id="msVv"></span>
        <label for="msH">Auto-hide tips</label><input type="checkbox" id="msH" class="ck">
      </div>
      <div class="sech">Keys</div>
      <div class="list keys" id="mskeys"></div>
      <div class="row2"><button class="xp" id="msBack">Back</button><button class="xp" id="msDef">Defaults</button></div>
    </div>
    <div class="body" id="mlist" hidden>
      <div class="list"><table><thead><tr><th>Save</th><th>Where</th><th>Moons</th><th>Last played</th></tr></thead><tbody id="mrows"></tbody></table><div class="empty" id="mempty" hidden>No saves yet.</div></div>
      <div class="row2" id="mrow"><button class="xp" id="mBack">Back</button><button class="xp del" id="mDel" disabled>Delete</button><button class="xp" id="mGo" disabled>Load</button></div>
      <div class="row2" id="mrowio"><button class="xp" id="mImp">Import</button><button class="xp" id="mExp" disabled>Export</button><button class="xp" id="mExpAll" disabled>Export all</button></div>
      <div class="info" id="mlinfo"></div><input type="file" id="mfile" accept=".json,application/json" hidden>
      <div class="conf" id="mconf" hidden></div>
      <div class="row2" id="mrowc" hidden><button class="xp" id="mNo">Cancel</button><button class="xp del hot" id="mYes">Delete</button></div>
    </div>
  </div>
</div>`);
    const $m=(id)=>document.getElementById(id),S=window.SCF_SAVE;
    const WHERE=(d)=>({playroom:'The Playroom',level1:'Checkerboard rooms · '+((+d.li||0)+1),level2:'The grey stairs',hub:'The white screen',moon:'Moon Station',bounce:'Bounce house',store:'The store',satellite:'Relay 0417',tower:'The Black Tower',towertop:'Tower top',hospital:'The hospital',spire:'The Spire',backstage:'Backstage',sewer:'The sewer',tvmaze:'The TV maze',earthfall:'Relay 0417',ending:'The Spire'})[d.scene]||'The Playroom';
    const when=(t)=>{const d=new Date(t),p=(n)=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());};
    let leaving=false,pick=null,asking=false;
    const blip=(f,d)=>{try{if(!Snd.ctx)Snd.init();const ac=Snd.ctx;if(!ac)return;if(ac.state==='suspended')ac.resume();const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.value=f;g.gain.setValueAtTime(0.03,t);g.gain.exponentialRampToValueAtTime(0.0001,t+d);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+0.02);}catch(e){}};
    const go=(slot)=>{if(leaving)return;leaving=true;S.select(slot.id);
      try{sessionStorage.setItem('scfResume',JSON.stringify({k:'*',to:S.pageFor(slot).split('#')[0],t:Date.now()}));}catch(e){}   // back where this save was left in that place (js/resume.js)
      blip(220,0.25);$m('menu').classList.add('out');
      document.body.style.transition='opacity .7s';document.body.style.opacity='0';setTimeout(()=>{(window.scfGo?scfGo(S.pageFor(slot)):(location.href=S.pageFor(slot)));},720);};
    const refreshMain=()=>{const last=S.latest();$m('mDiff').textContent=window.SCF_SETTINGS&&SCF_SETTINGS.get('diff')==='story'?'Story':'Normal';   // what a new save would be made with (picked in Settings)
      $m('mCont').disabled=!last;   // Load Game stays open with no saves: it is where one is imported
      $m('minfo').textContent=last?'Last played: Save '+last.id+' — '+WHERE(last.data)+', '+when(last.updated):'No saves yet.';};
    const buttons=()=>[...document.querySelectorAll('#menu .body:not([hidden]) button.xp')].filter((b)=>!b.disabled);
    const focusAt=(i)=>{const b=buttons();if(b.length)b[(i+b.length)%b.length].focus();};
    const showList=(on)=>{$m('mmain').hidden=on;$m('mlist').hidden=!on;$m('mwt').textContent=on?'C:\\SCF\\saves\\':'C:\\SCF\\start.exe';
      if(!on){refreshMain();focusAt(0);return;}
      ask(false);note('');const rows=$m('mrows'),list=S.slots();rows.innerHTML='';pick=null;$m('mGo').disabled=true;$m('mDel').disabled=true;$m('mExp').disabled=true;$m('mExpAll').disabled=!list.length;$m('mempty').hidden=list.length>0;
      for(const s of list){const tr=document.createElement('tr');tr.className='row';
        tr.innerHTML='<td>Save '+s.id+(s.id===S.currentId()?' ●':'')+'</td><td>'+WHERE(s.data)+(s.data.gun?' · size gun':'')+'</td><td>'+(+s.data.moons||0)+'</td><td>'+when(s.updated)+'</td>';
        tr.onclick=()=>{if(asking)return;for(const r of rows.children)r.classList.remove('sel');tr.classList.add('sel');pick=s;$m('mGo').disabled=false;$m('mDel').disabled=false;$m('mExp').disabled=false;blip(660,0.04);};
        tr.ondblclick=()=>go(s);rows.appendChild(tr);}
      if(rows.firstChild)rows.firstChild.onclick();};
    $m('mNew').onclick=()=>{if(!leaving)go(S.newGame());};
    $m('mCont').onclick=()=>{const l=S.latest();if(l)go(l);};
    $m('mLoad').onclick=()=>showList(true);
    // Achievements: each save has its own; < and > go through the saves (the one played last first)
    let achI=0;
    const showAch=(on)=>{$m('mmain').hidden=on;$m('machv').hidden=!on;$m('mwt').textContent=on?'C:\\SCF\\achievements\\':'C:\\SCF\\start.exe';
      if(!on){refreshMain();focusAt(3);return;}achI=0;paintAch();$m('maBack').focus();};
    const paintAch=()=>{const list=S.slots(),A=window.SCF_ACH,L=A?A.LIST:[];const s=list.length?list[(achI%list.length+list.length)%list.length]:null,have=s&&A?A.of(s.data):[];
      const shown=L.filter((a)=>have.includes(a.id));   // only the ones earned: the rest are not shown, nor how many there are
      $m('maWho').textContent=s?'Save '+s.id+' — '+shown.length+' achievement'+(shown.length===1?'':'s'):'No saves yet.';
      $m('maPrev').disabled=$m('maNext').disabled=list.length<2;
      $m('malist').innerHTML=s&&!shown.length?'<div class="empty">No achievements yet.</div>':'';for(const a of shown){const d=document.createElement('div');d.className='ach';d.innerHTML='<i></i><div><b></b><span></span></div>';d.querySelector('b').textContent=a.name;d.querySelector('span').textContent=a.desc;$m('malist').appendChild(d);}};
    $m('mAch').onclick=()=>showAch(true);
    // Settings (js/settings.js, kept for every save): language (js/i18n.js, the menu switches at once), mouse sensitivity, volume, keys.
    // A key: click its button, then press the new key (Esc: leave it as it was). A key another action had swaps over to that one's old key.
    const SS=window.SCF_SETTINGS,KK=window.SCF_KEYS;let waitK=null;
    const paintLang=()=>{for(const b of document.querySelectorAll('#msLang button'))b.classList.toggle('on',b.dataset.l===(window.SCF_LANG?SCF_LANG():'en'));};
    for(const b of document.querySelectorAll('#msLang button'))b.onclick=()=>{if(window.SCF_SETLANG)SCF_SETLANG(b.dataset.l);paintLang();blip(660,0.04);};
    const paintDiff=()=>{for(const b of document.querySelectorAll('#msDiff button'))b.classList.toggle('on',b.dataset.d===((SS&&SS.get('diff'))||'normal'));};
    for(const b of document.querySelectorAll('#msDiff button'))b.onclick=()=>{if(SS)SS.set('diff',b.dataset.d);paintDiff();blip(660,0.04);};   // difficulty for new saves (a save keeps the one it was made with: js/save.js)
    const showSV=()=>{$m('msSv').textContent=(+$m('msS').value).toFixed(2)+'×';$m('msVv').textContent=Math.round($m('msV').value*100)+'%';$m('msFv').textContent=$m('msF').value+'°';};
    $m('msF').oninput=()=>{if(SS)SS.set('fov',+$m('msF').value);showSV();};
    $m('msS').oninput=()=>{if(SS)SS.set('sens',+$m('msS').value);showSV();};
    $m('msV').oninput=()=>{if(SS)SS.set('vol',+$m('msV').value);showSV();};
    $m('msV').onchange=()=>blip(660,0.06);
    $m('msH').onchange=()=>{if(SS)SS.set('autoHide',$m('msH').checked);blip(660,0.04);};   // tips and objectives hide themselves after a while   // hear the new volume
    const paintKeys=()=>{const box=$m('mskeys');box.innerHTML='';if(!KK)return;
      for(const a of KK.LIST){const r=document.createElement('div');r.className='krow'+(waitK===a.id?' wait':'');r.innerHTML='<span></span><button class="xp"></button>';
        r.querySelector('span').textContent=a.name;const b=r.querySelector('button');b.textContent=waitK===a.id?'...':KK.key(a.id);
        b.onclick=()=>{waitK=waitK===a.id?null:a.id;paintKeys();blip(660,0.04);if(waitK)box.querySelector('.krow.wait button').focus();};box.appendChild(r);}
      $m('msDef').disabled=!KK.changed();};
    const showSet=(on)=>{$m('mmain').hidden=on;$m('mset').hidden=!on;$m('mwt').textContent=on?'C:\\SCF\\settings\\':'C:\\SCF\\start.exe';waitK=null;
      if(!on){refreshMain();focusAt(4);return;}
      if(SS){$m('msS').value=SS.get('sens');$m('msF').value=SS.get('fov')||90;$m('msV').value=SS.get('vol');$m('msH').checked=SS.get('autoHide')!==false;}showSV();paintLang();paintDiff();paintKeys();$m('msBack').focus();};
    $m('mSet').onclick=()=>showSet(true);
    $m('msBack').onclick=()=>showSet(false);
    $m('msDef').onclick=()=>{if(KK)KK.reset();waitK=null;paintKeys();blip(520,0.1);$m('msBack').focus();};
    // the next key press, while a key button is waiting, is the new key (read before anything else hears it)
    window.addEventListener('keydown',(e)=>{if(!waitK)return;e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
      const c=window.SCF_REALCODE?SCF_REALCODE(e):e.code,id=waitK;waitK=null;
      if(c!=='Escape'&&KK){KK.set(id,c);blip(520,0.08);}paintKeys();const b=[...$m('mskeys').querySelectorAll('button')][KK?KK.LIST.findIndex((a)=>a.id===id):0];if(b)b.focus();},true);
    $m('maBack').onclick=()=>showAch(false);
    $m('maPrev').onclick=()=>{achI--;paintAch();blip(660,0.04);};
    $m('maNext').onclick=()=>{achI++;paintAch();blip(660,0.04);};
    $m('mBack').onclick=()=>showList(false);
    $m('mGo').onclick=()=>{if(pick)go(pick);};
    // Delete: ask again, in the window itself, before anything is gone
    function ask(on){asking=on&&!!pick;$m('mrow').hidden=asking;$m('mrowio').hidden=asking;$m('mlinfo').hidden=asking;$m('mconf').hidden=!asking;$m('mrowc').hidden=!asking;
      if(asking){$m('mconf').innerHTML='Delete <b>Save '+pick.id+'</b> &mdash; '+WHERE(pick.data)+', '+when(pick.updated)+'?<br>This cannot be undone.';$m('mNo').focus();blip(330,0.12);}}
    $m('mDel').onclick=()=>{if(pick)ask(true);};
    $m('mNo').onclick=()=>{ask(false);$m('mDel').focus();};
    $m('mYes').onclick=()=>{if(!pick)return;const id=pick.id;S.remove(id);blip(140,0.3);showList(true);note('Save '+id+' deleted.');};
    // Export: the chosen save, or all of them, written out as a .json file (a download). Import: a file like that read back in;
    // every save in it is added as a new one, and nothing already here is touched.
    const note=(t)=>{$m('mlinfo').textContent=t;};
    const stamp=()=>{const d=new Date(),p=(n)=>String(n).padStart(2,'0');return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes());};
    const saveOut=(id)=>{const o=S.exportSlots(id);if(!o.slots.length)return;const name='scf-'+(id==null?'saves':'save-'+id)+'-'+stamp()+'.json';
      const url=URL.createObjectURL(new Blob([JSON.stringify(o,null,1)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
      blip(520,0.1);note((id==null?o.slots.length+' save'+(o.slots.length>1?'s':''):'Save '+id)+' exported to '+name+'.');};
    $m('mExp').onclick=()=>{if(pick)saveOut(pick.id);};
    $m('mExpAll').onclick=()=>saveOut(null);
    $m('mImp').onclick=()=>{$m('mfile').value='';$m('mfile').click();};
    $m('mfile').onchange=()=>{const f=$m('mfile').files[0];if(!f)return;
      if(f.size>2e6){blip(140,0.3);note('That file is too big to be a save.');return;}
      const rd=new FileReader();rd.onerror=()=>{blip(140,0.3);note('Could not read that file.');};
      rd.onload=()=>{let made=null;try{made=S.importSlots(JSON.parse(String(rd.result)));}catch(e){made=null;}
        if(!made||!made.length){blip(140,0.3);note('Not a save file.');return;}
        showList(true);blip(520,0.1);note(made.length+' save'+(made.length>1?'s':'')+' imported as Save '+made.map((s)=>s.id).join(', ')+'.');};
      rd.readAsText(f);};
    document.addEventListener('focusin',(e)=>{for(const b of document.querySelectorAll('#menu button.xp'))b.classList.toggle('sel',b===e.target);});
    window.addEventListener('keydown',(e)=>{
      if(leaving)return;const kc=window.SCF_REALCODE?SCF_REALCODE(e):e.code,onList=!$m('mlist').hidden;
      if(onList&&asking){if(kc==='Escape'){e.preventDefault();ask(false);}else if(kc==='Enter'){e.preventDefault();document.activeElement&&document.activeElement.click();}return;}
      if(onList&&kc==='Delete'&&pick){e.preventDefault();ask(true);return;}
      if(kc==='Escape'&&onList){showList(false);return;}
      if(!$m('mset').hidden){if(kc==='Escape'){showSet(false);return;}if(kc==='ArrowLeft'||kc==='ArrowRight')return;}
      if(!$m('machv').hidden){if(kc==='Escape'){showAch(false);return;}if(kc==='ArrowLeft'){$m('maPrev').click();return;}if(kc==='ArrowRight'){$m('maNext').click();return;}}
      if(onList&&(kc==='ArrowUp'||kc==='ArrowDown')){const rows=[...$m('mrows').children];if(!rows.length)return;e.preventDefault();
        let i=rows.findIndex((r)=>r.classList.contains('sel'));i=Math.max(0,Math.min(rows.length-1,i+(kc==='ArrowUp'?-1:1)));rows[i].onclick();rows[i].scrollIntoView({block:'nearest'});return;}
      if(onList&&kc==='Enter'){e.preventDefault();if(pick)go(pick);return;}
      if(kc==='ArrowUp'||kc==='ArrowDown'){e.preventDefault();const b=buttons(),i=b.indexOf(document.activeElement);focusAt(i<0?0:i+(kc==='ArrowUp'?-1:1));blip(660,0.04);}
    },true);
    // the name, in the hall's lettering, laid over the top of the view
    const tc=$m('mtitle');
    const paintTitle=()=>{const dpr=Math.min(window.devicePixelRatio||1,2),W=Math.round(innerWidth*dpr),H=Math.round(innerHeight*dpr);
      ttlBuild(W,Math.round(H*0.62));const im=TT.img;tc.width=im.width;tc.height=im.height;tc.style.width=(im.width/dpr)+'px';tc.style.height=(im.height/dpr)+'px';
      const c2=tc.getContext('2d');c2.clearRect(0,0,tc.width,tc.height);c2.drawImage(im,0,0);};
    paintTitle();addEventListener('resize',paintTitle);
    refreshMain();focusAt(0);
    requestAnimationFrame(()=>{$m('menu').classList.add('on');focusAt(0);});
  },
};
