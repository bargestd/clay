// The dock: one to five groups of tabs, tabs that become windows and dock back, tabs and groups put away until they are
// ticked again. Loaded before editor.js; it reads editor.js's globals only when called.
// One layout per kind of workspace, kept in this browser: a tab put away in one model stays away in the next.
const DKEY='clay.mockup.dock',MAXG=5,LAY={},LKEYS=['zs','dock','open','gone','float','fpos','fsz','fmin','fmax'];
const saved1=(()=>{try{return JSON.parse(localStorage[DKEY]||'{}')}catch{return{}}})();
const tabsOf=t=>[...(S.set.list==='dock'?['List']:[]),...DOCK[t].rt,...DOCK[t].rb];
function layOut(t){const G=[S.set.list==='dock'?['List']:[],DOCK[t].rt,DOCK[t].rb].filter(g=>g.length),l={zs:[],dock:{},open:{},gone:[],float:[],fpos:{},fsz:{},fmin:{},fmax:null};
 G.forEach((g,i)=>{const z='g'+(i+1);l.zs.push(z);l.dock[z]=[...g];l.open[z]=g.find(x=>x==='List'||Object.values(OPEN[t]).includes(x))||null});return l}
// a kept layout is used only if it holds every tab once and one to five groups
const sound1=(t,l)=>{try{const all=[...l.zs.flatMap(z=>l.dock[z]),...l.gone];return l.zs.length>0&&l.zs.length<=MAXG&&all.sort().join()===tabsOf(t).sort().join()&&l.float.every(f=>!l.gone.includes(f))}catch{return false}};
const lay=t=>LAY[t]||=sound1(t,saved1[t])?saved1[t]:layOut(t);
const withDock=(o,t)=>{for(const k of LKEYS)Object.defineProperty(o,k,{get:()=>lay(t)[k],set:v=>{lay(t)[k]=v},enumerable:true});return o};
let kept1='';const keepDock=()=>{const s=JSON.stringify({...saved1,...LAY});if(s!==kept1)try{localStorage[DKEY]=kept1=s}catch{}};

