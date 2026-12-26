// Settings: the keymap, how the editor is laid out, and the rest of what a person sets once. Loaded before editor.js, which reads S.set and K().
// What is chosen here is kept in this browser. Rows marked `d` are drawn only: nothing in a still picture can show them.
const SKEY='clay.mockup.settings',SET0={list:'left',assets:'window',sounds:'window',size:'30',tips:'on',next:true,open:true,calm:false,preset:'Clay',
 snapon:false,snap:'1 m',turn:'15°',ask:false,units:'Metres',steps:'200',onto:true,
 fly:'60',boost:'5',look:'1.0',flip:false,zoomto:'The pointer',round:'What is picked',fov:'60',labels:true,grid:true,
 auto:'Off',keep:'10',where:true,close:true,bakes:true,
 pic:'The game’s',hold:true,back:true,perf:false,
 vol:'80',live:false,sv:'Picked',shape:'Dome',colour:'Loudness',city:false};
const seg=(...o)=>({t:'seg',o}),opt=(...o)=>({t:'sel',o}),swi={t:'sw'},num=(u,lo,hi)=>({t:'num',u,lo,hi}),pics=(...o)=>({t:'pic',o});
const SETS=[
 ['ui','Interface','l:layout-grid',[
  ['Where things are',[
   ['list','The list','Entities, Objects, Vehicles: each workspace’s own list',pics(['left','A pane on the left'],['dock','A tab in the dock'])],
   ['assets','Assets open as','Drag the pane’s top edge to size it',pics(['window','A window'],['pane','Along the bottom'])],
   ['sounds','Sounds open as','',pics(['window','A window'],['pane','Along the bottom'])]]],
  ['How it feels',[
   ['size','Tool, camera and tab buttons','',seg(['26','Small'],['30','Normal'],['36','Large'])],
   ['tips','Name and key on hover','',seg(['on','At once'],['slow','After a moment'],['off','Never'])],
   ['next','Say what to do next','The grey line at the end of the options bar',swi],
   ['open','Picking a thing opens its Properties','',swi],
   ['calm','Less movement','No fades, no ripples, no sliding',swi]]]]],
 ['keys','Keymap','b:keys',null],
 ['edit','Editing','l:move',[
  ['Snapping',[['snapon','Snap to the grid','',swi,'d'],['snap','Grid step','',opt('10 cm','25 cm','50 cm','1 m','5 m','10 m'),'d'],['turn','Turn in steps of','While ⌘ is held',opt('1°','5°','15°','45°','90°'),'d'],['onto','Things keep to the ground when moved','',swi,'d']]],
  ['Changes',[['ask','Ask before deleting','Undo brings things back either way',swi,'d'],['steps','Undo goes back','',num('steps','20','1000'),'d'],['units','Lengths in','',seg(['Metres','Metres'],['Feet','Feet']),'d']]]]],
 ['view','Camera and view','l:camera',[
  ['Flying',[['fly','Speed','',num('m/s','5','500'),'d'],['boost','With ⇧ held','',num('times','2','20'),'d'],['look','Pointer speed','',num('','0.2','3.0'),'d'],['flip','Up and down the other way round','',swi,'d']]],
  ['Orbit and zoom',[['round','Orbit round','',opt('What is picked','What the pointer is on','The middle of the view'),'d'],['zoomto','Zoom towards','',opt('The pointer','The middle of the view'),'d'],['fov','Field of view','',num('°','30','100'),'d']]],
  ['Shown while editing',[['labels','Place names','',swi,'d'],['grid','Block grid','',swi,'d']]]]],
 ['save','Saving','l:save',[
  ['Saving',[['auto','Save by itself','',opt('Off','Every minute','Every 5 minutes','Every 15 minutes'),'d'],['keep','Older copies kept','',num('','0','50'),'d'],['bakes','Rebuild the roads after a save','Only when a road was changed',swi,'d']]],
  ['Coming back',[['where','Start where I left off','The same place, workspaces and panels',swi,'d'],['close','Warn before closing with changes not saved','',swi,'d']]]]],
 ['pic','Picture and speed','l:gauge',[
  ['While editing',[['pic','Quality','',opt('The game’s','Low','Medium','High','Ultra'),'d'],['hold','Hold the screen’s rate','Lowers the picture’s size a little before it lets frames drop',swi,'d'],['back','Rest when the window is behind others','',swi,'d'],['perf','Show the performance overlay','',swi,'d']]]]],
 ['sound','Sound','l:volume-2',[
  ['Listening',[['vol','Editor’s volume','',num('%','0','100'),'d'],['live','Hear the city while editing','',swi,'d']]],
  ]]];
