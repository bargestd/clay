// What the editor works out about a script in JavaScript, without a browser (seconds): the count put in its loops (wasm/clay-guard; all
// the packages' files in guardcheck) changes nothing it does and stops each kind that never ends; what it takes in; where it sets what it holds; what is kept of an old version, and put back in a new one.
//   node tools/editor/keepcheck.mjs
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
const R=resolve(import.meta.dirname,'../..'), out=mkdtempSync(join(tmpdir(),'clay-keep-')); process.on('exit',()=>rmSync(out,{recursive:true,force:true}));
await build({ root:R, configFile:false, logLevel:'error', ssr:{ noExternal:true }, build:{ ssr:true, outDir:out, emptyOutDir:true, rollupOptions:{ input:{reads:`${R}/src/editor/code/reads.ts`,keep:`${R}/src/editor/scripts/keep.ts`} } } });
const r=await import(out+'/reads.js'), k=await import(out+'/keep.js'); let bad=0; const ok=(c,w,x)=>{console.log(c?'ok  ':'FAIL',w,c?'':x);if(!c)bad++;};
const count=await import(`${R}/src/wasm/guard/clay_guard.js`); count.initSync({ module:readFileSync(`${R}/src/wasm/guard/clay_guard_bg.wasm`) }); const guarded=(t)=>count.counted(r.withFiles(t,r.takesIn(t)??[],(f)=>f));
let n=0; globalThis[Symbol.for('clay.loop')]=()=>{ if(++n>50) throw new Error('loop'); };
const src=`let out=[];
outer: for (let i=0;i<3;i++) { for (const j of [1,2]) { if (j==2) continue outer; out.push(i); } }
if (out.length) for (const x of [7]) out.push(x); else out.push(9);
let q=3; while(q) q--; do q++; while(q<3)
do { q++ } while (q<9);
for (var z=0;z<4;z++); out.push(z); for (const a of [1]) for (const b of [2]) out.push(a+b)
lab: while (true) { break lab }
out.push(q);`;
const g=guarded(src); ok(g.split('\n').length===src.split('\n').length,'no line moved');
ok(JSON.stringify(new Function(g+';return out')())===JSON.stringify(new Function(src+';return out')()),'the same done', g);
for (const t of ['while(true);','for(;;){}','do{}while(1)','while(1) q=1','let i=0;for(;;)for(const a of [1])i++','while(1){try{for(;;);}catch(e){}}']) { n=0; let e=''; try { new Function('let q;'+guarded(t))(); } catch(x){e=x.message;} ok(e==='loop',t,e); }
ok(r.takesIn("import a from './a.js'; export * from '../b.js'; import { Script } from 'clay/script'; import('./c.js')").map(x=>x.file).join()==='./a.js,../b.js,./c.js','what it takes in');
const A=`const SPEED = 3, TWO = SPEED * 2;
class Ball { x = 1; go() { this.x = 2; } }
export default class D extends Script { static props = {}; n = TWO; list = []; gone = 1;
 start() { this.shut = this.thing.turn; this.on('a', () => { this.to = 1; }); [1].map(function () { this.zz = 1; }); this.list[0].x = 4; }
 update(dt) { this.thing.turn += dt; this.n++; } }`;
const s=r.startsOf(A); ok([...s.keys()].join()==='n,list,gone,shut','what it starts as',[...s]); ok(s.get('n')!==r.startsOf(A.replace('SPEED = 3','SPEED = 4')).get('n'),'a constant changed is a change');
const t=r.treeOf(A), cut=(a,b)=>A.slice(a,b), puts=r.putsIn(t,cut,r.bodyOf(t,cut),0,A.length).map(p=>p.path.join('.')); ok(puts.join()==='n,list,gone,shut,to,list,thing.turn,n','where it is set',puts);
const B=`export const nm = onBlock({ load(b) { this.k = 1; }, update: function (b) { this.k++; } });`, tb=r.treeOf(B), cb=(a,b)=>B.slice(a,b); ok(r.putsIn(tb,cb,r.bodyOf(tb,cb,'nm'),0,B.length).length===2&&r.startsOf(B,'nm').get('k')==='1\n','a block');
// kept
const face={id:'x',get name(){throw 1}}, ours=(o)=>o===face; class Own { }
const old={ n:5, t:'a', list:[1,{a:2}], m:new Map([[1,2]]), th:face, ths:[face], own:new Own(), f(){}, nan:NaN, late:4, gone:1, kind:3, nul:null, get g(){throw new Error('asked')} }; old.ring=[old.list]; old.list.push(old.list);
const kept=k.fieldsOf(old,ours); ok(!kept.has('own')&&!kept.has('f')&&!kept.has('g')&&kept.get('th').world&&kept.get('ths').world,'what is kept',[...kept.keys()]);
old.list.length=0; const l=[], nw={ n:0, t:'b', list:l, m:new Map(), th:null, ths:[], own:'new', f:1, nan:1, kind:'s', nul:{a:1} };
k.putBack(nw,kept,new Map([['t',"'a'"]]),new Map([['t',"'b'"]]),'this.late',ours);
ok(nw.n===5&&nw.t==='b'&&nw.list===l&&l[1].a===2&&l[2][1].a===2&&l[2][2]===l[2]&&nw.m.get(1)===2&&nw.th===face&&nw.ths[0]===face&&nw.own==='new'&&nw.f===1&&nw.nan===1&&nw.late===4&&!('gone' in nw)&&nw.kind==='s'&&nw.nul===null,'and put back',nw);
const o3={th:{}}; k.putBack(o3,kept,new Map(),new Map(),'',ours); ok(o3.th===face,'a thing is not poured into an object',o3);
process.exit(bad?1:0);
