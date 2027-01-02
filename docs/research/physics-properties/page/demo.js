// The try-out street. What the game does today is from reports 05 and 06 and from driving at the things; numbers marked
// g:1 are the game's own, the rest are starting guesses.
const $=i=>document.getElementById(i),NS='http://www.w3.org/2000/svg'
// density kg/m3, dry grip, wet grip, bounce, J at which a thing of size 1 starts to give and breaks, how it goes, sound
const M={
 block:{n:'Sandcrete block',c:'#b9a27c',d:2000,f:.65,w:.5,b:.05,bend:12e3,brk:90e3,r:'crumbles',s:[null,null],near:['crash.light.0','crash.heavy.0']},
 concrete:{n:'Concrete',c:'#8f9aa6',d:2320,f:.6,w:.45,b:.05,bend:30e3,brk:170e3,r:'cracks',s:[null,null],near:['crash.light.1','crash.heavy.1']},
 steel:{n:'Steel plate',c:'#5b8def',d:7820,f:.4,w:.25,b:.3,bend:10e3,brk:8e5,r:'dents',s:['clang.light.0','clang.heavy.0']},
 zinc:{n:'Roofing sheet',c:'#7fd0e8',d:7820,f:.4,w:.2,b:.2,bend:6e3,brk:28e3,r:'dents',s:[null,null],near:['clang.light.0','clang.heavy.0']},
 glass:{n:'Glass',c:'#a8f0d8',d:2500,f:.4,w:.15,b:.1,bend:80,brk:80,r:'shatters',s:[null,'glass.1'],near:['clang.light.0']},
 plastic:{n:'Bin plastic',c:'#e06fd0',d:950,f:.3,w:.2,b:.4,bend:150,brk:4e3,r:'dents',s:[null,null],near:['wood.1','clang.light.0']},
 wood:{n:'Wood',c:'#c98a4b',d:660,f:.5,w:.35,b:.2,bend:18e3,brk:100e3,r:'splinters',s:['wood.0','wood.1']},
 cloth:{n:'Canvas',c:'#f2c14e',d:400,f:.5,w:.4,b:0,bend:20,brk:900,r:'tears',s:[null,null],near:['scuffle.0','leaves.0']},
 bag:{n:'Rubbish bag',c:'#9b7bd4',d:120,f:.5,w:.4,b:0,bend:20,brk:400,r:'tears',s:[null,null],near:['scuffle.1','fall.0']},
 flesh:{n:'Body',c:'#ff8f7a',d:985,f:.7,w:.6,b:.02,bend:150,brk:1e12,r:'falls',s:['body.0','body.0']},
 carbody:{n:'Car body',c:'#ff6b57',d:7820,f:.4,w:.25,b:.1,bend:2e3,brk:1e12,r:'dents',s:['crash.light.0','crash.heavy.0']},
 water:{n:'Water',c:'#3fa7ff',d:1000,f:0,w:0,b:0,bend:0,brk:0,r:'splashes',s:['splash.0','plunge.0']},
 tarmac:{n:'Asphalt',c:'#6d7278',d:2360,f:.75,w:.5,b:.05,bend:1e12,brk:1e12,r:'holds',s:[null,null],near:['fall.1','crash.light.1']}}