const ZN=()=>doc().zs,gname=(d,z)=>'Group '+(d.zs.indexOf(z)+1);
const zoneOf=(d,t)=>d.zs.find(z=>d.dock[z].includes(t));
const inRail=(d,z)=>d.dock[z].filter(t=>!d.float.includes(t));
function addGroup(d,at=d.zs.length){if(d.zs.length>=MAXG)return null;let n=1;while(d.zs.includes('g'+n))n++;const z='g'+n;d.zs.splice(at,0,z);d.dock[z]=[];d.open[z]=null;return z}
function cutGroup(d,z){if(d.zs.length<2)return;d.zs=d.zs.filter(x=>x!==z);d.dock[d.zs[0]].push(...d.dock[z]);delete d.dock[z];delete d.open[z];S.split={}}
const unfloat=(d,t)=>{d.float=d.float.filter(f=>f!==t);if(d.fmax===t)d.fmax=null;if(d.fmin)d.fmin[t]=0};
function showTab(d,t){d.gone=d.gone.filter(x=>x!==t);if(!zoneOf(d,t))d.dock[d.zs[0]].push(t)}
function putAway(d,t){const z=zoneOf(d,t);if(!z)return;unfloat(d,t);d.dock[z]=d.dock[z].filter(x=>x!==t);if(d.open[z]===t)d.open[z]=null;d.gone.push(t)}
// a group goes with the tabs in it; one whose tab is a window keeps the window, which docks to the first group from then on
function putGroupAway(d,z){const n=gname(d,z),T=inRail(d,z);T.forEach(t=>putAway(d,t));cutGroup(d,z);return n}
function dockTab(d,t,z,before){const o=zoneOf(d,t);unfloat(d,t);if(z)move(t,z,before===undefined?null:before);d.open[zoneOf(d,t)||o]=t}
function popTab(d,t,p){const z=zoneOf(d,t);if(!z)return;if(!d.float.includes(t))d.float.push(t);if(d.open[z]===t)d.open[z]=null;if(d.fmin)d.fmin[t]=0;if(p)(d.fpos||={})[t]=p}
// a tool or a pick asks for its panel: one that is a window comes to the front, one that is put away stays away
const openTab=(t,sub)=>{const d=doc();if(S.jump&&d.gone.includes(t))showTab(d,t);const z=zoneOf(d,t);if(d.float.includes(t)){d.float=d.float.filter(f=>f!==t).concat(t);if(d.fmin)d.fmin[t]=0}else if(z)d.open[z]=t;if(sub)S.ct[type()+t]=sub};
const openTabIn=(d,t)=>{if(t==='Properties'&&!S.set.open)return;const z=zoneOf(d,t);if(z&&!d.float.includes(t))d.open[z]=t};
// before: the tab it goes in front of; null for the end; left out, a tab already in that group stays where it is
function move(t,z,before){const d=doc(),o=zoneOf(d,t);if(z==='new')z=addGroup(d,Math.max(1,d.zs.length-1));if(!z||!o||before===t||o===z&&before===undefined)return;d.dock[o]=d.dock[o].filter(x=>x!==t);const i=before?d.dock[z].indexOf(before):-1;d.dock[z].splice(i<0?d.dock[z].length:i,0,t);if(o!==z){if(d.open[o]===t)d.open[o]=null;if(!d.float.includes(t))d.open[z]=t}}
// the list goes into the dock as a group of its own, or out of it
function reDock(was){const now=S.set.list==='dock';if(now===was.list)return;for(const t in DOCK){S.set.list=was.list?'dock':'left';const l=lay(t);S.set.list=now?'dock':'left';
  if(now){if(l.zs.length<MAXG){let n=1;while(l.zs.includes('g'+n))n++;l.zs.unshift('g'+n);l.dock['g'+n]=['List']}else l.dock[l.zs[0]].unshift('List');l.open[l.zs[0]]='List'}
  else{const z=l.zs.find(q=>l.dock[q].includes('List'));l.gone=l.gone.filter(x=>x!=='List');l.float=l.float.filter(x=>x!=='List');if(l.fmax==='List')l.fmax=null;if(z){l.dock[z]=l.dock[z].filter(x=>x!=='List');if(l.open[z]==='List')l.open[z]=null;if(!l.dock[z].length&&l.zs.length>1){l.zs=l.zs.filter(q=>q!==z);delete l.dock[z];delete l.open[z]}}}}
 S.side=true;S.split={}}

