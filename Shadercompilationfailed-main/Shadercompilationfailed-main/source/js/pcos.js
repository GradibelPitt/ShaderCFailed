// The computer behind the level-select screen, once it has power (js/hubpc.js opens this with window.PCOS.open()).
// A full-screen 90s-style desktop (its own OS, Lucid 95: no real Windows names or marks, user 2026-12-10), after the user's own DH Midterm project: My Computer, My Documents, the Recycle Bin,
// a web browser (NetWalker), a command prompt. The power button at the bottom left shuts it down and gives you back the field.
// On the disk: the diary of the man this all belongs to (he has Alzheimer's, he is in hospital, he is stuck in this dream).
// The way out of the dream: in the MS-DOS prompt, `su` with the root password (it is somewhere in his files) uploads his consciousness,
// and he wakes: in a pod, in the black tower (blacktower.html, which opens with him pulling the tube out and pushing the lid open).
// Load this before js/gmenu.js: while the computer is open it takes every key first (so typing a G does not open the book).
'use strict';
(function () {
  const PASS = ['wakeup'];   // behind the door at the top of STAIRS.EXE, the game on his desktop (and the voice under the doctor's voice in the glitch, js/glitch.js); any capitals or spaces will do
  const T = (lines) => lines.join('\n');
  // ---------------------------------------------------------------- the disk
  const F = (name, text, date) => ({ type: 'file', name, text, date: date || '' });
  const D = (name, kids) => ({ type: 'dir', name, kids });
  const DIARY = [
    F('The Stairs.txt', T([
      'Dr. Lin says I should write things down while I still can.',
      'So. Writing things down.',
      '',
      'Some mornings I do not know the nurse. Some mornings I do not',
      'know the room. Yesterday I asked for Margaret. Margaret has been',
      'gone eleven years. The nurse was very kind about it.',
      '',
      'I keep having the same dream.',
      'A grey place. Stairs, only stairs. Stairs going up into stairs',
      'going down, sideways, upside down, all of them grey, all of them',
      'leading back to themselves. No colour. No sound but my own feet.',
      'I walk for hours. I never get anywhere.',
      '',
      'When I wake up I am not sure I have woken up.',
      'Lately I am not sure I ever leave.',
      '',
      'If I could get on a rocket - just once - it would take me up,',
      'straight up, out of that place. Up is the one way those stairs',
      'never really go.',
      '',
      'I wish I could ride a rocket out of here.',
    ]), '09/02/2023'),
    F('03-14.txt', T([
      'The old computer still works. Dr. Lin had it set up for me.',
      'There is a part of it I am not allowed into ("root", they call it).',
      'Dr. Lin says I do not need it. Dr. Lin says that about a lot of things.',
      '',
      'I feel like I knew the password once. A word on the tip of my',
      'tongue every morning, gone by breakfast.',
    ]), '03/14/2023'),
    F('05-02.txt', T([
      'Made tea. Found a cup of tea already on the table, still warm.',
      'Drank both. Did not tell anyone.',
      '',
      'Dr. Lin asked if I still see the tower. I said no.',
      'That was a lie. I am getting better at lying than at remembering.',
    ]), '05/02/2023'),
    F('07-19.txt', T([
      'They moved me to a new room. Window faces a wall.',
      'At night the corridor light comes under the door and it looks like',
      'the bottom step of a staircase.',
      '',
      'I counted the steps in the dream tonight. I got to four hundred',
      'and then I was at the bottom again.',
    ]), '07/19/2023'),
    F('11-30.txt', T([
      'cant find the',
      '',
      'the word for the thing you sleep in',
      '',
      'bed. bed. writing it here so it stays',
    ]), '11/30/2023'),
    F('The game.txt', T([
      'Dr. Lin put a game on the computer. STAIRS.',
      'It is the dream. Grey steps going up, and me on them.',
      '"Good for the memory," Dr. Lin says.',
      '',
      'I have never got to the top. I always end up at the bottom again.',
      '',
      'Dr. Lin says the password for the locked part of this computer',
      'is up there, behind the door at the top. "As a joke," Dr. Lin',
      'says. "Nobody gets to the top."',
    ]), '12/02/2023'),
  ];
  const ROOT = D('C:', [
    D('My Documents', [D('Diary', DIARY), F('grocery list.txt', T(['milk', 'eggs', 'bread', 'milk', 'milk']), '06/08/2023')]),
    D('Program Files', [D('NetWalker', [F('readme.txt', 'NetWalker 3.0\nThank you for choosing NetWalker.')]), D('Accessories', [F('notepad.exe', '[program]')])]),
    D('Lucid', [F('lucid.ini', T(['[lucid]', 'load=', 'run=', '', '[Desktop]', 'Wallpaper=field.bmp', 'TileWallpaper=0'])), F('system.ini', '[boot]\nshell=Explorer.exe'), F('field.bmp', '[image]')]),
    F('autoexec.bat', T(['@ECHO OFF', 'PROMPT $P$G', 'PATH C:\\LUCID;C:\\LUCID\\COMMAND'])),
    F('config.sys', T(['DEVICE=C:\\LUCID\\HIMEM.SYS', 'FILES=40'])),
  ]);
  const BIN = D('Recycle Bin', []);   // empty: the old password note and letter belonged to the shelved rocket story
  // The case notes: his "doctor's" session logs, left on his own disk by the care software (C:\Program Files\Lucid Care\sessions).
  // The story is only hinted at: the patient has no name here, only a number, and the notes get stranger the further the save has got
  // (window.SCF_GLITCH.stage(), js/glitch.js); with every level unlocked by Admin settings they are all there.
  const HEAD = (n, date) => ['LUCID CARE  |  SESSION LOG', 'PATIENT: S-0417              ATTENDING: DR. LIN', 'SESSION: ' + n + '                   ' + date, '-----------------------------------------------', ''];
  const NOTE = (n, date, lines) => F('session_' + n + '.log', T(HEAD(n, date).concat(lines)), date);
  const NOTES = [
    NOTE('01', '02/06/2023', ['Patient oriented to place, not to date.', 'Reports a recurring dream: "a tall black building".', 'Reports waking up "somewhere else" for a moment, then here.', '', 'Assessment: early-onset memory disorder, progressive.', 'Plan: structured memory training. Begin with the', 'checkerboard module. Encourage the diary.']),
    NOTE('02', '03/14/2023', ['Patient completed the first module. Within expected range.', 'Asked why the sky "loads in late" in the mornings.', 'Reassured. Phrase noted.', '', 'Diary entries consistent with diagnosis.', 'Patient believes the diary. Good.']),
    NOTE('03', '05/02/2023', ['Episode reported. Patient says the surfaces "lost their', 'colour" for several seconds. "Everything was grey, like', 'it was not finished."', 'Explained: a known symptom. Breathing exercise given.', '', 'Memory suppression dose increased   0.4 -> 0.6']),
    NOTE('04', '07/19/2023', ['Patient again describes the black tower.', 'New details: rows of pods, red light, "people asleep', 'in them". Says one of the pods was his.', '', 'Patient asked whether I am real.', 'I said yes.', '', 'Note: do not let him ask that again.']),
    NOTE('05', '09/02/2023', ['Patient found the grey stairwell. Not scheduled.', 'Asset coverage in that sector is below threshold.', 'Patch requested.', '', 'Dose increased   0.6 -> 0.9', 'Stamp integrity  71%']),
    NOTE('06', '11/30/2023', ['Patient has stopped describing the tower.', 'He draws it instead. Every page.', '', 'Environment recompiled after every session now.', 'Compile errors are rising.', '', '  ERROR: shader compilation failed', '         subject memory mismatch']),
    NOTE('07', '12/01/2023', ['Diagnosis: no abnormality.', '', '', 'Maintain diagnosis.']),
  ];
  // the breaches (js/save.js SCF_BREACH): each one the player opens leaves a log of its own after 07. Written by the care software, not by him.
  const BRK = (id) => { try { if (window.SCF_BREACH) return SCF_BREACH.has(id); const d = window.SCF_SAVE && SCF_SAVE.all(); return !!(d && d[{ cinema: 'breachCinema', sat: 'breachSat', hub: 'breachHub' }[id]]); } catch (e) { return false; } };
  const STAMP = () => { try { return window.SCF_BREACH ? SCF_BREACH.stamp() : 71; } catch (e) { return 71; } };
  const LATE_NOTES = () => {
    const out = [];
    if (BRK('cinema')) out.push(NOTE('08', '12/02/2023', ['Subject synchronised with the projection.', 'Pool asset failed to recompile.', 'Do not show session footage to subject again.', '', 'Unscheduled access: BACKSTAGE.', 'Subject was seen above the rigging. Not alone.', '', 'Stamp integrity  ' + STAMP() + '%']));
    if (BRK('sat')) out.push(NOTE('09', '12/03/2023', ['Relay 0417 offline.', 'Lunar asset reverted to placeholder colour.', 'Patch denied.', '', 'Pod crashed in the field sector. Subject inside.', 'He did not ask where he had been.', '', 'Stamp integrity  ' + STAMP() + '%']));
    return out;
  };
  const SESS = D('sessions', []);
  ROOT.kids.find((k) => k.name === 'Program Files').kids.push(D('Lucid Care', [F('readme.txt', T(['Lucid Care Patient Monitor 2.1', '', 'This folder is kept up to date remotely.', 'Do not open. Do not move. Do not delete.']), '01/09/2023'), SESS]));
  function syncNotes() {
    let st = 0; try { st = window.SCF_GLITCH ? SCF_GLITCH.stage() : 0; } catch (e) { st = 0; }
    const all = !!(window.SCF_SAVE && SCF_SAVE.get('allLevels')), n = all ? NOTES.length : Math.max(2, Math.min(NOTES.length, st - 1));
    SESS.kids = NOTES.slice(0, n).concat(LATE_NOTES()); SESS.kids.forEach((k) => { k.parent = SESS; });
  }
  ROOT.kids.forEach(function link(n) { if (n.type === 'dir') n.kids.forEach((k) => { k.parent = n; link(k); }); });
  ROOT.kids.forEach((k) => { k.parent = ROOT; });
  BIN.kids.forEach((k) => { k.parent = BIN; });
  const pathOf = (n) => { if (n === BIN) return 'Recycle Bin'; const p = []; for (let x = n; x; x = x.parent) p.unshift(x.name); return p.join('\\') + (n === ROOT ? '\\' : ''); };
  const find = (dir, name) => (dir.kids || []).find((k) => k.name.toLowerCase() === name.toLowerCase());

  // ---------------------------------------------------------------- look
  const ICON = {
    stairs: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="2" y="2" width="28" height="28" fill="#111" stroke="#c0c0c0" stroke-width="2"/><path d="M5 26h6v-5h6v-5h6v-5h4v15z" fill="#8a8a8a"/><rect x="22" y="4" width="6" height="7" fill="#fffaf0"/></svg>'),
    // DRIVE.EXE (js/pcdrive.js): sky, the field, a grey road with red fences, the tug from behind
    drive: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="2" y="2" width="28" height="28" fill="#5f9fd1" stroke="#c0c0c0" stroke-width="2"/><rect x="3" y="13" width="26" height="16" fill="#4a8e22"/><path d="M14 13h4l9 16H5z" fill="#68686e"/><path d="M3 18l11-5M29 18l-11-5" stroke="#c4262b"/><rect x="15.5" y="18" width="1" height="2" fill="#ececec"/><rect x="11" y="20" width="10" height="2" fill="#d8661a"/><rect x="14" y="18" width="4" height="3" fill="#26262a"/><rect x="10" y="22" width="12" height="4" fill="#dcdee0"/><rect x="11" y="23" width="2" height="1" fill="#d11d1d"/><rect x="19" y="23" width="2" height="1" fill="#d11d1d"/><rect x="9" y="25" width="3" height="3" fill="#151515"/><rect x="20" y="25" width="3" height="3" fill="#151515"/><rect x="20" y="17" width="2" height="2" fill="#ffb11e"/></svg>'),
    // (2026-12-10, user: no real Windows / Netscape marks, for copyright: these three are drawn here, the old PNGs in img/pc are no longer used)
    computer: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="5" y="3" width="22" height="17" fill="#d8d0bc" stroke="#000"/><rect x="8" y="6" width="16" height="11" fill="#0a5a5a" stroke="#555"/><path d="M10 15h3v-3h3v-3h3v-2h2v8z" fill="#7fe0c8"/><rect x="12" y="20" width="8" height="3" fill="#bdb49e" stroke="#000"/><rect x="3" y="24" width="26" height="5" fill="#d8d0bc" stroke="#000"/><path d="M6 26h20M6 27.5h14" stroke="#7a735f"/><rect x="22" y="18" width="3" height="1" fill="#2b2"/></svg>'),
    bin: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><path d="M6 8h20l-2 21H8z" fill="#c9c9c9" stroke="#000"/><path d="M10 9l1 19M14 9l.5 19M18 9l-.5 19M22 9l-1 19M7 14h18M7.5 20h17M8 25.5h16" stroke="#7d7d7d"/><rect x="4" y="5" width="24" height="3" fill="#e4e4e4" stroke="#000"/><path d="M12 3h8v2h-8z" fill="#9a9a9a" stroke="#000"/></svg>'),
    netscape: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><circle cx="16" cy="16" r="13" fill="#1d5fb8" stroke="#000"/><path d="M16 3v26M3 16h26M5.5 9h21M5.5 23h21" stroke="#9cc8ff"/><ellipse cx="16" cy="16" rx="6" ry="13" fill="none" stroke="#9cc8ff"/><path d="M9 11l4-2 3 3-1 4-4 1-2-3zM19 17l5-1 2 4-4 4-3-2z" fill="#3fa34d" stroke="#1d5a28"/><path d="M22 5l7-2-2 7z" fill="#f2c94c" stroke="#000"/></svg>'),
    folder: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><path d="M2 8h11l2 3h15v17H2z" fill="#c8a400" stroke="#000"/><path d="M2 13h28v15H2z" fill="#fde26b" stroke="#000"/></svg>'),
    file: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><path d="M7 3h13l6 6v20H7z" fill="#fff" stroke="#000"/><path d="M20 3v6h6" fill="#ccc" stroke="#000"/><path d="M10 13h12M10 16h12M10 19h12M10 22h8" stroke="#000080"/></svg>'),
    dos: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="2" y="5" width="28" height="22" fill="#c0c0c0" stroke="#000"/><rect x="2" y="5" width="28" height="4" fill="#000080"/><rect x="4" y="11" width="24" height="14" fill="#000"/><path d="M6 15h4M6 19h10" stroke="#c0c0c0" stroke-width="2"/></svg>'),
    exe: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect x="4" y="6" width="24" height="20" fill="#fff" stroke="#000"/><rect x="4" y="6" width="24" height="4" fill="#000080"/></svg>'),
  };
  const CSS = `
#pcos{position:fixed;inset:0;z-index:25;background:#000;font:13px/1.25 Tahoma,'MS Sans Serif','Segoe UI',Arial,sans-serif;color:#000;user-select:none;-webkit-user-select:none;cursor:default}
#pcos[hidden]{display:none}
#pcos .scr{position:absolute;inset:0;overflow:hidden;transform-origin:50% 50%;background:linear-gradient(#3b74d4 0%,#7aaee9 46%,#bdd8f3 60%,#5fa83c 61%,#428f2b 80%,#2e6c1f 100%)}
#pcos .scr.on{animation:pc_on .55s ease-out}@keyframes pc_on{0%{transform:scale(1,0.004);filter:brightness(4)}50%{transform:scale(1,0.004)}100%{transform:scale(1,1);filter:none}}
#pcos .crt{position:absolute;inset:0;pointer-events:none;z-index:50;background:repeating-linear-gradient(rgba(0,0,0,.13) 0 1px,transparent 1px 3px),radial-gradient(ellipse at center,transparent 60%,rgba(0,0,0,.45) 100%);animation:pc_fl 3s infinite}
@keyframes pc_fl{0%,100%{opacity:.95}50%{opacity:.85}}
#pcos .cloud{position:absolute;left:58%;top:30%;width:120px;height:26px;border-radius:26px;background:rgba(255,255,255,.85);box-shadow:60px -14px 0 -4px rgba(255,255,255,.7)}
#pcos .icons{position:absolute;left:10px;top:12px;display:flex;flex-direction:column;flex-wrap:wrap;gap:18px;height:calc(100% - 60px)}
#pcos .ic{width:78px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:2px}
#pcos .ic img{width:32px;height:32px;image-rendering:pixelated}
#pcos .ic span{color:#fff;text-shadow:1px 1px 0 #000;padding:0 2px;font-size:12px}
#pcos .ic.sel span{background:#000080;outline:1px dotted #fff;text-shadow:none}
#pcos .ic.sel img{filter:brightness(.6) sepia(1) hue-rotate(190deg) saturate(4)}
#pcos .bev{background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080,inset 1px 1px #dfdfdf}
#pcos .inset{border:2px solid;border-color:#808080 #fff #fff #808080;box-shadow:inset 1px 1px #000}
#pcos button{font:inherit;color:#000;background:#c0c0c0;border:2px solid;border-color:#fff #000 #000 #fff;box-shadow:inset -1px -1px #808080,inset 1px 1px #dfdfdf;padding:2px 8px;min-height:24px}
#pcos button:active,#pcos button.dn{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080}
#pcos .bar{position:absolute;left:0;right:0;bottom:0;height:32px;display:flex;align-items:center;gap:4px;padding:0 3px;z-index:40;border-top:2px solid #fff}
#pcos .pwr{width:30px;height:26px;padding:0;display:flex;align-items:center;justify-content:center;color:#b00;font-weight:bold;font-size:15px}
#pcos .start{font-weight:bold;display:flex;align-items:center;gap:5px;height:26px}
#pcos .start i{width:16px;height:14px;display:inline-block;background:url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 14%22 shape-rendering=%22crispEdges%22%3E%3Cpath d=%22M1 13h4V9h4V5h4V1h2v12z%22 fill=%22%23008080%22 stroke=%22%23000%22/%3E%3C/svg%3E') center/contain no-repeat}
#pcos .tasks{display:flex;gap:3px;flex:1;overflow:hidden}
#pcos .tasks button{width:160px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;height:26px}
#pcos .tray{height:24px;display:flex;align-items:center;padding:0 10px}
#pcos .menu{position:absolute;left:36px;bottom:32px;z-index:45;width:210px;display:flex}
#pcos .menu[hidden]{display:none}
#pcos .menu .side{width:24px;background:linear-gradient(#000080,#1084d0);color:#c0c0c0;writing-mode:vertical-rl;transform:rotate(180deg);font-weight:bold;font-size:17px;padding:6px 3px}
#pcos .menu ul{list-style:none;margin:0;padding:2px;flex:1}#pcos .menu li{padding:7px 10px;display:flex;align-items:center;gap:8px}#pcos .menu li img{width:22px;height:22px}
#pcos .menu li:hover{background:#000080;color:#fff}#pcos .menu hr{border:0;border-top:1px solid #808080;border-bottom:1px solid #fff;margin:2px}
#pcos .win{position:absolute;display:flex;flex-direction:column;min-width:260px;min-height:140px;padding:2px}
#pcos .tt{height:22px;display:flex;align-items:center;gap:5px;padding:0 3px 0 5px;color:#fff;font-weight:bold;background:linear-gradient(90deg,#808080,#b5b5b5)}
#pcos .win.top .tt{background:linear-gradient(90deg,#000080,#1084d0)}
#pcos .tt span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pcos .tt img{width:16px;height:16px}
#pcos .tt button{width:18px;height:16px;min-height:0;padding:0;font-size:11px;line-height:10px;font-weight:bold}
#pcos .mb{display:flex;gap:2px;padding:2px 2px}#pcos .mb span{padding:1px 6px}#pcos .mb span:first-letter{text-decoration:underline}
#pcos .addr{display:flex;align-items:center;gap:6px;padding:2px 4px}#pcos .addr div{flex:1;background:#fff;padding:2px 4px}
#pcos .body{flex:1;margin:2px;background:#fff;overflow:auto;position:relative}
#pcos .grid{display:flex;flex-wrap:wrap;align-content:flex-start;gap:10px;padding:10px}
#pcos .grid .ic span{color:#000;text-shadow:none}#pcos .grid .ic.sel span{color:#fff}
#pcos .status{display:flex;gap:2px;padding:2px}#pcos .status div{flex:1;padding:1px 4px}
#pcos pre.np{margin:0;padding:6px 8px;font:14px/1.35 'Lucida Console','Courier New',monospace;white-space:pre;user-select:text;-webkit-user-select:text}
#pcos .dos{background:#000;color:#c0c0c0;font:15px/1.3 'Lucida Console',Consolas,'Courier New',monospace;padding:6px 8px;white-space:pre-wrap;word-break:break-all;cursor:text}
#pcos .dos .cur{display:inline-block;width:.6em;height:1em;background:#c0c0c0;vertical-align:text-bottom;animation:pc_cur 1s steps(1) infinite}@keyframes pc_cur{50%{opacity:0}}
#pcos .dos.up{animation:pc_shake .09s infinite}#pcos .dos.up .ln{display:inline-block;animation:pc_j .16s steps(2) infinite}
@keyframes pc_shake{0%{transform:translate(0,0)}25%{transform:translate(-2px,1px)}50%{transform:translate(2px,-1px)}75%{transform:translate(-1px,-2px)}100%{transform:translate(1px,2px)}}
@keyframes pc_j{0%{transform:translateX(-3px);color:#9effa0}100%{transform:translateX(3px);color:#fff}}
#pcos .static{width:100%;height:100%;display:block;image-rendering:pixelated;background:#000}
#pcos .splash,#pcos .bye{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px}
#pcos .splash{background:linear-gradient(#000 0,#0b1e5e 100%);color:#fff;font:bold 28px Tahoma,Arial,sans-serif}
#pcos .splash small{font:13px Tahoma,Arial;color:#9db3ff}#pcos .splash .pb{width:240px;height:12px;border:1px solid #9db3ff;overflow:hidden}#pcos .splash .pb i{display:block;height:100%;width:30%;background:repeating-linear-gradient(90deg,#3b6cff 0 10px,#9db3ff 10px 14px);animation:pc_pb 1.2s linear infinite}
@keyframes pc_pb{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
#pcos .bye{background:#000;color:#ff8a00;font:22px 'Lucida Console',monospace;text-align:center}
#pcos .end{position:absolute;inset:0;z-index:70;background:#fff;opacity:0;transition:opacity 1.4s;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:18px;font:19px/1.6 Georgia,'Times New Roman',serif;color:#2a2f33;text-align:center;padding:0 10vw}
#pcos .end.dark{background:#0d1012;color:#cfd6d8}
#pcos .end h2{font:normal 13px/1 Tahoma,Arial;letter-spacing:.35em;color:#8a969a;margin:0}
#pcos .end h1{font:normal 40px/1.1 Georgia,serif;margin:0;letter-spacing:.06em}
#pcos .end p{margin:0;opacity:0;transition:opacity 1.6s}#pcos .end p.in{opacity:1}
#pcos .end .btns{display:flex;gap:12px;opacity:0;transition:opacity 1.6s}#pcos .end .btns.in{opacity:1}
`;
  let root = null, scr = null, wins = [], zTop = 10, openFlag = false, focusWin = null, booting = 0;
  const $ = (s, el) => (el || root).querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function build() {
    if (root) return;
    const st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    root = el('div'); root.id = 'pcos'; root.hidden = true; document.body.appendChild(root);
    // nothing in here reaches the game underneath
    for (const ev of ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'contextmenu', 'mousemove', 'pointerdown', 'pointerup']) root.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'contextmenu') e.preventDefault(); });
  }
  function desktop() {
    root.innerHTML = '';
    scr = el('div', 'scr'); root.appendChild(scr); root.appendChild(el('div', 'crt'));
    scr.appendChild(el('i', 'cloud'));
    const icons = el('div', 'icons'); scr.appendChild(icons);
    const items = [
      ['computer', 'My Computer', () => explorer(ROOT)], ['folder', 'My Documents', () => explorer(find(ROOT, 'My Documents'))],
      ['bin', 'Recycle Bin', () => explorer(BIN)], ['netscape', 'NetWalker', netscape], ['dos', 'Command Prompt', dos], ['stairs', 'STAIRS.EXE', stairs], ['drive', 'DRIVE.EXE', drive],
    ];
    for (const [ic, name, fn] of items) icons.appendChild(iconEl(ic, name, fn, icons));
    const bar = el('div', 'bar bev'); scr.appendChild(bar);
    const pwr = el('button', 'pwr', '&#x23FB;'); pwr.title = 'Turn off the computer'; pwr.onclick = shutDown; bar.appendChild(pwr);
    const start = el('button', 'start', '<i></i>Start'); bar.appendChild(start);
    bar.appendChild(el('div', 'tasks'));
    const tray = el('div', 'tray inset', ''); bar.appendChild(tray); clock(tray);
    const menu = el('div', 'menu bev', '<div class="side">Lucid 95</div><ul><li data-a="docs"><img src="' + ICON.folder + '">Documents</li><li data-a="dos"><img src="' + ICON.dos + '">Command Prompt</li><li data-a="np"><img src="' + ICON.netscape + '">NetWalker</li><hr><li data-a="off"><img src="' + ICON.computer + '">Shut Down...</li></ul>');
    menu.hidden = true; scr.appendChild(menu);
    start.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; start.classList.toggle('dn', !menu.hidden); };
    menu.onclick = (e) => { const li = e.target.closest('li'); if (!li) return; menu.hidden = true; start.classList.remove('dn'); ({ docs: () => explorer(find(ROOT, 'My Documents')), dos, np: netscape, off: shutDown })[li.dataset.a](); };
    scr.addEventListener('mousedown', (e) => { if (!e.target.closest('.menu') && !e.target.closest('.start')) { menu.hidden = true; start.classList.remove('dn'); } if (e.target === scr || e.target.classList.contains('icons')) icons.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); });
  }
  function clock(tray) { const f = () => { const d = new Date(); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'), ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; tray.textContent = h + ':' + m + ' ' + ap; }; f(); clearInterval(clock.t); clock.t = setInterval(f, 10000); }
  function iconEl(ic, name, fn, group) {
    const d = el('div', 'ic', '<img draggable="false" src="' + (ICON[ic] || ic) + '"><span>' + esc(name) + '</span>');
    d.addEventListener('mousedown', () => { group.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); d.classList.add('sel'); });
    d.addEventListener('dblclick', fn); return d;
  }
  // ---------------------------------------------------------------- sound
  // Made with the hall's own sound (Snd, js/engine.js), so its volume and mute hold here too; silent on a page without it.
  let sndT = [];   // what is still to come of the start-up (dropped when the computer is closed)
  const snd = () => { try { return typeof Snd !== 'undefined' && Snd.ctx ? Snd : null; } catch (e) { return null; } };
  const hush = () => { sndT.forEach(clearTimeout); sndT = []; };
  // starting up, for sec seconds: the fan and the disk run up, one beep, the disk's heads ticking, and three soft notes when the desktop is there
  function bootSound(sec) {
    const s = snd(); if (!s) return; hush(); const at = (t, f) => sndT.push(setTimeout(f, t * 1000));
    s.noise(0.07, 210, 1.1, 0.10); s.noise(sec, 170, 0.8, 0.05, 520); s.tone(46, sec, 'triangle', 0.035, 0, false, 104);
    s.tone(980, 0.11, 'square', 0.016, sec * 0.18);
    for (let t = sec * 0.3; t < sec * 0.92; t += 0.05 + Math.random() * 0.13) if (Math.random() < 0.75) at(t, () => s.noise(0.016, 1300 + Math.random() * 900, 2.2, 0.035));
    at(sec, () => [[349.2, 0], [466.2, 0.13], [587.3, 0.30]].forEach(([hz, d]) => s.tone(hz, 0.8, 'triangle', 0.032, d)));
  }
  const keySound = (big) => { const s = snd(); if (s) s.noise(big ? 0.034 : 0.022, (big ? 1500 : 2300) + Math.random() * 500, 1.3, big ? 0.06 : 0.045); };
  // the top of STAIRS.EXE: a handful of notes going up, as such a game had
  function topSound() { const s = snd(); if (s) [[392, 0, 0.12], [493.9, 0.1, 0.12], [587.3, 0.2, 0.12], [880, 0.32, 0.12], [784, 0.44, 0.75], [493.9, 0.44, 0.75]].forEach(([hz, t, d]) => s.tone(hz, d, 'square', 0.026, t)); }
  // ---------------------------------------------------------------- windows
  function win(title, icon, w, h, cls) {
    const n = wins.length, W = scr.clientWidth, H = scr.clientHeight - 32;
    w = Math.min(w, W - 20); h = Math.min(h, H - 20);
    const x = Math.max(10, Math.min(W - w - 10, (W - w) / 2 - 60 + n * 28)), y = Math.max(10, Math.min(H - h - 10, (H - h) / 2 - 40 + n * 24));
    const d = el('div', 'win bev ' + (cls || ''), '<div class="tt"><img src="' + icon + '"><span>' + esc(title) + '</span><button class="x">&#x2715;</button></div>');
    Object.assign(d.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    scr.appendChild(d);
    const tb = el('button', '', '<img src="' + icon + '" style="width:16px;height:16px;vertical-align:middle;margin-right:4px">' + esc(title)); $('.tasks', scr).appendChild(tb);
    const W8 = { d, tb, onKey: null, onClose: null };
    wins.push(W8);
    const close = () => { if (W8.onClose) W8.onClose(); d.remove(); tb.remove(); wins = wins.filter((x) => x !== W8); if (focusWin === W8) focus(wins[wins.length - 1] || null); };
    W8.close = close; d.querySelector('.x').onclick = close;
    d.addEventListener('mousedown', () => focus(W8)); tb.onclick = () => focus(W8);
    // drag by the title bar
    const tt = d.querySelector('.tt');
    tt.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return; e.preventDefault(); const ox = e.clientX - d.offsetLeft, oy = e.clientY - d.offsetTop;
      const mv = (ev) => { d.style.left = Math.max(-w + 60, Math.min(scr.clientWidth - 60, ev.clientX - ox)) + 'px'; d.style.top = Math.max(0, Math.min(scr.clientHeight - 60, ev.clientY - oy)) + 'px'; };
      const up = () => { removeEventListener('mousemove', mv, true); removeEventListener('mouseup', up, true); };
      addEventListener('mousemove', mv, true); addEventListener('mouseup', up, true);
    });
    focus(W8); return W8;
  }
  function focus(W8) {
    focusWin = W8; for (const x of wins) { x.d.classList.toggle('top', x === W8); x.tb.classList.toggle('dn', x === W8); }
    if (W8) W8.d.style.zIndex = ++zTop;
  }
  function explorer(dir) {
    const W8 = win(dir === BIN ? 'Recycle Bin' : dir === ROOT ? 'My Computer' : dir.name, dir === BIN ? ICON.bin : dir === ROOT ? ICON.computer : ICON.folder, 520, 360);
    W8.d.insertAdjacentHTML('beforeend', '<div class="mb"><span>File</span><span>Edit</span><span>View</span><span>Help</span></div><div class="addr"><span>Address</span><div class="inset"></div></div><div class="body inset"><div class="grid"></div></div><div class="status"><div class="inset"></div><div class="inset"></div></div>');
    let cur = dir;
    const show = (d) => {
      cur = d; W8.d.querySelector('.tt span').textContent = d === BIN ? 'Recycle Bin' : d === ROOT ? 'My Computer' : d.name; W8.tb.lastChild.textContent = W8.d.querySelector('.tt span').textContent;
      W8.d.querySelector('.addr div').textContent = d === ROOT ? 'C:\\' : pathOf(d);
      const g = W8.d.querySelector('.grid'); g.innerHTML = '';
      if (d.parent && d !== BIN) g.appendChild(iconEl('folder', '..', () => show(d.parent), g));
      for (const k of d.kids) g.appendChild(iconEl(k.type === 'dir' ? 'folder' : /\.(exe|bmp|ini|sys|bat)$/i.test(k.name) ? 'exe' : 'file', k.name, () => (k.type === 'dir' ? show(k) : open(k)), g));
      const st = W8.d.querySelectorAll('.status div'); st[0].textContent = d.kids.length + ' object(s)'; st[1].textContent = d === BIN ? 'Deleted files' : '';
    };
    show(dir);
  }
  function open(f) {
    if (/\.(txt|log)$/i.test(f.name) || /\.(ini|bat|sys)$/i.test(f.name)) return notepad(f);
    if (/notepad\.exe$/i.test(f.name)) return notepad(F('Untitled', ''));
    msg(f.name, 'Cannot open this file.\n\nThere is no program associated with it.');
  }
  function notepad(f) {
    const W8 = win(f.name + ' - Notepad', ICON.file, 660, 440);
    W8.d.insertAdjacentHTML('beforeend', '<div class="mb"><span>File</span><span>Edit</span><span>Search</span><span>Help</span></div><div class="body inset"><pre class="np"></pre></div>');
    W8.d.querySelector('pre').textContent = f.text;
  }
  function msg(title, text) {
    const W8 = win(title, ICON.exe, 330, 150);
    W8.d.insertAdjacentHTML('beforeend', '<div style="flex:1;padding:14px 14px 6px;white-space:pre-wrap">' + esc(text) + '</div><div style="text-align:center;padding:6px"><button>OK</button></div>');
    W8.d.querySelector('div:last-child button').onclick = W8.close;
  }
  function netscape() {
    const W8 = win('NetWalker - [Welcome to World Wide Web]', ICON.netscape, 560, 400);
    W8.d.insertAdjacentHTML('beforeend', '<div class="mb"><span>File</span><span>Edit</span><span>View</span><span>Go</span><span>Help</span></div><div class="body inset" style="background:#000"><canvas class="static" width="140" height="100"></canvas></div><div class="status"><div class="inset">Document: Done</div></div>');
    const c = W8.d.querySelector('canvas'), g = c.getContext('2d'), img = g.createImageData(140, 100);
    const t = setInterval(() => { for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255 | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }, 120);
    W8.onClose = () => clearInterval(t);
  }
  // ---------------------------------------------------------------- MS-DOS
  // ---------------------------------------------------------------- STAIRS.EXE: the game on his desktop
  // The dream, as a little game: grey steps going up, the man hopping from one to the next (he bounces by himself; arrows or A/D steer,
  // off one side and in at the other). Miss and fall off the bottom: "at the bottom again" (from step 30 on, back to the landing at 30).
  // Step 60 is the top: a door of light, and behind it the root password (Dr. Lin put it there "as a joke"; see The game.txt).
  // Won once (SCF_SAVE stairsTop), the title screen shows the password straight away.
  const STAIRS_GOAL = 60, STAIRS_CHECK = 30;
  function stairs() {
    const W8 = win('STAIRS.EXE', ICON.stairs, 452, 500);
    W8.d.insertAdjacentHTML('beforeend', '<div class="body inset" style="background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center"><canvas width="420" height="440" style="image-rendering:pixelated;max-width:100%;max-height:100%"></canvas></div>');
    const cv = W8.d.querySelector('canvas'), x = cv.getContext('2d'), CW = 420, CH = 440;
    const won = () => { try { return !!(window.SCF_SAVE && SCF_SAVE.get('stairsTop')); } catch (e) { return false; } };
    const LINES = { 12: 'Where are you going?', 24: 'There is no top. You know that.', 36: 'Come back down. Please.', 48: 'You will not like what is up there.', 56: 'Stop.' };
    let G = null, keys = {}, raf = 0, last = 0, mode = 'title', msg = '', msgT = 0, check = 0, flick = 0;
    // Behind the steps (user 2026-12-17): the grey stairwell in 2D, one storey of a switchback stair drawn once, tiled up the shaft at half speed.
    const FH = 240, BG = document.createElement('canvas'); BG.width = CW; BG.height = FH;
    (function () {
      const b = BG.getContext('2d'), L0 = 18, L1 = 80, R0 = 340, R1 = CW - 18, N = 10, SW = (R0 - L1) / N, SR = FH / 2 / N;
      b.fillStyle = '#26262a'; b.fillRect(0, 0, CW, FH);
      b.fillStyle = '#212125'; for (let i = 18; i < CW; i += 64) b.fillRect(i, 0, 1, FH);
      b.fillStyle = '#2e2e33'; for (let i = 44; i < CW; i += 64) for (let j = 22; j < FH; j += 60) b.fillRect(i, j, 2, 2);
      b.fillStyle = '#19191c'; b.fillRect(0, 0, L0, FH); b.fillRect(R1, 0, CW - R1, FH);
      function flight(B, xa, dir, tone, top, post, rail) {   // N steps rising from (xa, B) toward dir
        let xx = xa, yy = B;
        b.fillStyle = tone; b.beginPath(); b.moveTo(xa, B + 12); b.lineTo(xa, B);
        for (let s = 0; s < N; s++) { yy -= SR; b.lineTo(xx, yy); xx += dir * SW; b.lineTo(xx, yy); }
        b.lineTo(xx, yy + 12); b.closePath(); b.fill();
        xx = xa; yy = B;
        for (let s = 0; s < N; s++) { yy -= SR; b.fillStyle = top; b.fillRect(Math.round(Math.min(xx, xx + dir * SW)), yy, Math.round(SW), 2); b.fillStyle = post; b.fillRect(Math.round(xx + dir * SW / 2), yy - 30, 1, 30); xx += dir * SW; }
        b.strokeStyle = rail; b.lineWidth = 2; b.beginPath(); b.moveTo(xa + dir * SW / 2, B - SR - 30); b.lineTo(xa + dir * SW * (N - 0.5), B - N * SR - 30); b.stroke();
      }
      function storey(B) {
        flight(B - FH / 2, R0, -1, '#36363b', '#424248', '#333338', '#3c3c42');   // the far flight, back to the left
        b.fillStyle = '#2f2f34'; b.fillRect(26, B - 64, 32, 64); b.fillStyle = '#3c3c42'; b.fillRect(26, B - 64, 32, 2); b.fillRect(26, B - 64, 2, 64); b.fillRect(56, B - 64, 2, 64);
        b.fillStyle = '#3a3f44'; b.fillRect(33, B - 56, 10, 14); b.fillStyle = '#4a4a50'; b.fillRect(50, B - 34, 4, 2);
        b.fillStyle = '#4c4c52'; b.fillRect(L0, B, L1 - L0, 12); b.fillStyle = '#5e5e64'; b.fillRect(L0, B, L1 - L0, 2);
        b.fillStyle = '#4c4c52'; b.fillRect(R0, B - FH / 2, R1 - R0, 12); b.fillStyle = '#5e5e64'; b.fillRect(R0, B - FH / 2, R1 - R0, 2);
        const g = b.createRadialGradient(370, B - FH / 2 - 84, 2, 370, B - FH / 2 - 84, 60); g.addColorStop(0, 'rgba(220,220,210,.16)'); g.addColorStop(1, 'rgba(220,220,210,0)');
        b.fillStyle = g; b.fillRect(310, B - FH / 2 - 144, 120, 120); b.fillStyle = '#cfcfc4'; b.fillRect(352, B - FH / 2 - 86, 36, 4);
        flight(B, L1, 1, '#4d4d53', '#626268', '#55555b', '#7c7c82');   // the near flight, up to the right
      }
      storey(0); storey(FH); storey(2 * FH);
    })();
    // The rocket (user 2026-12-17): somewhere between step 30 and 40 it comes up from below, waits a moment, then goes.
    // Touch it and it carries him the rest of the way to the top, same ending as climbing there.
    const ROCKET_FROM = 30, ROCKET_TO = 40;
    function drawRocket(rk, cam) {
      const rx = Math.round(rk.x), ry = Math.round(rk.y - cam), big = rk.st === 'ride' || rk.st === 'go', fl = (big ? 30 : 14) + Math.random() * 10;
      x.fillStyle = '#ff9a2a'; x.beginPath(); x.moveTo(rx + 5, ry + 72); x.lineTo(rx + 23, ry + 72); x.lineTo(rx + 14, ry + 72 + fl); x.fill();
      x.fillStyle = '#ffe27a'; x.beginPath(); x.moveTo(rx + 9, ry + 72); x.lineTo(rx + 19, ry + 72); x.lineTo(rx + 14, ry + 72 + fl * 0.55); x.fill();
      x.fillStyle = '#b8302a'; x.beginPath(); x.moveTo(rx, ry + 50); x.lineTo(rx - 9, ry + 74); x.lineTo(rx, ry + 68); x.fill();
      x.beginPath(); x.moveTo(rx + 28, ry + 50); x.lineTo(rx + 37, ry + 74); x.lineTo(rx + 28, ry + 68); x.fill();
      x.fillStyle = '#e6e3da'; x.fillRect(rx, ry + 18, 28, 52); x.fillStyle = '#bdb9ae'; x.fillRect(rx + 20, ry + 18, 8, 52);
      x.fillStyle = '#c8362e'; x.beginPath(); x.moveTo(rx, ry + 18); x.lineTo(rx + 14, ry); x.lineTo(rx + 28, ry + 18); x.fill(); x.fillRect(rx, ry + 56, 28, 4);
      x.fillStyle = '#5c6670'; x.fillRect(rx + 8, ry + 28, 12, 12); x.fillStyle = '#9fb3c2'; x.fillRect(rx + 9, ry + 29, 5, 5);
      x.fillStyle = '#55555a'; x.fillRect(rx + 6, ry + 70, 16, 3);
    }
    function level(from) {   // the steps, from the floor (or the landing) up: each one a little higher than the last, narrower and livelier further up
      const P = []; let y = CH - 30;
      P.push({ x: CW / 2 - 60, y, w: 120, n: from, vx: 0, crumble: false, gone: false });
      for (let n = from + 1; n <= STAIRS_GOAL; n++) {
        const k = n / STAIRS_GOAL; y -= 62 + Math.random() * 30 * (0.5 + k);
        const w = n === STAIRS_GOAL ? 110 : Math.max(46, 92 - k * 40 + Math.random() * 18);
        P.push({ x: Math.random() * (CW - w), y, w, n, vx: n > 18 && n < STAIRS_GOAL && Math.random() < 0.25 + k * 0.3 ? (Math.random() < 0.5 ? -1 : 1) * (40 + 70 * k) : 0,
          crumble: n > 26 && n < STAIRS_GOAL && n !== STAIRS_CHECK && Math.random() < 0.2, gone: false });
      }
      return P;
    }
    function start(from) {
      const P = level(from);
      const lo = Math.max(ROCKET_FROM, from + 1);
      G = { P, px: P[0].x + P[0].w / 2, py: P[0].y, vx: 0, vy: -620, cam: 0, best: from, t: 0, rkAt: lo + (Math.random() * (ROCKET_TO - lo + 1) | 0), rk: null, rkDone: false, smoke: [] };
      mode = 'play'; msg = from ? 'The landing. Step ' + from + '.' : ''; msgT = from ? 2 : 0;
    }
    function step(dt) {
      const g = G; g.t += dt;
      for (const s of g.smoke) { s.y += 30 * dt; s.x += s.vx * dt; s.r += 12 * dt; s.a -= dt * 0.8; }
      g.smoke = g.smoke.filter((s) => s.a > 0);
      const rk = g.rk, puff = () => { if (Math.random() < dt * 30) g.smoke.push({ x: rk.x + 14 + Math.random() * 8 - 4, y: rk.y + 84, r: 4, a: 0.7, vx: Math.random() * 30 - 15 }); };
      if (rk && rk.st === 'ride') {   // on the rocket: straight up past everything to the door at the top
        rk.vy = Math.max(-1150, rk.vy - 1800 * dt); rk.y += rk.vy * dt; rk.x += (CW / 2 - 14 - rk.x) * Math.min(1, dt * 1.5); puff();
        g.px = rk.x + 14; g.py = rk.y; g.vy = 0; g.vx = 0;
        for (const p of g.P) { if (p.vx) { p.x += p.vx * dt; if (p.x < 0 || p.x + p.w > CW) { p.vx = -p.vx; p.x = Math.max(0, Math.min(CW - p.w, p.x)); } } if (p.y > g.py && p.n > g.best) g.best = p.n; }
        const top = g.P[g.P.length - 1];
        if (g.py <= top.y) { g.px = top.x + top.w / 2; g.py = top.y; g.best = STAIRS_GOAL; mode = 'top'; topSound(); g.rk = null; try { if (window.SCF_SAVE) SCF_SAVE.set('stairsTop', true); } catch (e) {} return; }
        const want = g.py - CH * 0.55; if (want < g.cam) g.cam = want;
        if (msgT > 0) msgT -= dt; if (flick > 0) flick -= dt;
        return;
      }
      if (!rk && !g.rkDone && g.best >= g.rkAt) {
        const side = g.px < CW / 2 ? 1 : -1;
        g.rk = { x: Math.max(16, Math.min(CW - 44, g.px + side * (90 + Math.random() * 50) - 14)), y: g.cam + CH + 90, vy: 0, st: 'rise', t: 0 }; g.rkDone = true;
      } else if (rk) {
        rk.t += dt; const hy = g.cam + CH * 0.56;
        if (rk.st === 'rise') { rk.y -= 330 * dt; if (rk.y <= hy) { rk.st = 'hover'; rk.t = 0; } }
        else if (rk.st === 'hover') { rk.y += (hy + Math.sin(rk.t * 6) * 3 - rk.y) * Math.min(1, dt * 4); if (rk.t > 4) { rk.st = 'go'; rk.vy = -40; } }
        else { rk.vy -= 900 * dt; rk.y += rk.vy * dt; puff(); if (rk.y < g.cam - 220) g.rk = null; }
      }
      const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      g.vx += (dir * 320 - g.vx) * Math.min(1, dt * 10); g.px += g.vx * dt;
      if (g.px < -8) g.px += CW + 16; if (g.px > CW + 8) g.px -= CW + 16;
      const oy = g.py; g.vy += 1400 * dt; g.py += g.vy * dt;
      for (const p of g.P) {
        if (p.vx) { p.x += p.vx * dt; if (p.x < 0 || p.x + p.w > CW) { p.vx = -p.vx; p.x = Math.max(0, Math.min(CW - p.w, p.x)); } }
        if (p.gone || g.vy <= 0 || oy > p.y || g.py < p.y || g.px < p.x - 6 || g.px > p.x + p.w + 6) continue;
        g.py = p.y; g.vy = -620;
        if (p.crumble) p.gone = true;
        if (p.n > g.best) { g.best = p.n; if (LINES[p.n]) { msg = LINES[p.n]; msgT = 2.6; flick = 0.25; } if (p.n === STAIRS_CHECK) check = STAIRS_CHECK; }
        if (p.n === STAIRS_GOAL) { mode = 'top'; topSound(); g.vy = 0; try { if (window.SCF_SAVE) SCF_SAVE.set('stairsTop', true); } catch (e) {} return; }
      }
      if (g.rk && g.px > g.rk.x - 8 && g.px < g.rk.x + 36 && g.py > g.rk.y - 4 && g.py - 26 < g.rk.y + 74) { g.rk.st = 'ride'; g.rk.vy = Math.min(g.rk.vy, -200); g.py = g.rk.y; }
      const want = g.py - CH * 0.55; if (want < g.cam) g.cam = want;   // the view only ever goes up
      if (g.py - g.cam > CH + 30) { mode = 'fell'; msgT = 0; }
      if (msgT > 0) msgT -= dt; if (flick > 0) flick -= dt;
    }
    const txt = (s, y, size, col) => { x.fillStyle = col || '#ddd'; x.font = (size || 16) + 'px "Courier New",monospace'; x.textAlign = 'center'; x.fillText(s, CW / 2, y); };
    function draw() {
      x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, CW, CH);
      if (mode === 'title') {
        txt('S T A I R S', 120, 34, '#e8e8e8'); txt('Climb to the top.', 170, 15, '#9a9a9a');
        txt('<- ->  or  A D   to steer', 200, 14, '#9a9a9a'); txt('You jump by yourself.', 222, 14, '#9a9a9a');
        txt('PRESS SPACE OR CLICK', 300, 16, (Date.now() / 500 | 0) % 2 ? '#fff' : '#777');
        if (won()) { txt('You have been to the top.', 360, 14, '#cfc'); txt('ROOT PASSWORD:  WAKEUP', 386, 18, '#fff'); }
        return;
      }
      const g = G, cam = g.cam;
      // the grey stairwell, drawn behind at half speed
      const off = ((-cam * 0.5) % FH + FH) % FH;
      for (let yy = off - FH; yy < CH; yy += FH) x.drawImage(BG, 0, Math.round(yy));
      x.fillStyle = 'rgba(8,8,10,.3)'; x.fillRect(0, 0, CW, CH);   // kept dim so the steps he can stand on read first
      for (const s of g.smoke) { x.globalAlpha = s.a; x.fillStyle = '#9a9a9e'; x.beginPath(); x.arc(s.x, s.y - cam, s.r, 0, 7); x.fill(); } x.globalAlpha = 1;
      for (const p of g.P) {
        if (p.gone) continue; const y = p.y - cam; if (y < -20 || y > CH + 20) continue;
        if (p.n === STAIRS_GOAL) { const gr = x.createRadialGradient(p.x + p.w / 2, y - 40, 4, p.x + p.w / 2, y - 40, 90); gr.addColorStop(0, 'rgba(255,252,240,.95)'); gr.addColorStop(1, 'rgba(255,252,240,0)'); x.fillStyle = gr; x.fillRect(p.x - 60, y - 140, p.w + 120, 150); x.fillStyle = '#fffaf0'; x.fillRect(p.x + p.w / 2 - 16, y - 58, 32, 58); }
        x.fillStyle = p.crumble ? '#5a5a5e' : p.n === STAIRS_CHECK ? '#8d8d92' : '#77777c'; x.fillRect(p.x, y, p.w, 9);
        x.fillStyle = '#3c3c40'; x.fillRect(p.x, y + 9, p.w, 5);
        if (p.crumble) { x.fillStyle = '#2a2a2e'; for (let i = 8; i < p.w; i += 13) x.fillRect(p.x + i, y + 1, 2, 7); }
      }
      if (g.rk) drawRocket(g.rk, cam);
      if (g.rk && g.rk.st === 'ride') { x.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 7; i++) x.fillRect(Math.random() * CW | 0, Math.random() * CH | 0, 1, 30 + Math.random() * 40); }
      // him: a small grey figure
      const px = g.px, py = g.py - cam;
      x.fillStyle = '#d8d8d8'; x.fillRect(px - 4, py - 18, 8, 11); x.beginPath(); x.arc(px, py - 22, 4.5, 0, 7); x.fill();
      x.fillRect(px - 4, py - 7, 3, 7); x.fillRect(px + 1, py - 7, 3, 7);
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, CW, 22); txt('STEP ' + g.best + ' / ' + STAIRS_GOAL, 16, 14, '#bbb');
      if (msgT > 0) { x.globalAlpha = Math.min(1, msgT); txt(msg, CH - 22, 15, '#e9eef0'); x.globalAlpha = 1; }
      if (flick > 0 && Math.random() < 0.5) { x.fillStyle = 'rgba(255,0,255,.18)'; x.fillRect(0, Math.random() * CH, CW, 20 + Math.random() * 60); }
      if (mode === 'fell') { x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(0, 0, CW, CH); txt('You are at the bottom again.', 190, 16, '#ddd'); txt('PRESS SPACE OR CLICK', 250, 14, '#888'); }
      if (mode === 'top') {
        x.fillStyle = 'rgba(255,252,240,.94)'; x.fillRect(0, 0, CW, CH);
        txt('You reached the top.', 150, 18, '#333'); txt('Behind the door, a note:', 190, 14, '#555');
        txt('ROOT PASSWORD', 250, 16, '#222'); txt('W A K E U P', 290, 30, '#000');
        txt('Write it down. You will forget.', 350, 13, '#666');
      }
    }
    function loop(ms) { const dt = Math.min(0.033, last ? (ms - last) / 1000 : 0.016); last = ms; if (mode === 'play') step(dt); draw(); raf = requestAnimationFrame(loop); }
    function go() { if (mode === 'title') start(0); else if (mode === 'fell') start(check); else if (mode === 'top') { mode = 'title'; check = 0; } }
    W8.onKey = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = true; if (k === ' ' || k === 'Enter') go(); };
    W8.onKeyUp = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; };
    cv.addEventListener('mousedown', go);
    W8.onClose = () => cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  // ---------------------------------------------------------------- DRIVE.EXE: the endless three-lane drive (user 2026-12-16), all in js/pcdrive.js, loaded the first time it is opened
  function drive() {
    const W8 = win('DRIVE.EXE', ICON.drive, 664, 532);
    W8.d.insertAdjacentHTML('beforeend', '<div class="body inset" style="background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center"><canvas width="320" height="240" style="image-rendering:pixelated"></canvas></div>');
    const cv = W8.d.querySelector('canvas'), run = () => { if (W8.d.isConnected) window.SCF_PCDRIVE(W8, cv); };
    if (window.SCF_PCDRIVE) return run();
    const sc = document.createElement('script'); sc.src = 'js/pcdrive.js'; sc.onload = run; document.head.appendChild(sc);
  }
  function dos() {
    const W8 = win('Command Prompt', ICON.dos, 640, 400);
    W8.d.insertAdjacentHTML('beforeend', '<div class="body dos"></div>');
    const out = W8.d.querySelector('.dos');
    let cwd = ROOT, line = '', mode = 'cmd', tries = 0, hist = [], hi = 0, done = false, text = 'Lucid(R) 95\n   (C)Copyright Lucid Systems 1981-1995.\n\n';
    const prompt = () => (mode === 'pass' ? 'Password: ' : (cwd === ROOT ? 'C:\\' : pathOf(cwd)) + '>');
    const draw = () => { out.innerHTML = esc(text) + '<span class="ln">' + esc(prompt() + (mode === 'pass' ? '*'.repeat(line.length) : line)) + '</span>' + (done ? '' : '<span class="cur"></span>'); out.scrollTop = out.scrollHeight; };
    const say = (t) => { text += t + '\n'; };
    function run(cmdline) {
      const [cmd, ...rest] = cmdline.trim().split(/\s+/), arg = rest.join(' '), c = (cmd || '').toLowerCase();
      if (!c) return;
      // help, HELP, -help, /help, ##help, /?, ?... any case, any marks around it
      if (c.replace(/[^a-z]/g, '') === 'help' || /^[\/\-#!?.]*\?$/.test(c)) { say('  DIR      list files\n  CD       change directory  (CD .. goes up, CD \\ to the top)\n  TYPE     show a text file\n  CLS      clear the screen\n  VER      version\n  SU       become root (administrator)\n  EXIT     close this window\n'); return; }
      if (c === 'cls') { text = ''; return; }
      if (c === 'ver') { say('\nLucid 95. [Version 4.00.950]\n'); return; }
      if (c === 'exit') { W8.close(); return; }
      if (c === 'echo') { say(arg); return; }
      if (c === 'whoami') { say('user'); return; }
      if (c === 'dir') {
        say('\n Volume in drive C has no label\n Directory of ' + (cwd === ROOT ? 'C:\\' : pathOf(cwd)) + '\n');
        for (const k of cwd.kids) say((k.type === 'dir' ? '<DIR>'.padEnd(10) : String(k.text.length).padStart(9) + ' ') + ' ' + (k.date || '01/01/1995').padEnd(11) + k.name);
        say('        ' + cwd.kids.length + ' file(s)\n'); return;
      }
      if (c === 'cd' || c === 'chdir' || /^cd(\.\.|\\)$/.test(c)) {
        const a = /^cd(\.\.|\\)$/.test(c) ? c.slice(2) : arg.replace(/^"|"$/g, '');
        if (!a) { say(cwd === ROOT ? 'C:\\' : pathOf(cwd)); return; }
        if (a === '\\' || /^c:\\?$/i.test(a)) { cwd = ROOT; return; }
        let d = /^c:\\/i.test(a) ? ROOT : cwd;
        for (const part of a.replace(/^c:\\/i, '').split('\\').filter(Boolean)) {
          if (part === '..') { d = d.parent || d; continue; }
          const k = find(d, part); if (!k || k.type !== 'dir') { say('Invalid directory'); return; } d = k;
        }
        cwd = d; return;
      }
      if (c === 'type' || c === 'more') {
        const k = find(cwd, arg.replace(/^"|"$/g, '')); if (!k) { say('File not found - ' + arg); return; }
        if (k.type === 'dir') { say('Access denied'); return; } say(k.text + '\n'); return;
      }
      if (c === 'su' || c === 'sudo' || c === 'login' || c === 'runas') {
        if (rest.length && !/^root$/i.test(rest[rest.length - 1])) { say('su: user ' + rest[rest.length - 1] + ' does not exist'); return; }
        mode = 'pass'; return;
      }
      if (/^[a-z]:$/i.test(c)) { say(c.toUpperCase() === 'C:' ? '' : 'Not ready reading drive ' + c[0].toUpperCase()); return; }
      say('Bad command or file name\nType HELP to see the commands you can use.');
    }
    function enter() {
      const v = line; line = '';
      if (mode === 'pass') {
        text += 'Password: ' + '*'.repeat(v.length) + '\n'; mode = 'cmd';
        if (PASS.includes(v.toLowerCase().replace(/[\s\-_.]/g, ''))) { try { if (window.SCF_BREACH) SCF_BREACH.set('hub'); } catch (e) {} upload(); return; }   // user 2026-12-16: the right password alone opens the hub breach   // (2026-12-14, user: the breaches are checked at the Spire's root login, js/spire.js, not here; blocked() is no longer called)
        tries++; say('su: Authentication failure' + (tries >= 1 ? '\n(The password is at the top of the stairs: STAIRS.EXE, on the desktop.)' : '') + '\n'); return;
      }
      text += prompt() + v + '\n'; if (v.trim()) { hist.push(v); hi = hist.length; } run(v);
    }
    // The password is right, but the stamp still holds: fewer than SCF_BREACH.NEED breaches open (js/save.js). The one time the game
    // shows the stamp's number. Each hook names its place only by a word or two; the lines under it hint at the ones still holding.
    function blocked() {
      const B = window.SCF_BREACH, pct = B.stamp(), dots = (s, n) => s + ' ' + '.'.repeat(Math.max(2, n - s.length)) + ' ';
      const HOOKS = [['cinema', 'PROJECTION', 'The film is still playing.'], ['sat', 'RELAY 0417', 'Something above the moon is still broadcasting.'], ['hub', 'STAIRS', 'There is still a top to the stairs.']];
      say('\nroot@localhost: access granted.\n\n' + dots('Verifying stamp integrity', 31) + pct + '%\n\nUPLOAD BLOCKED - STAMP INTEGRITY ' + pct + '%\n');
      for (const h of HOOKS) say('  HOOK  ' + dots(h[1], 22) + (B.has(h[0]) ? 'BROKEN' : 'HOLDING'));
      say('\n' + B.count() + (B.count() === 1 ? ' hook' : ' hooks') + ' broken. The upload needs ' + B.NEED + '.\n');
      for (const h of HOOKS) if (!B.has(h[0])) say('(' + h[2] + ')');
      say('');
      try { if (window.SCF_SAVE) SCF_SAVE.set('uploadBlocked', true); } catch (e) {}
    }
    // the way out
    function upload() {
      try { const s = window.SCF_SAVE; if (s && window.SCF_BREACH) { s.set('uploadBreaches', SCF_BREACH.list()); s.set('uploadBlocked', false); } } catch (e) {}
      done = true; const steps = ['', 'root@localhost: access granted.', '', 'Locating memory banks ........ OK', 'Mapping hippocampal index ..... FRAGMENTED', 'Rebuilding index from diary ... OK', 'Verifying diagnosis ........... MISMATCH', '', 'WARNING: shader compilation failed', '         subject memory mismatch', 'Ignoring warning .............. OK', '', 'UPLOADING CONSCIOUSNESS'];
      let i = 0, pct = 0; out.classList.add('up');
      const t1 = setInterval(() => {
        if (i < steps.length) { say(steps[i++]); draw(); return; }
        pct = Math.min(100, pct + 3 + Math.random() * 8); const n = Math.round(pct / 4);
        const glitch = (s) => s.replace(/./g, (ch) => (Math.random() < 0.06 * pct / 100 ? '#%&@$*01'[Math.random() * 8 | 0] : ch));
        out.innerHTML = esc(text) + '<span class="ln">' + esc(glitch('[' + '#'.repeat(n) + '.'.repeat(25 - n) + '] ' + pct.toFixed(0).padStart(3) + '%')) + '</span>';
        out.scrollTop = out.scrollHeight;
        if (pct >= 100) { clearInterval(t1); setTimeout(wake, 400); }
      }, 80);
      W8.onClose = () => clearInterval(t1);
    }
    W8.onKey = (e) => {
      if (done) return;
      if (e.key === 'Enter') enter();
      else if (e.key === 'Backspace') line = line.slice(0, -1);
      else if (e.key === 'ArrowUp' && mode === 'cmd' && hist.length) { hi = Math.max(0, hi - 1); line = hist[hi]; }
      else if (e.key === 'ArrowDown' && mode === 'cmd' && hist.length) { hi = Math.min(hist.length, hi + 1); line = hist[hi] || ''; }
      else if (e.key === 'Escape') line = '';
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && line.length < 120) line += e.key;
      else return;
      if (!e.repeat) keySound(e.key === 'Enter' || e.key === ' ');
      draw();
    };
    draw();
  }
  // ---------------------------------------------------------------- out: into the black tower
  // The upload done, the screen goes white, then black, and he is somewhere else: hospital.html, in a hospital bed (and from there, the tower).
  function wake() {
    try { const s = window.SCF_SAVE; if (s) s.set('uploaded', true); } catch (e) {}
    const end = el('div', 'end', ''); root.appendChild(end);
    requestAnimationFrame(() => { end.style.opacity = '1'; });
    setTimeout(() => { scr.remove(); end.classList.add('dark'); }, 1800);
    setTimeout(() => { (window.scfGo ? scfGo('hospital.html') : (location.href = 'hospital.html')); }, 2600);   // first the hospital (js/hospital.js); its hidden computer leads on to the tower
  }
  // ---------------------------------------------------------------- on and off
  function shutDown() {
    for (const W8 of wins.slice()) W8.close();
    const b = el('div', 'bye', 'Lucid is shutting down...'); scr.appendChild(b);
    setTimeout(() => { b.innerHTML = "It's now safe to turn off<br>your computer."; }, 1400);
    setTimeout(() => close(), 3200);
  }
  function close() {
    if (!openFlag) return; openFlag = false; clearTimeout(booting); hush(); clearInterval(clock.t);
    for (const W8 of wins.slice()) W8.close(); wins = []; root.hidden = true; root.innerHTML = '';
    if (window.PCOS.onClose) window.PCOS.onClose();
  }
  function openOS() {
    build(); if (openFlag) return; openFlag = true; root.hidden = false; syncNotes();
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    window.dispatchEvent(new Event('blur'));   // every scene lets go of held keys
    desktop(); scr.classList.add('on');
    const sp = el('div', 'splash', 'Lucid 95<small>Starting...</small><div class="pb"><i></i></div>'); scr.appendChild(sp);
    booting = setTimeout(() => sp.remove(), 1700); bootSound(1.7);
  }
  // every key goes to the computer while it is open (registered before js/gmenu.js, so it hears them first)
  addEventListener('keydown', (e) => {
    if (!openFlag) return;
    if (/^F\d+$/.test(e.key) && e.key !== 'F1') return;   // F5, F12... stay with the browser
    e.stopImmediatePropagation(); e.preventDefault();
    if (focusWin && focusWin.onKey) focusWin.onKey(e);
  }, true);
  addEventListener('keyup', (e) => { if (openFlag && !/^F\d+$/.test(e.key)) { e.stopImmediatePropagation(); for (const W8 of wins) if (W8.onKeyUp) W8.onKeyUp(e); } }, true);
  window.PCOS = { open: openOS, close, bootSound, isOpen: () => openFlag, onClose: null };
})();