// size: how much stronger or weaker than size 1; kg; vol: the box it fills, m3; x,y: where it is struck; base: its foot
const T={
 wall:{n:'Compound wall',k:'Wall, bare block',mat:'block',held:'fixed',size:.5,kg:1500,vol:.9,x:34,y:292,base:[95,332],g:1,today:'Cracks, then a hole, then a gap, by energy. It is the only thing in the game whose material reaches a hit. It sounds of a car crash.'},
 cont:{n:'Container shop',k:'Shipping container, 20 ft',mat:'steel',held:'loose',size:1,kg:2300,vol:38,open:1,x:190,y:285,base:[275,332],today:'The car stops dead at 60 km/h. No dent, no movement (driven into, picture above).'},
 win:{n:'Shop window',k:'Glass front',mat:'glass',held:'fixed',size:1,kg:90,vol:.04,x:404,y:285,base:[450,332],today:'As solid as the wall beside it. It cannot break and has no sound of its own.'},
 umb:{n:'Umbrella',k:'Trader’s umbrella',mat:'cloth',held:'until',size:1,kg:9,vol:1.2,x:566,y:250,base:[588,332],today:'An umbrella stall goes over whole at 5 km/h, for a bicycle and a bus alike.'},
 bin:{n:'Wheelie bin',k:'Wheelie bin, 240 litres',like:'bin',mat:'plastic',held:'loose',size:1,kg:14,vol:.37,x:642,y:305,base:[656,332],today:'Not solid. The car drove straight through it at 50 km/h.'},
 bin2:{n:'Wheelie bin 2',k:'Wheelie bin, 240 litres',like:'bin',mat:'plastic',held:'loose',size:1,kg:14,vol:.37,x:360,y:305,base:[374,332],today:'Not solid. The car drove straight through one at 50 km/h.'},
 bags:{n:'Rubbish bags',k:'Litter',mat:'bag',held:'loose',size:1,kg:12,vol:.1,x:672,y:318,base:[692,332],today:'Not solid. Nothing in the physics knows they are there.'},
 pole:{n:'Utility pole',k:'Concrete pole',mat:'concrete',held:'fixed',size:1,kg:900,vol:.38,x:727,y:290,base:[734,332],react:'leans',g:1,today:'Leans, then falls, by energy. When it leans it makes the sound of wood.'},
 skip:{n:'Rubbish skip',k:'Skip, full',mat:'steel',held:'loose',size:1,kg:1200,vol:6,open:1,x:772,y:312,base:[822,332],today:'Not solid. The car passed through it at 43 km/h (picture above).'},
 goat:{n:'Goat',k:'Animal',mat:'flesh',held:'loose',size:.4,kg:22,vol:.0224,x:70,y:372,base:[92,388],today:'Animals do not exist in the physics.'},
 person:{n:'Trader',k:'Person, from Adam',mat:'flesh',held:'loose',size:1,kg:72,vol:.0731,x:524,y:350,base:[534,384],today:'Goes down by speed alone: a football and a bus at one speed would do the same.'},
 car:{n:'Saloon',k:'Vehicle',mat:'carbody',held:'loose',size:1,kg:1300,vol:9,x:596,y:384,base:[655,402],today:'Dents by speed. What struck it, a person or a pole, makes no difference.'},
 drain:{n:'Water in the drain',k:'Liquid',mat:'water',held:'none',size:1,kg:0,vol:0,x:260,y:345,base:[270,350],today:'Painted. The physics knows the sea, lakes and rivers only.'},
 road:{n:'Road',k:'Ground',mat:'tarmac',held:'fixed',size:1,kg:0,vol:0,x:440,y:408,base:[440,410],today:'A car grips tarmac, sand and grass the same, wet or dry.'}}
const HELD={fixed:'Fixed for good',until:'Fixed until hit hard',loose:'Loose',none:'Nothing to bump into'}
const REACT={holds:'Holds',dents:'Dents',cracks:'Cracks',crumbles:'Crumbles',shatters:'Shatters',splinters:'Splinters',tears:'Tears',leans:'Leans, then falls',falls:'Goes down, gets up',splashes:'Splashes'}
const LADDER={weak:['Weak',.25],normal:['Normal',1],tough:['Tough',4],never:['Never',0]}
const HIT={ball:['Football',.43,100,14],person:['Person running',72,25,22],okada:['Okada and rider',335,90,40],car:['Saloon',1300,120,70],trotro:['Trotro',2400,110,84],bus:['Bus',11000,90,120]}
const store={one:{},like:{},mat:{}};let sel='bin',scope='one',view='street',busy=0
const likeOf=t=>T[t].like||t
const get=(t,f)=>{const o=store.one[t]?.[f];if(o!==undefined)return[o,'this one'];const l=store.like[likeOf(t)]?.[f];if(l!==undefined)return[l,T[t].k]
 if(f==='mat')return[T[t].mat,T[t].k];if(f==='held')return[T[t].held,T[t].k];if(f==='tough')return['normal',T[t].k];const m=get(t,'mat')[0],mo=store.mat[m]?.[f]
 if(f==='react')return T[t].react&&m===T[t].mat?[T[t].react,T[t].k]:[M[m].r,M[m].n]
 if(f==='kg'){const d=get(t,'d')[0];return[T[t].kg*d/M[T[t].mat].d,'worked out']}
 return[mo??M[m][f],mo!==undefined?M[m].n+', changed':M[m].n]}