/* ---------- the rail, and the Dock tabs menu ---------- */
const railBtns=(d,z)=>{const T=inRail(d,z);return`<div class="cl ${T.length?'':'mt'}" role="group" aria-label="${gname(d,z)}" data-z="${z}" ${T.length?'':`title="${gname(d,z)} is empty. Drop a tab here, or right-click to dismiss the group"`}>${T.map(t=>`<button class="tl ${d.open[z]===t?'on':''}" aria-label="${tn(t)}" aria-pressed="${d.open[z]===t}" data-a="tab:${t}" data-t="${t}">${ic(TI[t]||'l:box')}</button>`).join('')}</div>`};
// the place for a new group: in the gap above the last group, or at the foot of the rail when there is one. Nothing moves for it
function placePlus(){const p=$('.cl.plus');if(!p)return;const R=$('.rail'),r=R.getBoundingClientRect(),C=$$('.rail .cl:not(.plus)').map(c=>c.getBoundingClientRect()),a=(C.length>1?C.at(-2):C[0]).bottom,b=C.length>1?C.at(-1).top:r.bottom;if(b-a<46){p.remove();return}p.style.top=(C.length>1?(a+b)/2-15:b-38)-r.top+R.scrollTop+'px'}
// more tabs than the rail is tall: the groups fold into two columns, or three
function railFit(){const R=$('.rail');if(!R)return;const A=$('#app');A.style.removeProperty('--rn');R.classList.remove('cols');for(let n=2;n<4&&$$('.cl:not(.plus)',R).some(c=>c.getBoundingClientRect().bottom>R.getBoundingClientRect().bottom+1);n++){R.classList.add('cols');A.style.setProperty('--rn',n)}}
const rail=d=>d.zs.map(z=>railBtns(d,z)).join('')+(d.zs.length<MAXG?`<div class="cl plus" data-z="new" aria-hidden="true">${ic('l:plus')}</div>`:'');
const dockMenu=d=>`<div class="hdr row">Dock tabs<span class="sp"></span><button class="bt" data-a="dtall" ${d.gone.length?'':'disabled'}>Show all</button></div><h6>Groups, ${d.zs.length} of ${MAXG}</h6>`+d.zs.map(z=>{const T=d.dock[z].map(tn).join(', ');return`<div class="mi dgr"><span>${gname(d,z)}</span><small title="${esc(T)}">${esc(T)||'Empty'}</small><button class="ib" data-a="dgx:${z}" title="Dismiss ${gname(d,z)} and its tabs" aria-label="Dismiss ${gname(d,z)} and its tabs" ${d.zs.length<2&&!d.dock[z].length?'disabled':''}>${ic('l:x')}</button></div>`}).join('')+mitem('l:plus','Add a group','dgadd','',{dis:d.zs.length>=MAXG})+'<h6>Tabs</h6>'+tabsOf(d.type).map(t=>{const on=!d.gone.includes(t);return`<button class="mi" role="menuitemcheckbox" aria-checked="${on}" data-a="dt:${t}"><i class="ck ${on?'on':''}">${ic('l:check')}</i>${ic(TI[t]||'l:box')}${tn(t)}<small>${!on?'':d.float.includes(t)?'Window':gname(d,zoneOf(d,t))}</small></button>`}).join('');
const tabMenu=(d,t)=>{const z=zoneOf(d,t),fl=d.float.includes(t);return(fl?'':'<h6>Move to</h6>'+d.zs.map(q=>mitem(z===q?'l:check':'b:none',gname(d,q),`mv:${t}:${q}`)).join('')+(d.zs.length<MAXG?mitem('b:none','A new group',`mv:${t}:new`):''))+'<h6></h6>'+mitem('l:x','Dismiss this tab','dtx:'+t)+(fl?'':mitem('b:none',`Dismiss ${gname(d,z)}`,'dgx:'+z))};
const back=n=>say(n+' dismissed. To bring it back: Clay menu, Dock tabs.');
function dockAct(c,v,r,el){const d=doc(),stay=el?.closest?.('.pop.sub');switch(c){
 case'subm':S.menu.sub=true;return true;case'dgadd':addGroup(d);break;case'dgx':{const T=inRail(d,v).map(tn).join(', ');putGroupAway(d,v);if(!stay&&T)back(T);break}
 case'dt':d.gone.includes(v)?showTab(d,v):putAway(d,v);break;case'dtall':d.gone.slice().forEach(t=>showTab(d,t));break;case'dtx':putAway(d,v);back(tn(v));break;case'mv':move(r[0],r[1]);break;default:return false}
 if(!stay)S.menu=null;return true}
// the menu beside the Clay menu opens on hover too
document.addEventListener('pointerover',e=>{const m=e.target.closest?.('.pop:not(.sub) .mi'),s=$('.pop.sub');if(!m||!s)return;const on=m.dataset.a==='subm';if(!!S.menu.sub===on)return;S.menu.sub=on;s.hidden=!on;m.closest('.pop').querySelector('[data-a=subm]').classList.toggle('on',on);place()});
const placeSub=()=>{const s=$('.pop.sub');if(!s||s.hidden)return;const A=$('#app').getBoundingClientRect(),p=$('.pop').getBoundingClientRect(),i=$('[data-a=subm]').getBoundingClientRect();s.style.left=p.right-A.left+4+'px';s.style.top=Math.max(50,Math.min(i.top-A.top-6,A.height-s.offsetHeight-36))+'px'};