// how sound is drawn: Debug's, kept with the rest
const SDBG=[['shape','Drawn as','',seg(['Dome','Domes'],['Rings','Rings'])],['colour','Coloured by','',seg(['Loudness','Loudness'],['Kind','Kind'])],['city','What the city makes itself','',swi]];
const SIX=Object.fromEntries(SETS.flatMap(s=>(s[3]||[]).flatMap(g=>g[1].map(r=>[r[0],r]))).concat(SDBG.map(r=>[r[0],r])));
const saved0=(()=>{try{return JSON.parse(localStorage[SKEY]||'{}')}catch{return{}}})();
const keepSet=()=>{try{const o={};for(const k in SET0)if(S.set[k]!==SET0[k])o[k]=S.set[k];localStorage[SKEY]=JSON.stringify({set:o,keys:S.keys})}catch{}};
/* ---------- keys ---------- */
const WS={all:'Everywhere',world:'City',model:'Model',vehicle:'Vehicle',person:'Person',blocks:'City blocks',graph:'Graph'};
// [id, name, where it works, today's key, group]
const CMDS=[['save','Save','all','⌘S','Work'],['undo','Undo','all','⌘Z','Work'],['redo','Redo','all','⇧⌘Z','Work'],['dup','Duplicate','all','⌘D','Work'],['del','Delete','all','Del','Work'],['group','Group','all','⌘G','Work'],['name','Rename','all','F2','Work'],
 ['pal','Find any tool','all','⌘K','Getting about'],['fly','Fly to a place','all','/','Getting about'],['side','Show or hide the list','all','⌘\\','Getting about'],['set','Settings','all','⌘,','Getting about'],['play','Play','all','','Getting about'],['assets','Assets','all','','Getting about'],['sounds','Sounds','all','','Getting about'],
 ['sview','Show sound','world','⇧L','City'],['blocks','City blocks','world','G','City'],['iso','Isolate the picked blocks','world','I','City'],['frame','Frame what is picked','world','⇧⌘0','City'],['join','Join the picked nodes','world','J','City'],['brk','Break a line at the picked nodes','world','⌘K','City'],['zin','Zoom in','world','⌘+','City'],['zout','Zoom out','world','⌘−','City'],['zall','Frame all','world','⌘0','City'],['less','Smaller brush','world','[','City'],['more','Bigger brush','world',']','City'],['night','Night or day','world','N','City'],['perf','Performance overlay','world','`','City'],['hud','Hide the interface','world','U','City'],['leave','Leave the editor','world','T','City'],
 ['fwd','Forward','world','W','Flying, while held'],['bck','Back','world','X','Flying, while held'],['lft','Left','world','A','Flying, while held'],['rgt','Right','world','D','Flying, while held'],['dwn','Down','world','Q','Flying, while held'],['upw','Up','world','Space','Flying, while held'],['slow','Slower','world','−','Flying, while held'],['fast','Faster','world','+','Flying, while held']].map(([id,n,w,k,g])=>({id,n,w,k,g}));