const lim=t=>{const m=M[get(t,'mat')[0]],k=LADDER[get(t,'tough')[0]][1]*T[t].size;return k?[m.bend*k,m.brk*k]:[Infinity,Infinity]}
const kj=e=>e>=1e11?'never':e>=1e4?Math.round(e/1e3)+' kJ':e>=1e3?(e/1e3).toFixed(1)+' kJ':Math.round(e)+' J'
const kg=v=>v>=100?Math.round(v/10)*10+' kg':v>=10?Math.round(v)+' kg':v.toFixed(1)+' kg'
// both weights count: something light and loose is thrown before it can take the whole blow
const share=(t,m)=>{const h=get(t,'held')[0];if(h!=='loose')return m;const k=get(t,'kg')[0]||1;return m*k/(m+k)}
const speedFor=(t,e)=>{if(e>1e11)return'nothing in the game does it';const v=Math.sqrt(2*e/share(t,1300))*3.6;return v>200?'no car':v<1?'any touch':'a saloon at '+Math.round(v)+' km/h'}
// ---- drawing
const S=$('scene'),FX=$('fx')
const el=(n,a,p)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);p&&p.append(e);return e}
S.querySelectorAll('[data-m]').forEach(e=>e.dataset.f=e.getAttribute('fill'))
const paint=()=>{S.dataset.view=view;S.querySelectorAll('g[data-t]').forEach(g=>{const t=g.dataset.t;g.classList.toggle('sel',t===sel);g.setAttribute('aria-pressed',t===sel)
  const gone=/^(Not solid|Painted|Animals)/.test(T[t].today),m=get(t,'mat')[0]
  g.querySelectorAll('[data-m]').forEach(e=>{const own=e.dataset.m==='*'?m:e.dataset.m
   e.setAttribute('fill',view==='mat'?M[own].c:view==='today'?(gone?'#ff2fb3':'#4a4a4a'):m!==T[t].mat&&e.dataset.m==='*'?M[m].c:e.dataset.f)})})
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view))
 $('legend').innerHTML=view==='mat'?[...new Set(Object.keys(T).map(t=>get(t,'mat')[0]))].map(m=>`<i style="background:${M[m].c}"></i>${M[m].n}`).join(' '):view==='today'?'<i style="background:#ff2fb3"></i>no body in the physics today <i style="background:#4a4a4a"></i>solid today':'Click a thing. The orange line shows what is picked.'}