/* ---------- dragging: a tab out of the rail is a window, a window over a group docks there ---------- */
const unmarkDock=()=>$$('.rail .drop,.rail .ins,.rail .insb,.dg.here').forEach(e=>e.classList.remove('drop','ins','insb','here'));
const inR=(r,x,y,g=0)=>x>=r.left-g&&x<=r.right+g&&y>=r.top&&y<=r.bottom;
function dockAt(x,y,t,win){const R=$('.rail').getBoundingClientRect();if(inR(R,x,y,8)){const far=c=>{const r=c.getBoundingClientRect();return y<r.top?r.top-y:y>r.bottom?y-r.bottom:0},c=$$('.rail .cl').reduce((m,q)=>far(q)<far(m)?q:m),B=$$('button',c),two=$('.rail').classList.contains('cols'),b=B.find(q=>{const r=q.getBoundingClientRect();return two?y<r.top||y<r.bottom&&x<r.left+r.width/2:y<r.top+r.height/2});if(!B.length)c.classList.add('drop');else b?b.classList.add('ins'):B.at(-1).classList.add('insb');return{z:c.dataset.z,before:b?b.dataset.t:null}}
 const g=$$('.right>.dg').find(e=>inR(e.getBoundingClientRect(),x,y));if(g){if(!win&&zoneOf(doc(),t)===g.dataset.g)return null;g.classList.add('here');return{z:g.dataset.g,before:null}}
 return!win&&inR($('.view').getBoundingClientRect(),x,y)?{win:true}:null}
function dockDrag(ev,t,win){const X=ev.clientX,Y=ev.clientY,d=doc();let on=false,hit=null,gh=null,ox=0,oy=0,p0=null;
 const mv=e=>{if(!on){if(Math.hypot(e.clientX-X,e.clientY-Y)<5)return;on=true;if(S.menu||S.tray){S.menu=S.tray=null;draw()}if(win){win=$(`.float[data-f="${CSS.escape(t)}"]`);ox=X-win.offsetLeft;oy=Y-win.offsetTop;p0=[win.offsetLeft,win.offsetTop]}$('#app').classList.add('ddg');placePlus();gh=document.createElement('div');gh.className='dgh';gh.innerHTML=`<header>${ic(TI[t]||'l:box')}${tn(t)}</header>`;document.body.append(gh)}
  unmarkDock();hit=dockAt(e.clientX,e.clientY,t,win);if(win){win.style.left=e.clientX-ox+'px';win.style.top=Math.max(0,e.clientY-oy)+'px';win.classList.toggle('going',!!hit)}
  gh.hidden=!!win&&!hit;gh.classList.toggle('w',!!hit?.win);const s=d.fsz?.[t]||[300,420],k=gh.classList.contains('w');gh.style.cssText=`left:${e.clientX-(k?60:-12)}px;top:${e.clientY-(k?18:-10)}px;${k?`width:${s[0]}px;height:${s[1]}px`:''}`},
 end=(e,no)=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',stop);window.removeEventListener('keydown',esc,true);if(!on)return;gh.remove();unmarkDock();$('#app').classList.remove('ddg');
  const eat=q=>{q.stopPropagation();q.preventDefault()};window.addEventListener('click',eat,{capture:true,once:true});setTimeout(()=>window.removeEventListener('click',eat,true),0);
  const V=$('.view'),r=V.getBoundingClientRect(),s=d.fsz?.[t]||[300,420];
  if(no){if(win)(d.fpos||={})[t]=p0}else if(hit?.win)popTab(d,t,[Math.max(0,Math.min(e.clientX-r.left-60,r.width-s[0])),Math.max(0,Math.min(e.clientY-r.top-18,r.height-38))]);else if(hit)win?dockTab(d,t,hit.z,hit.before):move(t,hit.z,hit.before);else if(win)(d.fpos||={})[t]=[Math.max(80-win.offsetWidth,Math.min(win.offsetLeft,r.width-80)),Math.min(win.offsetTop,r.height-38)];
  draw()},up=e=>end(e),stop=e=>end(e,1),esc=e=>{if(e.key==='Escape'&&on){e.stopPropagation();e.preventDefault();end(e,1)}};
 window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',stop);window.addEventListener('keydown',esc,true)}
