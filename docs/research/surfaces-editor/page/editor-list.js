// The list's rows are dragged as the running editor's are: a line where they land, a glow on the group that takes them,
// the whole pick when a picked row is dragged. Works in every document's list.
{let ids=null,fo=null,to=null;const off=()=>$$('.dr-b,.dr-a,.dr-in,.dr-me').forEach(x=>x.classList.remove('dr-b','dr-a','dr-in','dr-me'));
document.addEventListener('dragstart',ev=>{const r=ev.target.closest?.('.lst .li');if(!r)return;ev.stopImmediatePropagation();ev.dataTransfer.setData('text','row');ev.dataTransfer.effectAllowed='move';
 if(r.dataset.fo!=null)fo=r.dataset.fo;else{const p=doc().pick;ids=p.includes(r.dataset.en)?[...p]:[r.dataset.en]}
 setTimeout(()=>$$('.lst .li').forEach(x=>x.classList.toggle('dr-me',fo!=null?x.dataset.fo===fo:ids?.includes(x.dataset.en))))},true);
document.addEventListener('dragover',ev=>{if(!ids&&fo==null)return;ev.stopImmediatePropagation();const me=$$('.dr-me');off();me.forEach(x=>x.classList.add('dr-me'));to=null;const r=ev.target.closest?.('.lst .li');if(!r||me.includes(r))return;
 const b=r.getBoundingClientRect(),y=(ev.clientY-b.top)/b.height;let z=r.dataset.fo!=null&&ids?'in':y>.5?'a':'b';if(fo!=null&&r.dataset.fo==null)return;ev.preventDefault();to=[r.dataset.fo??r.dataset.en,z];r.classList.add('dr-'+z)},true);
document.addEventListener('drop',ev=>{if(!ids&&fo==null)return;ev.stopImmediatePropagation();ev.preventDefault();if(to){const L=lst(),ty=type(),was=L.map(e=>[e,e.folder]),[k,z]=to;let out;
  if(fo!=null){const F=[...new Set(L.map(e=>e.folder))].filter(f=>f!==fo),i=F.indexOf(k)+(z==='a');F.splice(i,0,fo);out=F.flatMap(f=>L.filter(e=>e.folder===f))}
  else{const m=L.filter(e=>ids.includes(e.id)),rest=L.filter(e=>!ids.includes(e.id));if(z==='in'){m.forEach(e=>e.folder=k);S.fold.delete(k);const i=rest.findIndex(e=>e.folder===k);rest.splice(i<0?0:i,0,...m)}else{const t=rest.find(e=>e.id===k);m.forEach(e=>e.folder=t.folder);rest.splice(rest.indexOf(t)+(z==='a'),0,...m)}out=rest}
  const now=out.map(e=>[e,e.folder]),put=a=>LT(ty,a.map(([e,f])=>(e.folder=f,e)));put(now);step(fo!=null?'Move a group':'Move in the list',()=>put(was),()=>put(now))}ids=fo=to=null;draw()},true);
document.addEventListener('dragend',()=>{ids=fo=to=null;off()},true)}