// ---- the tab
const row=(l,c,from)=>`<div class="r"><span>${l}</span><div>${c}${from?`<em>${from}</em>`:''}</div></div>`
const sel1=(f,o,v,dis)=>`<select data-f="${f}" aria-label="${f}" ${dis?'disabled':''}>${Object.entries(o).map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${n}</option>`).join('')}</select>`
const num=(f,v,min,max,st,dis)=>`<input type="range" data-f="${f}" aria-label="${f}" min="${min}" max="${max}" step="${st}" value="${v}" ${dis?'disabled':''}><b>${v}</b>`
const tag=(t,f)=>{const[,w]=get(t,f),ch=(store.one[t]?.[f]??store.like[likeOf(t)]?.[f])!==undefined;return ch?`changed for ${store.one[t]?.[f]!==undefined?'this one':'all of these'} <button data-back="${f}">put back</button>`:'from '+w}
const tab=()=>{const t=sel,g=f=>get(t,f)[0],m=g('mat'),mm=M[m],liquid=m==='water',ms=scope==='mat',[be,br]=lim(t),w=g('kg'),fl=T[t].vol?w/(T[t].vol*1000):0
 const n2=Object.values(T).filter(x=>x.k===T[t].k).length
 $('tab').innerHTML=`<header><i style="background:${mm.c}"></i><div><h4>${T[t].n}</h4><small>${T[t].k}</small></div></header>
 <div class="seg" role="group" aria-label="What a change applies to">${[['one','This one'],['like',`All ${n2>1?n2+' ':''}like it`],['mat','The material']].map(([k,n])=>`<button data-scope="${k}" aria-pressed="${scope===k}">${n}</button>`).join('')}</div>
 <h5>What it is</h5>${row('Made of',sel1('mat',Object.fromEntries(Object.entries(M).map(([k,v])=>[k,v.n])),m,ms),tag(t,'mat'))}
 ${row('Held',sel1('held',HELD,g('held'),ms),tag(t,'held'))}
 ${T[t].kg?row('Weight',`<b class="v">${kg(w)}</b>`,'worked out from size and material')+(g('held')==='fixed'?'':row('In water',`<b class="v">${fl>=1?'Sinks':T[t].open?'Floats, then fills':fl>.97?'Just floats':`Floats, ${Math.max(1,Math.round(fl*100))}% under`}</b>`,'')):''}
 ${liquid?'':`<h5>When it is hit</h5>${row('Strength',`<span class="lad">${Object.entries(LADDER).map(([k,v])=>`<button data-l="${k}" ${ms?'disabled':''} aria-pressed="${g('tough')===k}">${v[0]}</button>`).join('')}</span>`,tag(t,'tough'))}
 ${row('It',sel1('react',REACT,g('react'),ms),tag(t,'react'))}
 ${row('Starts to give',`<b class="v">${kj(be)}</b>`,speedFor(t,be))}${row('Breaks',`<b class="v">${kj(br)}</b>`,speedFor(t,br))}`}
 <h5>Sounds</h5>${row('Soft hit',snd(m,0),'')}${row('Hard hit',snd(m,1),'')}${row('Dragged',liquid?'':'<span class="no">no recording yet</span>','')}
 <h5>Grip and bounce</h5>${ms?'':'<p class="hint">These belong to the material. Pick “The material” above to change them everywhere.</p>'}
 ${row('Grip, dry',num('f',g('f'),0,1.2,.05,!ms))}${row('Grip, wet',num('w',g('w'),0,1.2,.05,!ms))}${row('Bounce',num('b',g('b'),0,.9,.05,!ms))}${row('Density',num('d',g('d'),50,8000,50,!ms))}
 <p class="now"><b>Today</b> ${T[t].today}</p>`}
const snd=(m,i)=>{const own=M[m].s[i],n=own||M[m].near?.[i];return`<button class="pl" data-snd="${n}">▶ ${own?'the game’s own':'stand-in'}</button>${own?'':'<span class="no">no recording yet</span>'}`}
const play=(n,vol=1,rate=1)=>{if(!n)return;const a=new Audio(`snd/${n}.mp3`);a.volume=Math.max(.05,Math.min(1,vol));a.preservesPitch=false;a.playbackRate=Math.max(.6,Math.min(1.5,rate));a.play().catch(()=>{})}
// ---- hitting it
const still=matchMedia('(prefers-reduced-motion: reduce)').matches
const run=(ms,f)=>new Promise(r=>{const t0=performance.now(),k=n=>{const u=Math.min(1,(n-t0)/ms);f(u);u<1?requestAnimationFrame(k):r()};requestAnimationFrame(k)})
const bits=(n,c,x,y,v,big,floor)=>{const P=Array.from({length:n},()=>{const s=big*(.4+Math.random()),a=Math.random()*6,e=el('polygon',{points:[0,1,2,3].map(i=>{const q=a+i*1.57+Math.random()*.7;return`${(Math.cos(q)*s).toFixed(1)},${(Math.sin(q)*s).toFixed(1)}`}).join(' '),fill:c},FX);return{e,x,y:y+(Math.random()-.5)*40,vx:v*(.2+Math.random()*.9),vy:-60-Math.random()*120-v*.3,r:0,w:(Math.random()-.5)*700}})
 let l=0;return run(1100,u=>{const dt=u*1.1-l;l=u*1.1;for(const p of P){p.vy+=620*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.w*dt;if(p.y>floor){p.y=floor;p.vy*=-.25;p.vx*=.5;p.w*=.3}p.e.setAttribute('transform',`translate(${p.x},${p.y}) rotate(${p.r})`)}})}
const crack=(x,y,n,c)=>{for(let i=0;i<n;i++){let a=Math.random()*6.28,px=x,py=y,d=`M${x} ${y}`;for(let k=0;k<5;k++){a+=(Math.random()-.5)*1.2;px+=Math.cos(a)*9;py+=Math.sin(a)*9;d+=`L${px.toFixed(1)} ${py.toFixed(1)}`}el('path',{d,fill:'none',stroke:c,'stroke-width':1.4},FX)}}
const G=t=>S.querySelector(`g[data-t="${t}"]`)
const order=[...S.children];const reset=()=>{FX.innerHTML='';S.append(...order);S.querySelectorAll('g[data-t]').forEach(g=>{g.removeAttribute('transform');g.style.opacity=''})}
async function hit(){if(busy)return;busy=1;reset();const t=sel;if(t!=='road'&&t!=='drain')FX.before(G(t));const [hn,hm,,len]=HIT[$('by').value],kmh=+$('sp').value,v=kmh/3.6,o=T[t],m=get(t,'mat')[0],mm=M[m],h=get(t,'held')[0],E=.5*share(t,hm)*v*v,[be,br]=lim(t),brk0=br,bn=E>=be?mm.b*.3:mm.b,R=get(t,'react')[0],w=get(t,'kg')[0]||0
 const e=el('g',{},FX);$('by').value==='ball'?el('circle',{r:6,fill:'#fff',stroke:'#222'},e):$('by').value==='person'?(el('circle',{cy:-26,cx:-6,r:5,fill:'#5a3a28'},e),el('rect',{x:-11,y:-21,width:10,height:22,rx:4,fill:'#e8e8e8'},e)):(el('rect',{x:-len,y:-len*.34,width:len,height:len*.3,rx:5,fill:'#f06808'},e),el('circle',{cx:-len*.8,cy:0,r:len*.08,fill:'#111'},e),el('circle',{cx:-len*.2,cy:0,r:len*.08,fill:'#111'},e))
 const top=t==='road'||t==='drain',x1=o.x,y1=$('by').value==='ball'?o.y-10:o.base[1]-2,x0=-40;const D=still?1:Math.max(180,900-kmh*7)
 await run(D,u=>e.setAttribute('transform',`translate(${x0+(x1-x0)*u},${top?y1-60*(1-u):y1})`))
 const hard=m==='glass'?E>=brk0:E>be*2+300||(mm.s[1]&&v>9),own=mm.s[hard?1:0],n=own||mm.near?.[hard?1:0],loud=Math.max(.06,Math.min(1,.08+(Math.log10(1+E)-1)/4.7));play(n,loud,1.18-Math.min(.45,Math.log10(1+w)/8))
 const state=m==='water'?'wet':E<be?'holds':E<br?'gives':'breaks',g=G(t),[bx,by]=o.base,push=h==='loose'?Math.min(150,930-g.querySelector('.hit').getBBox().x-g.querySelector('.hit').getBBox().width,(1+bn)*hm/(hm+w)*v*7):0
 const word={holds:'It holds.',wet:'It splashes and closes again.',gives:{dents:'It dents.',cracks:'It cracks.',crumbles:E>br*.49?'A hole goes through it.':'It cracks.',shatters:'It shatters.',splinters:'It cracks along the grain.',tears:'It gives and creases.',leans:'It leans and stays leaning.',falls:kmh<8?'They stagger.':'Knocked down, then up again.',holds:'It holds.',splashes:'It splashes.'}[R],breaks:{dents:'It folds and splits.',cracks:'It breaks into pieces.',crumbles:'It comes down: a gap you can drive through.',shatters:'It shatters.',splinters:'It snaps.',tears:'It tears open.',leans:'It falls.',falls:'Knocked down.',holds:'It holds.',splashes:'It splashes.'}[R]}[state]
 const fall0=R==='falls'&&state!=='holds'&&kmh>=8;const thrown=h==='loose'?(1+bn)*hm/(hm+w)*kmh:0
 $('log').innerHTML=`<b>${word}</b> ${hn}, ${kmh} km/h. The blow is <b>${kj(E)}</b>${h==='loose'&&w?` (both weights count: ${kg(hm)} against ${kg(w)})`:''}. ${m==='water'?'':be>1e11?'Nothing here can mark it.':be===br?`It breaks at ${kj(br)}.`:`It starts to give at ${kj(be)} and ${br>1e11?'never breaks':'breaks at '+kj(br)}.`} ${thrown>1&&!fall0?`It is thrown off at ${Math.round(thrown)} km/h.`:''}<br>Sound: ${mm.n.toLowerCase()}, ${hard?'hard':'soft'} hit, loudness ${Math.round(loud*100)}%. ${own?'The game’s own recording.':'<span class="no">There is no recording for this yet; you heard a stand-in.</span>'}<br><small>${o.g&&m===o.mat?'These two limits are the game’s own today.':'These limits are starting guesses.'} Now: ${o.today}</small>`
 if(state==='wet')bits(18,'#7cc4ff',o.x+10,o.y,v*3,3,o.y+6)
 else if(state!=='holds'){const c=mm.c,brk=state==='breaks';if(R==='crumbles'||R==='cracks'){crack(o.x+16,o.y-6,brk?9:5,'#2a2118');if(brk||E>br*.49&&R==='crumbles'){el('ellipse',{cx:o.x+26,cy:o.y,rx:brk?34:17,ry:brk?36:17,fill:'#6b8a4a'},FX);bits(brk?20:10,view==='street'?g.querySelector('[data-m]').dataset.f:c,o.x+24,o.y,60+v*5,brk?9:6,o.base[1])}}
  if(R==='shatters'){g.style.opacity=.25;bits(34,'#cfeee6',o.x+40,o.y-20,20+v*5,5,o.base[1])}
  if(R==='dents'){el('ellipse',{cx:o.x+7,cy:o.y,rx:brk?15:4+Math.min(9,E/be),ry:brk?20:8+Math.min(10,E/be),fill:'#0007'},FX);if(brk)bits(7,c,o.x+8,o.y,60+v*4,7,o.base[1])}
  if(R==='splinters'){crack(o.x+8,o.y,3,'#3b2412');if(brk)bits(14,c,o.x+8,o.y,50+v*4,7,o.base[1])}
  if(R==='tears'&&brk)bits(12,c,o.x+14,o.y,30+v*4,6,o.base[1])}
 const falls=R==='falls'&&state!=='holds'&&kmh>=8,lean=R==='leans'&&state!=='holds'?(state==='breaks'?82:6+16*(E-be)/(br-be)):0,over=h==='until'&&E>be?70:0,dent=[...FX.querySelectorAll('ellipse')].filter(q=>push&&q.getAttribute('fill')==='#0007')
 if(push>2||lean||falls||over){const spin=falls?86:push>40&&w<200?Math.min(200,push*1.4):0;await run(still?1:900,u=>{const q=1-(1-u)**2,hop=spin?-Math.sin(u*3.14)*Math.min(46,push*.3):0,tr=`translate(${push*q},${hop}) rotate(${(lean||over||spin)*q},${bx},${by})`;g.setAttribute('transform',tr);dent.forEach(d=>d.setAttribute('transform',tr))})
  if(falls)await run(900,u=>{const q=u<.4?0:(u-.4)/.6;g.setAttribute('transform',`translate(${push},0) rotate(${86*(1-q)},${bx},${by})`)})}
 busy=0}
// ---- wiring
const pick=t=>{sel=t;reset();paint();tab()}
S.addEventListener('click',e=>{const g=e.target.closest('g[data-t]');g&&!busy&&pick(g.dataset.t)})
S.addEventListener('keydown',e=>{const g=e.target.closest('g[data-t]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();!busy&&pick(g.dataset.t)}})
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;paint()})
const put=(f,v)=>{const m=get(sel,'mat')[0],k=scope==='one'?sel:scope==='like'?likeOf(sel):m;(store[scope][k]??={})[f]=v;if(scope==='like'&&store.one[sel])delete store.one[sel][f]}
$('tab').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.scope){scope=b.dataset.scope;tab()}else if(b.dataset.l){put('tough',b.dataset.l);tab()}else if(b.dataset.back){const f=b.dataset.back;store.one[sel]?.[f]!==undefined?delete store.one[sel][f]:delete store.like[likeOf(sel)][f];paint();tab()}else if(b.dataset.snd)play(b.dataset.snd)})
$('tab').addEventListener('change',e=>{const f=e.target.dataset.f;if(!f)return;put(f,e.target.type==='range'?+e.target.value:e.target.value);paint();tab()})
$('tab').addEventListener('input',e=>{if(e.target.type==='range')e.target.nextElementSibling.textContent=e.target.value})
const spd=()=>{const mx=HIT[$('by').value][2];$('sp').max=mx;if(+$('sp').value>mx)$('sp').value=mx;$('spv').textContent=$('sp').value+' km/h'}
$('by').innerHTML=Object.entries(HIT).map(([k,v])=>`<option value="${k}" ${k==='car'?'selected':''}>${v[0]}</option>`).join('')
$('by').onchange=spd;$('sp').oninput=spd;$('go').onclick=hit;$('back').onclick=()=>{if(busy)return;store.one={};store.like={};store.mat={};reset();paint();tab();$('log').textContent='Everything is as it was.'}
spd();paint();tab()