// Blender's, as the model editor has them today, with what they push aside
const BLK={'world:move':'G','all:blocks':'⇧G','world:scale':'S','all:del':'X','all:dup':'⇧D','all:bck':'↓','model:move':'G','model:addBox':'','model:verts':'⇥','model:push':'E','model:sDraw':'','model:erase':'','vehicle:move':'G','vehicle:hands':'','vehicle:push':'E','vehicle:unpart':'','vehicle:verts':'⇥'};
const KEY0={};let KB=[];
// every action there is: {id, scope, name, icon, key, group}
function keyList(){return KB=[...CMDS.map(c=>({at:'all:'+c.id,w:c.w,n:c.n,g:c.g,k:K(c.id)})),...Object.entries(TOOLS).flatMap(([w,T])=>Object.entries(T).filter(([,t])=>!t.off).map(([id,t])=>{const f=famOf(w,id);return{at:w+':'+id,w,n:t.n,i:t.i,g:f&&f.length>1?f[1]:CAM[w].includes(id)?'Camera':'Tools',k:t.k||''}}))]}
const dk=at=>{const b=S.set.preset==='Blender'?BLK[at]:undefined;return b??KEY0[at]??''},kk=at=>S.keys[at]??dk(at),K=id=>kk('all:'+id);
function useKeys(){if(!Object.keys(KEY0).length){CMDS.forEach(c=>KEY0['all:'+c.id]=c.k);for(const w in TOOLS)for(const id in TOOLS[w])KEY0[w+':'+id]=TOOLS[w][id].k||''}for(const w in TOOLS)for(const id in TOOLS[w])TOOLS[w][id].k=kk(w+':'+id);keyList()}
const near=(a,b)=>a===b||a==='all'||b==='all';
const clash=(at,k)=>{const me=KB.find(x=>x.at===at);return k?KB.filter(x=>x.at!==at&&x.k===k&&near(x.w,me.w)):[]};
const combo=e=>{if(/^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key))return'';const c=e.code||'';let k=/^[a-z0-9]$/i.test(e.key)?e.key.toUpperCase():/^Key/.test(c)?c[3]:/^Digit/.test(c)?c[5]:({Delete:'Del',Backspace:'⌫',' ':'Space',Enter:'↵',Tab:'⇥',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→','-':'−',Escape:'Esc'})[e.key]||(e.key.length===1?e.key:e.key);
 return(e.altKey?'⌥':'')+(e.shiftKey&&!(e.key.length===1&&/[^a-z0-9 ]/i.test(e.key)&&!/^(Key|Digit)/.test(c))?'⇧':'')+(e.metaKey||e.ctrlKey?'⌘':'')+k};
const caps=k=>k?(k.match(/⌥|⇧|⌘|.+/g)||[]).map(x=>`<kbd>${esc(x)}</kbd>`).join(''):'<span class="t3">None</span>';
const OWN=/^(⌘[WTNQR]|⇧⌘[TNW]|⌘L)$/;
function setKey(at,k){if(k===dk(at))delete S.keys[at];else S.keys[at]=k;useKeys();keepSet()}
document.addEventListener('keydown',e=>{if(!S.rec)return;e.preventDefault();e.stopImmediatePropagation();const k=combo(e);if(!k)return;const at=S.rec;if(k==='Esc'){S.rec=null;S.want=null;return draw()}S.rec=null;if(k==='⌫'){setKey(at,'');return draw()}if(OWN.test(k)){S.want={at,k,own:1};return draw()}const c=clash(at,k);if(c.length)S.want={at,k,c:c.map(x=>x.at)};else{S.want=null;setKey(at,k)}draw()},true);
/* ---------- the window ---------- */
const thumb=k=>{const r=(x,y,w,h,c='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" class="${c}"/>`;return`<svg viewBox="0 0 132 78" aria-hidden="true">${r(0,0,132,78,'b')}${r(4,4,124,7)}${{left:r(4,14,30,56,'a')+r(37,14,54,56,'v')+r(94,14,26,56)+r(123,14,5,56),dock:r(4,14,87,56,'v')+r(94,14,26,17,'a')+r(94,33,26,20)+r(94,55,26,15)+r(123,14,5,17,'a')+r(123,33,5,20)+r(123,55,5,15),window:r(4,14,20,56)+r(27,14,68,56,'v')+r(98,14,30,56)+r(30,20,72,44,'a'),pane:r(4,14,20,34)+r(27,14,68,34,'v')+r(98,14,30,34)+r(4,51,124,20,'a')}[k]}</svg>`};
const ctl=([k,n,,t])=>{const v=S.set[k];if(t.t==='sw')return`<button class="sw ${v?'on':''}" role="switch" aria-checked="${!!v}" aria-label="${esc(n)}" data-a="set:${k}:${v?'':1}"></button>`;if(t.t==='seg')return`<div class="seg">${t.o.map(([a,b])=>`<button class="${v===a?'on':''}" aria-pressed="${v===a}" data-a="set:${k}:${a}">${b}</button>`).join('')}</div>`
 if(t.t==='sel')return`<div class="sel"><select data-set="${k}" aria-label="${esc(n)}">${t.o.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>${ic('l:chevron-down')}</div>`;if(t.t==='num')return fld(v,t.u,t.lo,t.hi).replace('class="fld"',`class="fld" data-set="${k}" aria-label="${esc(n)}"`);
 return`<div class="pics">${t.o.map(([a,b])=>`<button class="pic ${v===a?'on':''}" aria-pressed="${v===a}" data-a="set:${k}:${a}">${thumb(a)}<span>${b}</span></button>`).join('')}</div>`};
const setRow=r=>`<div class="sr ${r[3].t==='pic'?'big':''}"><div><b>${r[1]}</b>${r[2]?`<p>${r[2]}</p>`:''}</div>${S.set[r[0]]!==SET0[r[0]]?ib('l:undo-2','Back to how it came','set0:'+r[0],{c:'rs'}):''}${ctl(r)}</div>`;
const KEYS=['` 1 2 3 4 5 6 7 8 9 0 − = ⌫','⇥ Q W E R T Y U I O P [ ] \\','A S D F G H J K L ; \' ↵','Z X C V B N M , . / Space Del'];
function keymap(q){const s=S.ks||'world',ly=S.kl||'',f=S.kf,L=KB.filter(x=>q?(x.n+' '+x.g+' '+WS[x.w]).toLowerCase().includes(q)||x.k.toLowerCase()===q:near(x.w,s)&&(!f||x.k===f)),used={};KB.filter(x=>near(x.w,s)&&x.k).forEach(x=>(used[x.k]||=[]).push(x.n));
 const n=Object.keys(S.keys).length,G=[...new Set(L.map(x=>(q?WS[x.w]+' › ':x.w==='all'?'Everywhere › ':'')+x.g))],
 row=x=>{const w=S.want?.at===x.at&&S.want,rec=S.rec===x.at,ch=S.keys[x.at]!==undefined;return`<div class="kr ${w?'bad':''}">${x.i?ic(x.i):'<i class="i"></i>'}<span>${esc(x.n)}</span>${ch?ib('l:undo-2','Back to '+(dk(x.at)||'no key'),'key0:'+x.at):''}<button class="kc ${rec?'rec':''}" data-a="rec:${x.at}" title="${rec?'':'Click, then press the keys'}" aria-label="${esc(x.n)}: ${x.k||'no key'}">${rec?'Press keys…':caps(w?w.k:x.k)}</button>${w?`<div class="kw">${w.own?`The browser keeps ${esc(w.k)} for itself. Press something else.`:`${esc(w.k)} belongs to ${w.c.map(a=>'“'+esc(KB.find(y=>y.at===a).n)+'”').join(' and ')}.`}<span class="sp"></span>${w.own?`<button class="bt" data-a="rec:${x.at}">Try again</button>`:`<button class="bt" data-a="take:1">Give it to this one</button>`}<button class="bt" data-a="take:">Leave it</button></div>`:''}</div>`};
 return`${q?'':`<div class="kt"><div class="sel"><select data-set="preset" aria-label="Start from">${['Clay','Blender'].map(o=>`<option ${o===S.set.preset?'selected':''}>${o}</option>`).join('')}</select>${ic('l:chevron-down')}</div><span class="t3">${n?n+' changed':'As it came'}</span><span class="sp"></span><button class="bt" data-a="key00" ${n?'':'disabled'}>Reset all</button><button class="bt" data-a="note:Opens the file picker">Import…</button><button class="bt" data-a="note:Keymap downloaded">Export</button></div>
 <div class="seg kws">${Object.entries(WS).slice(1).map(([k,v])=>`<button class="${s===k?'on':''}" data-a="ks:${k}">${v}</button>`).join('')}</div>
 <div class="kbd"><div class="kly"><span class="t3">${f?`${esc(f)} is picked. Click it again to see every action`:'Lit keys are taken. Click one to see what it does'}</span><span class="sp"></span><div class="seg">${[['','Alone'],['⇧','⇧'],['⌘','⌘'],['⇧⌘','⇧⌘']].map(([a,b])=>`<button class="${ly===a?'on':''}" data-a="kl:${a}">${b}</button>`).join('')}</div></div>${KEYS.map((r,i)=>`<div class="kbr" style="padding-left:${[0,0,14,30][i]}px">${r.split(' ').map(c=>{const u=used[ly+c];return`<button class="${u?'u':''} ${f===ly+c?'on':''} ${c.length>1?'w':''}" title="${u?esc(u.join(', ')):'Free'}" data-a="kf:${esc(ly+c)}">${esc(c)}</button>`}).join('')}</div>`).join('')}</div>`}
 ${G.map(g=>`<h4>${g}</h4>`+L.filter(x=>(q?WS[x.w]+' › ':x.w==='all'?'Everywhere › ':'')+x.g===g).map(row).join('')).join('')||'<div class="nt">Nothing uses that.</div>'}`}
function settings(m){const q=S.q.trim().toLowerCase(),c=m.c||'ui',cur=SETS.find(s=>s[0]===c),ch=Object.keys(SET0).filter(k=>S.set[k]!==SET0[k]&&!/^(sv|shape|colour|city)$/.test(k)).length;let b;
 if(q){const R=SETS.flatMap(s=>(s[3]||[]).flatMap(g=>g[1].filter(r=>(r[1]+' '+r[2]+' '+g[0]+' '+s[1]).toLowerCase().includes(q)).map(r=>[s[1],r]))),k=keymap(q);b=[...new Set(R.map(r=>r[0]))].map(n=>`<h4>${n}</h4>`+R.filter(r=>r[0]===n).map(r=>setRow(r[1])).join('')).join('')+(/kr/.test(k)?k:'')||'<div class="nt">Nothing by that name.</div>'}
 else b=c==='keys'?keymap(''):cur[3].map(([t,R])=>`<h4>${t}</h4>${R.map(setRow).join('')}`).join('');
 return`<div class="veil lt" data-a="close"><div class="mod sets" data-stop role="dialog" aria-modal="true" aria-label="Settings"><header><h2>Settings</h2><div class="find">${ic('l:search')}<input id="q" placeholder="Search settings and keys" aria-label="Search" value="${esc(S.q)}"></div><span class="sp"></span>${ib('l:x','Close (Esc)','close')}</header><nav>${SETS.map(([k,n,i])=>`<button class="${!q&&c===k?'on':''}" data-a="cat:${k}">${ic(i)}${n}</button>`).join('')}<span class="sp"></span><button data-a="set00" ${ch?'':'disabled'}>${ic('l:undo-2')}Reset settings</button></nav><div class="sb2" data-scroll="set${q?'q':c}">${b}</div></div></div>`}
function setTo(k,v){const was={list:S.set.list==='dock'};S.set[k]=v;if(k==='list')reDock(was);if(k==='assets'||k==='sounds'){if(v==='pane'){const m=S.modal?.k===k?S.modal:null;S.low={k,c:m?.c,q:m?S.q:''};if(m){S.modal=null;S.q=''}}else if(S.low?.k===k){if(!S.modal){S.modal={k,c:S.low.c};S.q=S.low.q||''}S.low=null}}if(k==='preset')useKeys();if(k==='sv')S.sv.on=/^(Every|What)/.test(v);keepSet()}
const setAct=(c,v,r)=>{switch(c){case'set':{const k=r[0],x=r.slice(1).join(':');setTo(k,SIX[k][3].t==='sw'?!!x:x);break}case'set0':setTo(v,SET0[v]);break;case'set00':for(const k in SET0)if(S.set[k]!==SET0[k]&&!/^(sv|shape|colour|city)$/.test(k))setTo(k,SET0[k]);S.low=null;break;
 case'rec':S.want=null;S.rec=S.rec===v?null:v;break;case'key0':delete S.keys[v];S.want=null;useKeys();keepSet();break;case'key00':S.keys={};S.want=S.rec=null;useKeys();keepSet();break;case'take':if(v&&S.want){S.want.c.forEach(a=>setKey(a,''));setKey(S.want.at,S.want.k)}S.want=null;break;case'ks':S.ks=v;S.kf=null;S.rec=S.want=null;break;case'kl':S.kl=v;S.kf=null;break;case'kf':S.kf=S.kf===v?null:v;break;default:return false}return true};
document.addEventListener('change',e=>{const k=e.target.dataset?.set;if(k){setTo(k,e.target.value);draw()}});
