const DEC=[
['One Physics tab for everything, over layers underneath','You see one place. Underneath, a material is shared by thousands of things, so changing sandcrete changes every sandcrete wall.','One long form stored on every object: it would have to be filled in thousands of times, and Unreal’s six separate places.'],
['It joins the material library you were shown for the editor','That design already left a field for what a surface physically is. The look (concrete, stained, painted) points to the physical material (concrete).','A second, separate library.'],
['The nearest setting wins: this one, all like it, the material','Each value says where it came from and can be put back. Only differences are saved, so the world file stays small (3.5 MB now, 8 MB at most).','Every copy carrying a full set of its own.'],
['A blow is measured by weight and speed together','Both sides count, so a football and a bus at one speed differ, and a light bin flies off before it can take a big blow. Your walls and poles already work this way; everything else would join them.','Speed alone (most things today). Health points (they mean nothing to look at).'],
['Two numbers for strength: where it starts to give, where it breaks','Close together it is brittle, like glass. Far apart it bends first, like steel. Below the first number nothing happens, so footsteps never wear a wall down.','A long list of special cases.'],
['Plain words first: weak, normal, tough, never','Under them it says “a saloon at 14 km/h”. The real units are there when wanted.','Engineering units as the only control.'],
['Grip is one number for each material, dry and wet, with a short list of special pairs','One sum serves nearly all pairs. A short list covers what it gets wrong, such as tyres on wet asphalt.','A full grid of every material against every other: 40 materials make 1,600 boxes, and CryEngine’s own manual lists that as a known fault.'],
['Sound comes from both sides of a hit','Softer and slower picks the soft recording, harder and faster the hard one. Heavier things sound lower. Hits close together merge, as in Half-Life 2.','Made-up (synthesised) sound, which you have already rejected.'],
['A part can have its own material','A kiosk has a sheet roof, a wooden counter and glass. Each breaks and sounds like itself.','One material for a whole object, which is Unreal’s limit.'],
['Wet, burning and live are states, not materials','Zelda does this: rain wets anything, with no “wet wood” or “wet concrete” to make.','A second copy of each material for each state.'],
['Pieces are made ahead or cut once, then reused','Pieces, then crumbs, then dust and a mark on the ground. Limits are set for each preset.','Working out the forces in whole buildings, and cars made of springs: both take far too much of the frame.'],
['It is all Rust','The table, the sums, choosing the sound and the breaking run in the physics worker. Only the tab, the window and the drawing are TypeScript, because they touch the page.','']]
const CALLS=[
['breaking','How far should buildings break?','City buildings are one solid block today, so a wall coming down is a big job of its own.',['Glass, doors, roof sheets, gates and marks; the building stands','Also kiosks, booths and container shops come apart','Whole buildings can fall'],1],
['who','What can break things?','Today only your own vehicle can.',['Only my vehicles','Anything heavy and fast enough near me: traffic, thrown things, people','Everything in the city'],1],
['back','What happens to broken things?','',['They come back once I have left the area','They stay broken until I reload','They stay broken for good'],0],
['weight','How true should weights be?','Real weights can feel too heavy to play with. Zelda’s team corrected theirs by hand.',['Exactly real','Real, then adjusted where it plays badly','Made for fun'],1],
['ground','Should rain and soft ground change how cars grip?','It will change how your cars drive, so I would start gently and give you a slider.',['Yes, gently, with a slider','Yes, fully real','No, leave driving as it is'],0],
['animals','What happens when a car hits an animal?','They would get a body for the first time.',['Same rules as people today','Knocked down, always gets up','They always jump clear'],0],
['sounds','Where should the new recordings come from?','About 160 short ones. Free recordings with cleared licences, as in today’s sound file.',['Freesound, as now','Freesound first, and I will record some in Accra','I will supply them all'],1],
['soft','Should cloth and soft things truly bend?','Tarpaulins, bags, mattresses. Two on High, four on Ultra, near you only.',['High and Ultra only','Not at all for now','Medium too, if the timing allows'],0],
['fire','Fire and electricity?','The settings would be reserved either way, so nothing is redone later.',['Later, keep a place for them','Build them in this round','Never'],0],
['start','May I start?','The playground comes first. You see each stage there before it goes into the game.',['Yes, start the playground','Yes, and fix the three faults first','Not yet, I have changes'],1]]
const A={},say=()=>CALLS.map(c=>c[1]+' '+(A[c[0]]===undefined?'(no answer yet)':c[3][A[c[0]]])).join('\n')
$('dec').innerHTML=DEC.map(d=>`<details><summary><b>${d[0]}</b></summary><div><p>${d[1]}</p>${d[2]?`<p><small>Turned down:</small> ${d[2]}</p>`:''}</div></details>`).join('')
$('qs').innerHTML=CALLS.map((c,i)=>`<div class="q"><b class="t">${i+1}. ${c[1]}</b><p>${c[2]}</p><div class="o">${c[3].map((o,k)=>`<button data-q="${c[0]}" data-o="${k}" aria-pressed="false">${o}${k===c[4]?' <small>(recommended)</small>':''}</button>`).join('')}</div></div>`).join('')
const mark=()=>{document.querySelectorAll('[data-q]').forEach(b=>b.setAttribute('aria-pressed',A[b.dataset.q]===+b.dataset.o));$('out').textContent=say();$('copy').textContent='Copy my answers'}
$('qs').onclick=e=>{const b=e.target.closest('[data-q]');if(b){A[b.dataset.q]=+b.dataset.o;mark()}}
$('rec').onclick=()=>{CALLS.forEach(c=>A[c[0]]=c[4]);mark()}
$('copy').onclick=async()=>{$('out').textContent=say();try{await navigator.clipboard.writeText(say());$('copy').textContent='Copied'}catch{$('copy').textContent='Select the text below'}}
// ---- the measured materials (materials.js, written from ../materials-measured.json)
const X=window.MATERIALS||[],grps=[...new Set(X.map(m=>m.group))];let gr=grps[0]
const F=[['density','Weight, kg/m³'],['frictionDry','Grip, dry'],['frictionWet','Grip, wet'],['restitution','Bounce'],['strengthMPa','Strength, MPa']]
const cell=(m,f)=>{const x=m[f];if(x==null)return'<span class="nf">not found</span>';const n=x>=100?Math.round(x):+x.toFixed(2),st=(m.standIn||[]).includes(f),u=m.sources?.[f];return`${st?'<i title="nearest measured thing, not this material">~</i>':''}${u?`<a href="${u}" title="source">${n}</a>`:n}`}
const mats=()=>{$('grp').innerHTML=grps.map(g=>`<button data-g="${g}" aria-pressed="${g===gr}">${g}</button>`).join('')
 const L=X.filter(m=>m.group===gr),C=F.filter(([f])=>L.some(m=>m[f]!=null))
 $('mats').innerHTML=`<tr><th>Material</th>${C.map(c=>`<th class="n">${c[1]}</th>`).join('')}<th>What it does when it goes</th></tr>`+L.map(m=>`<tr><td>${m.name}</td>${C.map(([f])=>`<td class="n">${cell(m,f)}</td>`).join('')}<td>${m.failure??''}</td></tr>`).join('')}
$('grp').onclick=e=>{const b=e.target.closest('[data-g]');if(b){gr=b.dataset.g;mats()}};X.length&&mats()
